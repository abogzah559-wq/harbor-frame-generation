//! Subtitles built into a video, read with ffmpeg.
//!
//! `subtitle_extract` returns a whole track, which means reading the whole
//! file. `subtitle_stream_start` sends the lines around the playhead as they
//! are found and stops at a given time, so nothing beyond it is downloaded.

use std::collections::{HashMap, VecDeque};
use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::task::AbortHandle;

const EXTRACT_TIMEOUT: Duration = Duration::from_secs(90);
const MAX_SRT_BYTES: usize = 4 * 1024 * 1024;

#[tauri::command]
pub async fn subtitle_extract(
    source: String,
    stream_index: Option<u32>,
    headers: Option<HashMap<String, String>>,
    timeout_secs: Option<u64>,
) -> Result<String, String> {
    let limit = timeout_secs.map(|s| Duration::from_secs(s.clamp(10, 900))).unwrap_or(EXTRACT_TIMEOUT);
    let ffmpeg = crate::transcode::locate_ffmpeg().ok_or_else(|| "ffmpeg not found".to_string())?;
    let map = format!("0:s:{}", stream_index.unwrap_or(0));
    let mut cmd = tokio::process::Command::new(&ffmpeg);
    cmd.arg("-nostdin").arg("-loglevel").arg("error");
    cmd.args(source_args(&source, &headers.unwrap_or_default()));
    cmd.arg("-i")
        .arg(&source)
        .arg("-map")
        .arg(&map)
        .arg("-f")
        .arg("srt")
        .arg("-");
    #[cfg(windows)]
    {
        cmd.creation_flags(0x0800_0000);
    }
    cmd.kill_on_drop(true);
    cmd.stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped());
    let output = match tokio::time::timeout(limit, cmd.output()).await {
        Ok(Ok(o)) => o,
        Ok(Err(e)) => return Err(format!("ffmpeg spawn: {}", e)),
        Err(_) => return Err("subtitle extraction timed out".to_string()),
    };
    if !output.status.success() {
        let err = String::from_utf8_lossy(&output.stderr).replace(&source, &host_of(&source));
        return Err(format!(
            "ffmpeg failed: {}",
            err.chars().take(200).collect::<String>()
        ));
    }
    if String::from_utf8_lossy(&output.stderr).lines().any(reading_failed) {
        return Err("the connection to the source was lost".to_string());
    }
    let mut bytes = output.stdout;
    if bytes.len() > MAX_SRT_BYTES {
        bytes.truncate(MAX_SRT_BYTES);
    }
    let text = String::from_utf8_lossy(&bytes).to_string();
    if text.trim().is_empty() {
        return Err("no subtitle content extracted".to_string());
    }
    Ok(text)
}

/// The player's own default, some hosts refuse anything unknown.
const DEFAULT_UA: &str = "VLC/3.0.20 LibVLC/3.0.20";
const LINES_EVENT: &str = "subs://lines";
/// Lines found together are sent together.
const FLUSH: Duration = Duration::from_millis(60);
/// No byte of progress for this long: the source is stuck.
const STALL: Duration = Duration::from_secs(45);
/// The index sits at the end of the file: reading the video wins over a slow one.
const INDEX_TIMEOUT: Duration = Duration::from_secs(5);

/// One subtitle line, timed like the player's clock (the file starts at 0).
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Cue {
    pub start: f64,
    pub end: f64,
    pub text: String,
    pub style: String,
}

/// Lines found so far; every line before `up_to` has been sent.
pub struct Progress {
    pub cues: Vec<Cue>,
    pub up_to: Option<f64>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LinesEvent {
    id: String,
    cues: Vec<Cue>,
    up_to: Option<f64>,
    /// "limit": stopped at the requested time. "eof": no more lines in the file.
    done: Option<&'static str>,
    error: Option<String>,
}

struct Job {
    source: String,
    stream_index: usize,
    headers: HashMap<String, String>,
    from: f64,
    until: f64,
}

/// How many reads stopped ahead of their start are remembered.
const MAX_STOPPED: usize = 32;

/// The one running read, ended together with its ffmpeg process by starting
/// another or by stopping it.
struct Reads {
    running: Option<(String, AbortHandle)>,
    /// Stopped before they began: the interface sends both at nearly the same
    /// time, and the stop can overtake the start.
    stopped: VecDeque<String>,
}

static READS: Mutex<Reads> = Mutex::new(Reads::new());

impl Reads {
    const fn new() -> Self {
        Self { running: None, stopped: VecDeque::new() }
    }

