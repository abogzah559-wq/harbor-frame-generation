//! Reads subtitle lines straight out of a Matroska file through its index.
//!
//! mkvmerge and ffmpeg index every subtitle block (position and duration), so
//! the lines around the playhead can be fetched with a few small range
//! requests instead of reading minutes of video. Anything unexpected returns
//! an error and the caller reads the file with ffmpeg instead.

use std::collections::HashMap;
use std::io::{Read, Seek, SeekFrom};
use std::sync::Arc;
use std::time::Duration;

use futures_util::StreamExt;

use crate::sub_extract::{Cue, Progress};

const ID_EBML: u32 = 0x1A45_DFA3;
const ID_SEGMENT: u32 = 0x1853_8067;
const ID_SEEK_HEAD: u32 = 0x114D_9B74;
const ID_SEEK: u32 = 0x4DBB;
const ID_SEEK_ID: u32 = 0x53AB;
const ID_SEEK_POS: u32 = 0x53AC;
const ID_INFO: u32 = 0x1549_A966;
const ID_TIMESTAMP_SCALE: u32 = 0x2AD7B1;
const ID_TRACKS: u32 = 0x1654_AE6B;
const ID_TRACK: u32 = 0xAE;
const ID_TRACK_NUMBER: u32 = 0xD7;
const ID_TRACK_TYPE: u32 = 0x83;
const ID_CODEC: u32 = 0x86;
const ID_ENCODINGS: u32 = 0x6D80;
const ID_ENCODING: u32 = 0x6240;
const ID_ENCODING_TYPE: u32 = 0x5033;
const ID_COMPRESSION: u32 = 0x5034;
const ID_COMP_ALGO: u32 = 0x4254;
const ID_COMP_SETTINGS: u32 = 0x4255;
const ID_CLUSTER: u32 = 0x1F43_B675;
const ID_CLUSTER_TIME: u32 = 0xE7;
const ID_CUES: u32 = 0x1C53_BB6B;
const ID_CUE_POINT: u32 = 0xBB;
const ID_CUE_TIME: u32 = 0xB3;
const ID_CUE_TRACK_POS: u32 = 0xB7;
const ID_CUE_TRACK: u32 = 0xF7;
const ID_CUE_CLUSTER: u32 = 0xF1;
const ID_CUE_RELATIVE: u32 = 0xF0;
const ID_CUE_DURATION: u32 = 0xB2;
const ID_BLOCK_GROUP: u32 = 0xA0;
const ID_BLOCK: u32 = 0xA1;
const ID_SIMPLE_BLOCK: u32 = 0xA3;

const HEAD_CHUNK: usize = 64 * 1024;
const MAX_ELEMENT: u64 = 32 * 1024 * 1024;
/// Bytes read for one subtitle block; a longer one is read again in full.
const BLOCK_READ: usize = 1536;
/// Blocks closer than this are read with one request.
const JOIN_GAP: u64 = 96 * 1024;
const MAX_JOINED: usize = 512 * 1024;
const PARALLEL: usize = 4;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(12);

const SUBTITLE_TRACK: u64 = 0x11;

#[derive(Clone)]
pub enum Source {
    Http { client: reqwest::Client, url: String, headers: HashMap<String, String> },
    File(std::path::PathBuf),
}

impl Source {
    pub fn new(source: &str, headers: &HashMap<String, String>) -> Result<Self, String> {
        if source.starts_with("http://") || source.starts_with("https://") {
            let client = reqwest::Client::builder()
                .connect_timeout(Duration::from_secs(6))
                .build()
                .map_err(|e| e.without_url().to_string())?;
            return Ok(Source::Http { client, url: source.to_string(), headers: headers.clone() });
        }
        Ok(Source::File(std::path::PathBuf::from(source)))
    }