    fn end(&mut self) {
        if let Some((_, task)) = self.running.take() {
            task.abort();
        }
    }

    /// Lets `begin` take the place of the running read, unless `id` has been
    /// stopped already.
    fn start(&mut self, id: String, begin: impl FnOnce() -> AbortHandle) {
        if let Some(at) = self.stopped.iter().position(|s| *s == id) {
            self.stopped.remove(at);
            return;
        }
        self.end();
        self.running = Some((id, begin()));
    }

    /// Stops the read with this id, or whichever is running.
    fn stop(&mut self, id: Option<&str>) {
        match id {
            Some(id) if self.running.as_ref().is_none_or(|(running, _)| running != id) => {
                if self.stopped.len() == MAX_STOPPED {
                    self.stopped.pop_front();
                }
                self.stopped.push_back(id.to_string());
            }
            _ => self.end(),
        }
    }
}

fn reads() -> std::sync::MutexGuard<'static, Reads> {
    READS.lock().unwrap_or_else(|e| e.into_inner())
}

#[tauri::command]
pub async fn subtitle_stream_start(
    app: AppHandle,
    id: String,
    source: String,
    stream_index: Option<u32>,
    headers: Option<HashMap<String, String>>,
    from_sec: f64,
    until_sec: f64,
) -> Result<(), String> {
    let job = Job {
        source: local_path(&source),
        stream_index: stream_index.unwrap_or(0) as usize,
        headers: headers.unwrap_or_default(),
        from: from_sec.max(0.0),
        until: until_sec,
    };
    let event_id = id.clone();
    let read = async move {
        let send = |cues, up_to, done, error| {
            let _ = app.emit(LINES_EVENT, LinesEvent { id: event_id.clone(), cues, up_to, done, error });
        };
        let end = read_lines(&job, &mut |p: Progress| send(p.cues, p.up_to, None, None)).await;
        match end {
            Ok(true) => send(Vec::new(), None, Some("eof"), None),
            Ok(false) => send(Vec::new(), None, Some("limit"), None),
            Err(e) => send(Vec::new(), None, None, Some(e)),
        }
    };
    reads().start(id, || tokio::spawn(read).abort_handle());
    Ok(())
}

#[tauri::command]
pub fn subtitle_stream_stop(id: Option<String>) {
    reads().stop(id.as_deref());
}

/// Ok(true) when the file has no lines after the requested time.
async fn read_lines(job: &Job, emit: &mut (dyn FnMut(Progress) + Send)) -> Result<bool, String> {
    let mut from = job.from;
    // MP4 files are skipped: ffmpeg already jumps from line to line in them.
    if !is_mp4(&job.source) {
        let open = crate::sub_index::open_cached(&job.source, &job.headers, job.stream_index);
        let read = match tokio::time::timeout(INDEX_TIMEOUT, open).await {
            Ok(Ok(index)) => {
                let mut note = |p: Progress| {
                    from = p.up_to.unwrap_or(from).max(from);
                    emit(p);
                };
                index.stream(job.from, job.until, &mut note).await
            }
            Ok(Err(e)) => Err(e),
            Err(_) => Err("index timed out".into()),
        };
        match read {
            Ok(eof) => return Ok(eof),
            Err(e) => eprintln!("[harbor::subs] no index ({}), reading {} with ffmpeg", e, host_of(&job.source)),
        }
    }
    read_with_ffmpeg(job, from, emit).await
}

async fn read_with_ffmpeg(job: &Job, from: f64, emit: &mut (dyn FnMut(Progress) + Send)) -> Result<bool, String> {
    let ffmpeg = crate::transcode::locate_ffmpeg().ok_or_else(|| "ffmpeg not found".to_string())?;
    let mut cmd = tokio::process::Command::new(&ffmpeg);
    cmd.args(ffmpeg_args(job, from));
    #[cfg(windows)]
    {
        cmd.creation_flags(0x0800_0000);
    }
    cmd.kill_on_drop(true);
    cmd.stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped());
    let mut child = cmd.spawn().map_err(|e| format!("ffmpeg spawn: {}", e))?;
    let mut lines = BufReader::new(child.stdout.take().ok_or("no output")?).lines();
    let mut notes = BufReader::new(child.stderr.take().ok_or("no output")?).lines();

    let mut waiting: Vec<Cue> = Vec::new();
    let mut up_to: Option<f64> = None;
    let mut tick_ms = 1.0; // milliseconds per packet time unit
    let mut errors = String::new();
    let mut cut = false;
    let (mut lines_open, mut notes_open) = (true, true);
    let mut flush = tokio::time::interval(FLUSH);
    flush.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    let mut last_sign = tokio::time::Instant::now();
    let mut sent_to = from;
    let reached = loop {
        if !lines_open && !notes_open {
            break false;
        }
        tokio::select! {
            line = lines.next_line(), if lines_open => match line {
                Ok(Some(l)) => {
                    last_sign = tokio::time::Instant::now();
                    if let Some(cue) = parse_dialogue(&l) {
                        if cue.start >= job.until {
                            break true;
                        }
                        // Without video packets to follow, lines mark the way.
                        up_to = Some(up_to.unwrap_or(from).max(cue.start));
                        if cue.end >= from {
                            waiting.push(cue);
                        }
                    }
                }
                _ => lines_open = false,
            },
            note = notes.next_line(), if notes_open => match note {
                Ok(Some(l)) => {
                    last_sign = tokio::time::Instant::now();
                    if let Some(ms) = parse_time_base(&l) {
                        tick_ms = ms;
                    } else if let Some(t) = parse_packet_time(&l) {
                        let at = t as f64 * tick_ms / 1000.0;
                        if at >= job.until {
                            break true;
                        }
                        up_to = Some(up_to.unwrap_or(from).max(at));
                    } else if !l.starts_with('#') {
                        cut |= reading_failed(&l);
                        if errors.len() < 400 {
                            errors.push_str(&l);
                            errors.push(' ');
                        }
                    }
                }
                _ => notes_open = false,
            },
            _ = flush.tick() => {
                let moved = up_to.is_some_and(|t| t - sent_to >= 5.0);
                if !waiting.is_empty() || moved {
                    sent_to = up_to.unwrap_or(sent_to);
                    emit(Progress { cues: std::mem::take(&mut waiting), up_to });
                }
                if last_sign.elapsed() > STALL {
                    return Err("no data from the source".into());
                }
            }
        }
    };
    if !waiting.is_empty() || up_to.is_some() {
        emit(Progress { cues: waiting, up_to: if reached { Some(job.until) } else { up_to } });
    }
    if reached {
        return Ok(false); // dropping the child ends ffmpeg
    }
    let status = child.wait().await.map_err(|e| e.to_string())?;
    if !status.success() {
        let text = errors.replace(&job.source, &host_of(&job.source));
        return Err(format!("ffmpeg failed: {}", text.chars().take(200).collect::<String>().trim()));
    }
    if cut {
        return Err("the connection to the source was lost".into());
    }
    Ok(true)
}

/// ffmpeg ends without an error code when the source breaks off in the middle,
/// as if the file ended there; only its messages tell. "Stream ends prematurely"
/// is not one of them: it is also said when the connection was taken up again.
fn reading_failed(message: &str) -> bool {
    message.contains("Error during demuxing") || message.contains("Input/output error")
}

/// What ffmpeg needs to know before `-i` to read `source`.
fn source_args(source: &str, headers: &HashMap<String, String>) -> Vec<String> {
    if !source.starts_with("http://") && !source.starts_with("https://") {
        return Vec::new();
    }
    let is_agent = |name: &str| name.eq_ignore_ascii_case("user-agent");
    let agent = headers.iter().find(|(k, _)| is_agent(k)).map_or(DEFAULT_UA, |(_, v)| v.as_str());
    let rest: String = headers.iter().filter(|(k, _)| !is_agent(k)).map(|(k, v)| format!("{}: {}\r\n", k, v)).collect();
    let mut args = vec!["-user_agent", agent];
    if !rest.is_empty() {
        args.extend(["-headers", &rest]);
    }
    args.extend(["-reconnect", "1", "-reconnect_delay_max", "5"]);
    args.into_iter().map(String::from).collect()
}