    /// `len` bytes from `pos`, fewer at the end of the file.
    async fn read(&self, pos: u64, len: usize) -> Result<Vec<u8>, String> {
        match self {
            Source::File(path) => {
                let path = path.clone();
                tokio::task::spawn_blocking(move || {
                    let mut f = std::fs::File::open(path).map_err(|e| e.to_string())?;
                    f.seek(SeekFrom::Start(pos)).map_err(|e| e.to_string())?;
                    let mut out = Vec::with_capacity(len);
                    f.take(len as u64).read_to_end(&mut out).map_err(|e| e.to_string())?;
                    Ok(out)
                })
                .await
                .map_err(|e| e.to_string())?
            }
            Source::Http { client, url, headers } => {
                let mut req = client
                    .get(url)
                    .timeout(REQUEST_TIMEOUT)
                    .header("Range", format!("bytes={}-{}", pos, pos + len as u64 - 1));
                for (k, v) in headers {
                    req = req.header(k, v);
                }
                let res = req.send().await.map_err(|e| e.without_url().to_string())?;
                if res.status().as_u16() != 206 {
                    return Err(format!("no range support (status {})", res.status().as_u16()));
                }
                let body = res.bytes().await.map_err(|e| e.without_url().to_string())?;
                Ok(body[..body.len().min(len)].to_vec())
            }
        }
    }
}

/// Element id with its marker bits, and its length in bytes.
fn read_id(b: &[u8]) -> Option<(u32, usize)> {
    let first = *b.first()?;
    let len = first.leading_zeros() as usize + 1;
    if len > 4 || b.len() < len {
        return None;
    }
    Some((b[..len].iter().fold(0u32, |v, x| (v << 8) | *x as u32), len))
}

/// Variable-length number without its marker, and its length. All value bits
/// set means "unknown size" and is returned as `u64::MAX`.
fn read_vint(b: &[u8]) -> Option<(u64, usize)> {
    let first = *b.first()?;
    let len = first.leading_zeros() as usize + 1;
    if len > 8 || b.len() < len {
        return None;
    }
    let mask = if len == 8 { 0 } else { 0xFFu8 >> len };
    let v = b[1..len].iter().fold((first & mask) as u64, |v, x| (v << 8) | *x as u64);
    let unknown = v == (1u64 << (7 * len)) - 1;
    Some((if unknown { u64::MAX } else { v }, len))
}

fn uint(b: &[u8]) -> u64 {
    b.iter().take(8).fold(0, |v, x| (v << 8) | *x as u64)
}

/// The complete child elements inside a payload.
fn children(b: &[u8]) -> impl Iterator<Item = (u32, &[u8])> {
    let mut at = 0usize;
    std::iter::from_fn(move || {
        let (id, a) = read_id(b.get(at..)?)?;
        let (size, s) = read_vint(b.get(at + a..)?)?;
        let start = at + a + s;
        let end = start.checked_add(usize::try_from(size).ok()?)?;
        let body = b.get(start..end)?;
        at = end;
        Some((id, body))
    })
}