/// Lines go to stdout as ASS events, as soon as each is read. The video is not
/// decoded: its packet times, on stderr, tell how far the file has been read
/// when nobody is speaking.
fn ffmpeg_args(job: &Job, from: f64) -> Vec<String> {
    let mut a: Vec<String> = ["-nostdin", "-hide_banner", "-loglevel", "error"].map(String::from).to_vec();
    a.extend(source_args(&job.source, &job.headers));
    let mut add = |items: &[&str]| a.extend(items.iter().map(|s| s.to_string()));
    add(&["-probesize", "2M", "-analyzeduration", "1000000"]);
    // Times of the file itself, counted from its start like the player does.
    add(&["-copyts", "-start_at_zero"]);
    if from > 0.5 {
        add(&["-ss", &format!("{:.3}", from)]);
    }
    add(&["-i", &job.source, "-map", &format!("0:s:{}", job.stream_index)]);
    add(&["-c:s", "ass", "-f", "ass", "-ignore_readorder", "1", "-flush_packets", "1", "pipe:1"]);
    if !is_mp4(&job.source) {
        add(&["-map", "0:V:0?", "-c", "copy", "-f", "framecrc", "-flush_packets", "1", "pipe:2"]);
    }
    a
}

/// `Dialogue: 0,0:04:50.02,0:04:52.52,Default,,0,0,0,,text`
fn parse_dialogue(line: &str) -> Option<Cue> {
    let mut parts = line.strip_prefix("Dialogue:")?.splitn(10, ',');
    let start = parse_clock(parts.nth(1)?)?;
    let end = parse_clock(parts.next()?)?;
    let style = parts.next()?.trim().to_string();
    let text = parts.nth(5)?.trim_end().to_string();
    if text.is_empty() {
        return None;
    }
    Some(Cue { start, end, text, style })
}

fn parse_clock(s: &str) -> Option<f64> {
    let mut parts = s.trim().split(':');
    let h: f64 = parts.next()?.parse().ok()?;
    let m: f64 = parts.next()?.parse().ok()?;
    let sec: f64 = parts.next()?.parse().ok()?;
    Some(h * 3600.0 + m * 60.0 + sec)
}

/// `#tb 0: 1/1000`, as milliseconds per unit.
fn parse_time_base(line: &str) -> Option<f64> {
    let (num, den) = line.strip_prefix("#tb 0:")?.trim().split_once('/')?;
    let (num, den): (f64, f64) = (num.parse().ok()?, den.parse().ok()?);
    (den > 0.0).then_some(num * 1000.0 / den)
}

/// `0,     288023,     288023,       41,    51291, 0x674e905a`
fn parse_packet_time(line: &str) -> Option<i64> {
    let mut parts = line.split(',');
    parts.next()?.trim().parse::<u32>().ok()?;
    let dts = parts.next()?.trim().parse().ok()?;
    parts.next()?.trim().parse::<i64>().ok()?;
    Some(dts)
}

fn is_mp4(source: &str) -> bool {
    let path = source.split(['?', '#']).next().unwrap_or(source).to_ascii_lowercase();
    [".mp4", ".m4v", ".mov"].iter().any(|e| path.ends_with(e))
}

fn local_path(source: &str) -> String {
    if !source.starts_with("file://") {
        return source.to_string();
    }
    url::Url::parse(source)
        .ok()
        .and_then(|u| u.to_file_path().ok())
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|| source.to_string())
}