fn child(b: &[u8], id: u32) -> Option<&[u8]> {
    children(b).find(|(i, _)| *i == id).map(|(_, v)| v)
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Codec {
    Text,
    Ass,
}

#[derive(Clone, PartialEq, Debug)]
enum Packing {
    None,
    Zlib,
    /// These bytes were cut from the start of every block.
    Stripped(Vec<u8>),
}

#[derive(Debug)]
struct Track {
    number: u64,
    codec: Codec,
    packing: Packing,
}

/// The `nth` subtitle track, when its format can be read here.
fn pick_track(tracks: &[u8], nth: usize) -> Result<Track, String> {
    let entry = children(tracks)
        .filter(|(id, body)| *id == ID_TRACK && child(body, ID_TRACK_TYPE).map(uint) == Some(SUBTITLE_TRACK))
        .nth(nth)
        .map(|(_, body)| body)
        .ok_or("no such subtitle track")?;
    let codec = match child(entry, ID_CODEC).map(|c| String::from_utf8_lossy(c).trim_end_matches('\0').to_string()).as_deref() {
        Some("S_TEXT/UTF8" | "S_TEXT/ASCII" | "S_TEXT/WEBVTT") => Codec::Text,
        Some("S_TEXT/ASS" | "S_TEXT/SSA" | "S_ASS" | "S_SSA") => Codec::Ass,
        other => return Err(format!("codec {}", other.unwrap_or("?"))),
    };
    let mut packing = Packing::None;
    if let Some(list) = child(entry, ID_ENCODINGS) {
        let all: Vec<&[u8]> = children(list).filter(|(id, _)| *id == ID_ENCODING).map(|(_, b)| b).collect();
        if all.len() > 1 {
            return Err("several encodings".into());
        }
        if let Some(enc) = all.first() {
            if child(enc, ID_ENCODING_TYPE).map(uint).unwrap_or(0) != 0 {
                return Err("encrypted".into());
            }
            let comp = child(enc, ID_COMPRESSION).unwrap_or(&[]);
            packing = match child(comp, ID_COMP_ALGO).map(uint).unwrap_or(0) {
                0 => Packing::Zlib,
                3 => Packing::Stripped(child(comp, ID_COMP_SETTINGS).unwrap_or(&[]).to_vec()),
                n => return Err(format!("compression {}", n)),
            };
        }
    }
    let number = child(entry, ID_TRACK_NUMBER).map(uint).ok_or("no track number")?;
    Ok(Track { number, codec, packing })
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Entry {
    start: f64,
    end: f64,
    /// Where the block would be if the cluster header had no size field.
    pos: u64,
}

/// Index entries of one track, in time order. Files whose index does not give
/// position and duration for every line are refused: lines could be missing.
fn read_cues(cues: &[u8], track: u64, scale: f64, base: f64, segment: u64) -> Result<Vec<Entry>, String> {
    let mut out = Vec::new();
    for (_, point) in children(cues).filter(|(id, _)| *id == ID_CUE_POINT) {
        let Some(time) = child(point, ID_CUE_TIME).map(uint) else { continue };
        for (_, at) in children(point).filter(|(id, _)| *id == ID_CUE_TRACK_POS) {
            if child(at, ID_CUE_TRACK).map(uint) != Some(track) {
                continue;
            }
            let (Some(cluster), Some(relative), Some(duration)) = (
                child(at, ID_CUE_CLUSTER).map(uint),
                child(at, ID_CUE_RELATIVE).map(uint),
                child(at, ID_CUE_DURATION).map(uint),
            ) else {
                return Err("subtitle index has no positions".into());
            };
            let start = time as f64 * scale - base;
            out.push(Entry { start, end: start + duration as f64 * scale, pos: segment + cluster + 4 + relative });
        }
    }
    if out.is_empty() {
        return Err("subtitle track is not indexed".into());
    }
    out.sort_by(|a, b| a.start.total_cmp(&b.start));
    Ok(out)
}

/// The payload of the block at the start of `b`: the bytes, or how many bytes
/// are needed to read it.
enum Block {
    Data(Vec<u8>),
    Need(usize),
}

fn read_block(b: &[u8], track: u64) -> Option<Block> {
    let (id, a) = read_id(b)?;
    if id != ID_BLOCK_GROUP && id != ID_SIMPLE_BLOCK {
        return None;
    }
    let (size, s) = read_vint(b.get(a..)?)?;
    if size == u64::MAX || size > MAX_ELEMENT {
        return None;
    }
    let end = a + s + size as usize;
    // Check that it is ours before asking for more bytes.
    let head = b.get(a + s..)?;
    let body_at = if id == ID_SIMPLE_BLOCK {
        0
    } else {
        let mut at = 0;
        loop {
            let (cid, ca) = read_id(head.get(at..)?)?;
            let (csize, cs) = read_vint(head.get(at + ca..)?)?;
            if cid == ID_BLOCK {
                break at + ca + cs;
            }
            at = at.checked_add(ca + cs)?.checked_add(usize::try_from(csize).ok()?)?;
        }
    };
    let (number, _) = read_vint(head.get(body_at..)?)?;
    if number != track {
        return None;
    }
    if b.len() < end {
        return Some(Block::Need(end));
    }
    let body = &b[a + s..end];
    let block = if id == ID_SIMPLE_BLOCK { body } else { child(body, ID_BLOCK)? };
    let (_, n) = read_vint(block)?;
    let flags = *block.get(n + 2)?;
    if flags & 0x06 != 0 {
        return None; // laced: never used for subtitles
    }
    Some(Block::Data(block.get(n + 3..)?.to_vec()))
}

/// Tries every possible length of the cluster's size field before `pos`.
fn find_block(b: &[u8], track: u64) -> Option<(usize, Block)> {
    (1..=8).find_map(|n| read_block(b.get(n..)?, track).map(|r| (n, r)))
}

fn to_cue(raw: Vec<u8>, track: &Track, e: &Entry) -> Option<Cue> {
    let bytes = match &track.packing {
        Packing::None => raw,
        Packing::Stripped(head) => [head.as_slice(), raw.as_slice()].concat(),
        Packing::Zlib => {
            let mut out = Vec::new();
            flate2::read::ZlibDecoder::new(&raw[..]).take(1 << 20).read_to_end(&mut out).ok()?;
            out
        }
    };
    let text = String::from_utf8_lossy(&bytes);
    let text = text.trim_end_matches(['\0', '\n', '\r', ' ']);
    let (style, text) = match track.codec {
        Codec::Text => (String::new(), text),
        // ReadOrder, Layer, Style, Name, MarginL, MarginR, MarginV, Effect, Text
        Codec::Ass => {
            let mut parts = text.splitn(9, ',');
            let style = parts.nth(2)?.to_string();
            (style, parts.nth(5)?)
        }
    };
    Some(Cue { start: e.start, end: e.end, text: text.to_string(), style })
}

/// An opened file: its subtitle index, kept between two windows of one episode.
pub struct Index {
    source: Source,
    track: Track,
    entries: Vec<Entry>,
}

impl Index {
    pub async fn open(source: Source, nth: usize) -> Result<Self, String> {
        let head = source.read(0, HEAD_CHUNK).await?;
        let (id, a) = read_id(&head).ok_or("empty file")?;
        if id != ID_EBML {
            return Err("not a Matroska file".into());
        }
        let (size, s) = read_vint(&head[a..]).ok_or("bad header")?;
        let seg_at = a + s + usize::try_from(size).map_err(|_| "bad header")?;
        let seg = head.get(seg_at..).ok_or("bad header")?;
        let (id, a) = read_id(seg).ok_or("no segment")?;
        if id != ID_SEGMENT {
            return Err("no segment".into());
        }
        let (_, s) = read_vint(&seg[a..]).ok_or("bad segment")?;
        let segment = (seg_at + a + s) as u64;

        let mut window = (0u64, head);
        let mut at = segment;
        let (mut cues_at, mut scale, mut tracks) = (None, 1_000_000u64, None);
        // Walk the top level up to the first cluster, skipping attachments.
        let base = loop {
            let h = bytes_at(&source, &mut window, at, 16).await?;
            let (id, a) = read_id(&h).ok_or("bad element")?;
            let (size, s) = read_vint(&h[a..]).ok_or("bad element")?;
            let body = at + (a + s) as u64;
            if id == ID_CLUSTER {
                let c = bytes_at(&source, &mut window, body, 64).await?;
                break first_time(&c).ok_or("no cluster time")?;
            }
            if size == u64::MAX {
                return Err("live file".into());
            }
            if matches!(id, ID_SEEK_HEAD | ID_INFO | ID_TRACKS | ID_CUES) {
                if size > MAX_ELEMENT {
                    return Err("oversized element".into());
                }
                if id == ID_CUES {
                    cues_at = Some(at);
                } else {
                    let data = bytes_at(&source, &mut window, body, size as usize).await?;
                    match id {
                        ID_INFO => scale = child(&data, ID_TIMESTAMP_SCALE).map(uint).unwrap_or(1_000_000),
                        ID_TRACKS => tracks = Some(pick_track(&data, nth)?),
                        _ => cues_at = cues_at.or_else(|| seek_to(&data, ID_CUES).map(|p| segment + p)),
                    }
                }
            }
            at = body + size;
        };
        let track = tracks.ok_or("no tracks")?;
        let cues_at = cues_at.ok_or("no index")?;
        let mut window = (cues_at, source.read(cues_at, HEAD_CHUNK * 4).await?);
        let h = bytes_at(&source, &mut window, cues_at, 16).await?;
        let (id, a) = read_id(&h).ok_or("bad index")?;
        let (size, s) = read_vint(&h[a..]).ok_or("bad index")?;
        if id != ID_CUES || size > MAX_ELEMENT {
            return Err("bad index".into());
        }
        let data = bytes_at(&source, &mut window, cues_at + (a + s) as u64, size as usize).await?;
        let unit = scale as f64 / 1e9;
        let entries = read_cues(&data, track.number, unit, base as f64 * unit, segment)?;
        Ok(Index { source, track, entries })
    }

    async fn lines(&self, group: Vec<Entry>) -> Result<Vec<Cue>, String> {
        let first = group.iter().map(|e| e.pos).min().unwrap_or(0);
        let last = group.iter().map(|e| e.pos).max().unwrap_or(0);
        let data = self.source.read(first, (last - first) as usize + BLOCK_READ).await?;
        let mut out = Vec::with_capacity(group.len());
        for e in &group {
            let at = (e.pos - first) as usize;
            let found = find_block(data.get(at..).ok_or("short read")?, self.track.number).ok_or("block not found")?;
            let raw = match found {
                (_, Block::Data(d)) => d,
                (n, Block::Need(len)) => {
                    let whole = self.source.read(e.pos + n as u64, len).await?;
                    match read_block(&whole, self.track.number) {
                        Some(Block::Data(d)) => d,
                        _ => return Err("block cut short".into()),
                    }
                }
            };
            out.extend(to_cue(raw, &self.track, e));
        }
        Ok(out)
    }

    /// Sends the lines shown between `from` and `until`, nearest first.
    /// Returns true when the file has no lines after `until`.
    pub async fn stream(&self, from: f64, until: f64, emit: &mut (dyn FnMut(Progress) + Send)) -> Result<bool, String> {
        let wanted: Vec<Entry> = self.entries.iter().filter(|e| e.end >= from && e.start < until).copied().collect();
        let groups = group_by_distance(&wanted);
        let mut done = futures_util::stream::iter(groups.into_iter().map(|g| {
            let up_to = g.last().map(|e| e.start).unwrap_or(from);
            async move { self.lines(g).await.map(|cues| (cues, up_to)) }
        }))
        .buffered(PARALLEL);
        while let Some(r) = done.next().await {
            let (cues, up_to) = r?;
            emit(Progress { cues, up_to: Some(up_to) });
        }
        emit(Progress { cues: Vec::new(), up_to: Some(until) });
        Ok(self.entries.last().map_or(true, |e| e.start < until))
    }
}

/// Neighbouring blocks share a request; groups stay in time order.
fn group_by_distance(entries: &[Entry]) -> Vec<Vec<Entry>> {
    let mut out: Vec<Vec<Entry>> = Vec::new();
    for e in entries {
        if let Some(g) = out.last_mut() {
            let first = g.iter().map(|x| x.pos).min().unwrap_or(e.pos);
            let last = g.iter().map(|x| x.pos).max().unwrap_or(e.pos);
            if e.pos.abs_diff(last) <= JOIN_GAP && e.pos.max(last) - e.pos.min(first) <= MAX_JOINED as u64 {
                g.push(*e);
                continue;
            }
        }
        out.push(vec![*e]);
    }
    out
}

fn first_time(cluster: &[u8]) -> Option<u64> {
    let mut at = 0;
    while at < cluster.len() {
        let (id, a) = read_id(&cluster[at..])?;
        let (size, s) = read_vint(cluster.get(at + a..)?)?;
        let start = at + a + s;
        if id == ID_CLUSTER_TIME {
            return Some(uint(cluster.get(start..start + size as usize)?));
        }
        at = start.checked_add(usize::try_from(size).ok()?)?;
    }
    None
}

fn seek_to(seek_head: &[u8], wanted: u32) -> Option<u64> {
    children(seek_head).filter(|(id, _)| *id == ID_SEEK).find_map(|(_, s)| {
        let id = child(s, ID_SEEK_ID).map(uint)?;
        if id == wanted as u64 { child(s, ID_SEEK_POS).map(uint) } else { None }
    })
}

/// Bytes at an absolute position, from the last window read when they are there.
async fn bytes_at(source: &Source, window: &mut (u64, Vec<u8>), pos: u64, len: usize) -> Result<Vec<u8>, String> {
    let inside = |w: &(u64, Vec<u8>)| pos >= w.0 && pos + len as u64 <= w.0 + w.1.len() as u64;
    if !inside(window) {
        *window = (pos, source.read(pos, len.max(HEAD_CHUNK)).await?);
    }
    let at = (pos - window.0) as usize;
    let end = (at + len).min(window.1.len());
    if at >= end {
        return Err("unexpected end of file".into());
    }
    Ok(window.1[at..end].to_vec())
}

/// The last opened file, so the next window of the same episode starts at once.
static LAST: tokio::sync::Mutex<Option<(String, usize, Arc<Index>)>> = tokio::sync::Mutex::const_new(None);

pub async fn open_cached(source: &str, headers: &HashMap<String, String>, nth: usize) -> Result<Arc<Index>, String> {
    if let Some((s, n, index)) = LAST.lock().await.as_ref() {
        if s == source && *n == nth {
            return Ok(index.clone());
        }
    }
    let index = Arc::new(Index::open(Source::new(source, headers)?, nth).await?);
    *LAST.lock().await = Some((source.to_string(), nth, index.clone()));
    Ok(index)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn el(id: &[u8], body: &[u8]) -> Vec<u8> {
        let mut out = id.to_vec();
        out.push(0x08); // 5-byte size
        out.extend_from_slice(&(body.len() as u32).to_be_bytes());
        out.extend_from_slice(body);
        out
    }

    fn cue_point(time: u8, track: u8, cluster: u8, relative: u8, duration: Option<u8>) -> Vec<u8> {
        let mut at = [el(&[0xF7], &[track]), el(&[0xF1], &[cluster]), el(&[0xF0], &[relative])].concat();
        if let Some(d) = duration {
            at.extend(el(&[0xB2], &[d]));
        }
        el(&[0xBB], &[el(&[0xB3], &[time]), el(&[0xB7], &at)].concat())
    }

    #[test]
    fn numbers() {
        assert_eq!(read_id(&[0x1A, 0x45, 0xDF, 0xA3]), Some((ID_EBML, 4)));
        assert_eq!(read_vint(&[0x82]), Some((2, 1)));
        assert_eq!(read_vint(&[0x40, 0x02]), Some((2, 2)));
        assert_eq!(read_vint(&[0xFF]), Some((u64::MAX, 1)));
        assert_eq!(read_vint(&[0x01, 0, 0, 0, 0, 0, 0, 5]), Some((5, 8)));
        assert_eq!(read_vint(&[0x40]), None);
    }

    #[test]
    fn index_gives_times_from_the_start_of_the_file() {
        let cues = [cue_point(12, 3, 1, 40, Some(2)), cue_point(10, 3, 1, 9, Some(2)), cue_point(10, 1, 1, 0, None)].concat();
        let got = read_cues(&cues, 3, 1.0, 10.0, 100).unwrap();
        assert_eq!(got[0], Entry { start: 0.0, end: 2.0, pos: 114 });
        assert_eq!(got[1], Entry { start: 2.0, end: 4.0, pos: 145 });
        assert!(read_cues(&cues, 1, 1.0, 10.0, 100).is_err(), "no duration: may be incomplete");
        assert!(read_cues(&cues, 7, 1.0, 10.0, 100).is_err());
    }

    #[test]
    fn block_is_found_behind_any_cluster_header() {
        let group = el(&[0xA0], &el(&[0xA1], &[&[0x83, 0, 0, 0][..], &b"Hello"[..]].concat()));
        for pad in 1..=8 {
            let b = [vec![0u8; pad], group.clone()].concat();
            match find_block(&b, 3) {
                Some((n, Block::Data(d))) => assert_eq!((n, d.as_slice()), (pad, &b"Hello"[..])),
                _ => panic!("not found with a {pad}-byte size field"),
            }
            assert!(find_block(&b, 4).is_none(), "another track's block");
        }
        assert!(matches!(find_block(&[&[0u8][..], &group[..group.len() - 2]].concat(), 3), Some((1, Block::Need(_)))));
    }

    #[test]
    fn styled_line_keeps_its_commas() {
        let track = Track { number: 3, codec: Codec::Ass, packing: Packing::None };
        let e = Entry { start: 1.0, end: 2.0, pos: 0 };
        let cue = to_cue(b"7,0,Signs,,0,0,0,,Yes, sir, {\\i1}now".to_vec(), &track, &e).unwrap();
        assert_eq!((cue.style.as_str(), cue.text.as_str()), ("Signs", "Yes, sir, {\\i1}now"));
    }

    #[test]
    fn stripped_and_zlib_blocks() {
        use std::io::Write;
        let e = Entry { start: 0.0, end: 1.0, pos: 0 };
        let t = |packing| Track { number: 1, codec: Codec::Text, packing };
        assert_eq!(to_cue(b"llo".to_vec(), &t(Packing::Stripped(b"He".to_vec())), &e).unwrap().text, "Hello");
        let mut z = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::default());
        z.write_all(b"Hello").unwrap();
        assert_eq!(to_cue(z.finish().unwrap(), &t(Packing::Zlib), &e).unwrap().text, "Hello");
    }

    #[test]
    fn near_blocks_share_a_request() {
        let e = |start: f64, pos| Entry { start, end: start + 1.0, pos };
        let groups = group_by_distance(&[e(0.0, 1000), e(1.0, 5000), e(2.0, 900_000), e(3.0, 901_000)]);
        assert_eq!(groups.iter().map(|g| g.len()).collect::<Vec<_>>(), [2, 2]);
    }
}