/// What may be shown of a source: links can hold access tokens.
fn host_of(source: &str) -> String {
    match url::Url::parse(source) {
        Ok(u) if u.host_str().is_some() => u.host_str().unwrap_or_default().to_string(),
        _ => "local file".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn job(source: &str, from: f64, until: f64) -> Job {
        Job { source: source.into(), stream_index: 0, headers: HashMap::new(), from, until }
    }

    #[test]
    fn dialogue_line() {
        let c = parse_dialogue("Dialogue: 0,1:04:50.02,1:04:52.52,Main,,0,0,0,,Yes, sir.\\N{\\i1}Now").unwrap();
        assert!((c.start - 3890.02).abs() < 1e-6 && (c.end - 3892.52).abs() < 1e-6);
        assert_eq!((c.style.as_str(), c.text.as_str()), ("Main", "Yes, sir.\\N{\\i1}Now"));
        assert_eq!(parse_dialogue("Format: Layer, Start, End"), None);
        assert_eq!(parse_dialogue("Dialogue: 0,0:00:00.00,0:00:01.00,Main,,0,0,0,,"), None);
    }

    #[test]
    fn packet_times() {
        assert_eq!(parse_time_base("#tb 0: 1/90000").map(|t| t * 90000.0), Some(1000.0));
        assert_eq!(parse_packet_time("0,     288023,     288065,       41,    51291, 0x674e905a, F=0x0"), Some(288023));
        assert_eq!(parse_packet_time("#dimensions 0: 640x360"), None);
        assert_eq!(parse_packet_time("Error opening input: Server returned 404"), None);
    }

    #[test]
    fn links_are_never_shown() {
        assert_eq!(host_of("https://cdn.example.com/dl/TOKEN/film.mkv?key=SECRET"), "cdn.example.com");
        assert_eq!(host_of("C:\\Users\\me\\film.mkv"), "local file");
    }

    #[test]
    fn arguments_follow_the_source() {
        let mut j = job("https://x.test/a.mkv?token=1", 290.0, 600.0);
        j.headers.insert("User-Agent".into(), "UA".into());
        j.headers.insert("Referer".into(), "https://r.test/".into());
        let a = ffmpeg_args(&j, 290.0).join(" ");
        assert!(a.contains("-user_agent UA -headers Referer: https://r.test/\r\n"));
        assert!(a.contains("-copyts -start_at_zero -ss 290.000 -i https://x.test/a.mkv?token=1 -map 0:s:0"));
        assert!(a.contains("0:V:0?"));
        let local = ffmpeg_args(&job("/films/a.mp4", 0.0, 60.0), 0.0).join(" ");
        assert!(!local.contains("-user_agent") && !local.contains("-ss") && !local.contains("0:V:0?"));
    }

    #[tokio::test]
    async fn a_stop_that_overtakes_its_start_still_counts() {
        let mut reads = Reads::new();
        let begin = || tokio::spawn(std::future::pending::<()>()).abort_handle();
        reads.start("b".into(), begin);
        reads.stop(Some("a"));
        reads.start("a".into(), || panic!("it was stopped before"));
        assert_eq!(reads.running.as_ref().unwrap().0, "b", "the newer read goes on");
        reads.start("a".into(), begin);
        let task = reads.running.as_ref().unwrap().1.clone();
        reads.stop(Some("a"));
        tokio::task::yield_now().await;
        assert!(reads.running.is_none() && task.is_finished());
        for i in 0..1000 {
            reads.stop(Some(&i.to_string()));
        }
        assert_eq!(reads.stopped.len(), MAX_STOPPED);
    }

    /// A film of one minute with a line every second, or None without ffmpeg.
    fn film(name: &str) -> Option<Vec<u8>> {
        let ffmpeg = crate::transcode::locate_ffmpeg()?;
        let dir = std::env::temp_dir().join(format!("harbor-{}-{}", name, std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let (srt, mkv) = (dir.join("a.srt"), dir.join("a.mkv"));
        let lines: String = (0..60).map(|i| format!("{}\n00:00:{i:02},000 --> 00:00:{i:02},900\nLine {i}.\n\n", i + 1)).collect();
        std::fs::write(&srt, lines).unwrap();
        let done = std::process::Command::new(ffmpeg)
            .args(["-nostdin", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=10:duration=60", "-i"])
            .arg(&srt)
            .args(["-map", "0", "-map", "1", "-c:v", "mpeg4", "-c:s", "srt"])
            .arg(&mkv)
            .status()
            .unwrap();
        assert!(done.success());
        let data = std::fs::read(&mkv).unwrap();
        let _ = std::fs::remove_dir_all(&dir);
        Some(data)
    }

    /// Serves `film` and breaks off half way: every time, or only the first
    /// time while the rest can be asked for.
    async fn breaking_server(film: Vec<u8>, only_once: bool) -> String {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let server = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}/film.mkv", server.local_addr().unwrap());
        tokio::spawn(async move {
            let mut broken = false;
            loop {
                let (mut socket, _) = server.accept().await.unwrap();
                let mut request = vec![0; 4096];
                let n = socket.read(&mut request).await.unwrap_or(0);
                let request = String::from_utf8_lossy(&request[..n]).to_lowercase();
                let from: usize = match request.split_once("range: bytes=") {
                    Some((_, range)) if only_once => range.split('-').next().unwrap().parse().unwrap(),
                    _ => 0,
                };
                let half = film.len() / 2;
                let to = if from < half && !(only_once && broken) { half } else { film.len() };
                broken |= to == half;
                let status = if only_once { "206 Partial Content" } else { "200 OK" };
                let mut head = format!("HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n", film.len() - from);
                if only_once {
                    head += &format!("Accept-Ranges: bytes\r\nContent-Range: bytes {from}-{}/{}\r\n", film.len() - 1, film.len());
                }
                let _ = socket.write_all(format!("{head}\r\n").as_bytes()).await;
                let _ = socket.write_all(&film[from..to]).await;
                let _ = socket.shutdown().await;
            }
        });
        url
    }

    async fn read_all(url: &str) -> (Result<bool, String>, usize, f64) {
        let (mut lines, mut up_to) = (0, 0.0);
        let end = read_with_ffmpeg(&job(url, 0.0, 9999.0), 0.0, &mut |p: Progress| {
            lines += p.cues.len();
            up_to = p.up_to.unwrap_or(up_to);
        })
        .await;
        (end, lines, up_to)
    }

    #[tokio::test]
    async fn a_lost_connection_is_not_the_end_of_the_file() {
        let Some(film) = film("lost") else { return };
        let (end, lines, up_to) = read_all(&breaking_server(film, false).await).await;
        assert_eq!(end, Err("the connection to the source was lost".into()));
        assert!(lines > 10 && lines < 50 && up_to < 50.0, "what came before counts: {lines} lines up to {up_to}");
    }

    #[tokio::test]
    async fn a_connection_taken_up_again_reads_to_the_end() {
        let Some(film) = film("again") else { return };
        let (end, lines, _) = read_all(&breaking_server(film, true).await).await;
        assert_eq!((end, lines), (Ok(true), 60));
    }

    #[tokio::test]
    async fn a_track_read_at_once_is_whole_or_an_error() {
        let Some(film) = film("whole") else { return };
        let read = |url| subtitle_extract(url, None, None, None);
        let whole = read(breaking_server(film.clone(), true).await).await.unwrap();
        assert_eq!(whole.matches("Line ").count(), 60);
        let lost = read(breaking_server(film, false).await).await;
        assert_eq!(lost, Err("the connection to the source was lost".into()));
    }

    /// Against real files: SUBS_TEST_URL=http://127.0.0.1:8901/film.mkv
    /// cargo test --lib real_file -- --ignored --nocapture
    #[tokio::test]
    #[ignore]
    async fn real_file() {
        let url = std::env::var("SUBS_TEST_URL").expect("SUBS_TEST_URL");
        let num = |k: &str, d: f64| std::env::var(k).ok().and_then(|v| v.parse().ok()).unwrap_or(d);
        let j = job(&url, num("SUBS_FROM", 0.0), num("SUBS_UNTIL", 480.0));
        let begun = std::time::Instant::now();
        let mut all = 0;
        let mut show = |p: Progress| {
            all += p.cues.len();
            for c in &p.cues {
                println!("{:7.3}s  {:8.3} -> {:8.3}  {}", begun.elapsed().as_secs_f64(), c.start, c.end, c.text);
            }
            println!("{:7.3}s  up to {:?}", begun.elapsed().as_secs_f64(), p.up_to);
        };
        let end = if std::env::var("SUBS_FFMPEG").is_ok() {
            read_with_ffmpeg(&j, j.from, &mut show).await
        } else {
            read_lines(&j, &mut show).await
        };
        println!("end {:?}, {} lines, {:.3}s", end, all, begun.elapsed().as_secs_f64());
    }

    /// Needs the same SUBS_TEST_URL, slow enough not to finish at once.
    #[tokio::test]
    #[ignore]
    async fn real_file_stops() {
        let url = std::env::var("SUBS_TEST_URL").expect("SUBS_TEST_URL");
        let running = |url: &str| {
            let out = std::process::Command::new("pgrep").args(["-fc", &format!("^[^ ]*ffmpeg.*{}", url)]).output().unwrap();
            String::from_utf8_lossy(&out.stdout).trim().parse::<u32>().unwrap()
        };
        let u = url.clone();
        let task = tokio::spawn(async move {
            let j = job(&u, 100.0, 9999.0);
            read_with_ffmpeg(&j, 100.0, &mut |_| {}).await
        });
        reads().start("a".into(), || task.abort_handle());
        tokio::time::sleep(Duration::from_millis(1500)).await;
        assert_eq!(running(&url), 1);
        reads().stop(Some("another"));
        tokio::time::sleep(Duration::from_millis(300)).await;
        assert_eq!(running(&url), 1, "only its own id stops it");
        reads().stop(Some("a"));
        tokio::time::sleep(Duration::from_millis(500)).await;
        assert_eq!(running(&url), 0);
    }
}
