use std::io::Read;
use std::path::{Path, PathBuf};
use tauri::Manager;

fn is_font(file: &Path) -> bool {
    let ext = file.extension().and_then(|x| x.to_str()).unwrap_or("").to_ascii_lowercase();
    matches!(ext.as_str(), "otf" | "ttf" | "ttc")
}

fn has_font(dir: &Path) -> bool {
    std::fs::read_dir(dir).is_ok_and(|files| files.flatten().any(|e| is_font(&e.path())))
}

fn locate_fonts_dir(app: &tauri::AppHandle) -> Option<PathBuf> {
    let mut cands: Vec<PathBuf> = Vec::new();
    if let Ok(res) = app.path().resource_dir() {
        cands.push(res.join("fonts"));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            cands.push(dir.join("fonts"));
            cands.push(dir.join("..").join("fonts"));
            cands.push(dir.join("..").join("..").join("fonts"));
            cands.push(
                dir.join("..")
                    .join("..")
                    .join("..")
                    .join("src-tauri")
                    .join("fonts"),
            );
        }
    }
    cands.push(PathBuf::from("src-tauri").join("fonts"));
    cands.push(PathBuf::from("fonts"));
    cands.into_iter().find(|d| d.is_dir() && has_font(d))
}

/// The Thmanyah font, © Thmanyah, as `.github/scripts/pack-thmanyah.py` packs
/// it: the original files, not loose in the program folder.
const PACKED: &str = "thmanyah.pak";

/// The original font file of one weight.
fn unpack(pack: &[u8], weight: u16) -> Option<Vec<u8>> {
    let rest = pack.strip_prefix(b"HFP1")?;
    let (&count, table) = rest.split_first()?;
    let entries = table.get(..usize::from(count) * 10)?;
    let mut at = entries.len();
    for &[w0, w1, s0, s1, s2, s3, p0, p1, p2, p3] in entries.as_chunks::<10>().0 {
        let size = u32::from_le_bytes([s0, s1, s2, s3]) as usize;
        let packed = u32::from_le_bytes([p0, p1, p2, p3]) as usize;
        if u16::from_le_bytes([w0, w1]) == weight {
            let mut font = Vec::with_capacity(size);
            flate2::read::ZlibDecoder::new(table.get(at..at.checked_add(packed)?)?)
                .take(size as u64 + 1)
                .read_to_end(&mut font)
                .ok()?;
            return (font.len() == size).then_some(font);
        }
        at = at.checked_add(packed)?;
    }
    None
}

/// Serves Thmanyah to the interface as `harborfont://localhost/<weight>.otf`.
/// Anything else is not found.
pub fn serve(app: &tauri::AppHandle, path: &str) -> tauri::http::Response<Vec<u8>> {
    let font = path
        .trim_start_matches('/')
        .strip_suffix(".otf")
        .and_then(|w| w.parse().ok())
        .and_then(|w| unpack(&std::fs::read(locate_fonts_dir(app)?.join(PACKED)).ok()?, w));
    let found = font.is_some();
    tauri::http::Response::builder()
        .status(if found { 200 } else { 404 })
        .header("content-type", "font/otf")
        // Fonts are only used from another origin when it allows them.
        .header("access-control-allow-origin", "*")
        .header("cache-control", if found { "max-age=604800" } else { "no-store" })
        .body(font.unwrap_or_default())
        .unwrap_or_default()
}

/// The folder mpv takes subtitle fonts from. It can read only one and nothing
/// that is packed, so the shipped fonts and the two weights subtitles use come
/// together in Harbor's own data folder.
pub fn subtitle_fonts_dir(app: &tauri::AppHandle) -> Option<PathBuf> {
    let shipped = locate_fonts_dir(app)?;
    if !shipped.join(PACKED).is_file() {
        return Some(shipped);
    }
    let dir = app.path().app_local_data_dir().ok()?.join("sub-fonts");
    Some(if gather(&shipped, &dir).is_ok() { dir } else { shipped })
}

fn gather(shipped: &Path, dir: &Path) -> std::io::Result<()> {
    // two players that start together would write the same file
    static ONE: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    std::fs::create_dir_all(dir)?;
    let size = |p: &Path| std::fs::metadata(p).map(|m| m.len()).ok();
    for font in std::fs::read_dir(shipped)?.flatten().map(|e| e.path()).filter(|p| is_font(p)) {
        let copy = dir.join(font.file_name().unwrap_or_default());
        if size(&copy) != size(&font) {
            whole(&copy, |to| std::fs::copy(&font, to).map(drop))?;
        }
    }
    let version = size(&shipped.join(PACKED)).unwrap_or(0);
    for weight in [400, 700] {
        let copy = dir.join(format!("thmanyah-{weight}-{version}"));
        if !copy.is_file() {
            let font = unpack(&std::fs::read(shipped.join(PACKED))?, weight)
                .ok_or(std::io::ErrorKind::InvalidData)?;
            whole(&copy, |to| std::fs::write(to, &font))?;
        }
    }
    let old = |name: &str| name.starts_with("thmanyah-") && !name.ends_with(&format!("-{version}"));
    for e in std::fs::read_dir(dir)?.flatten().filter(|e| old(&e.file_name().to_string_lossy())) {
        let _ = std::fs::remove_file(e.path());
    }
    Ok(())
}

/// Under its own name only once it is complete: a copy that was cut off, by a
/// full disk or a power cut, would be taken for the font from then on.
fn whole(file: &Path, write: impl FnOnce(&Path) -> std::io::Result<()>) -> std::io::Result<()> {
    let part = file.with_extension("part");
    write(&part)?;
    std::fs::rename(part, file)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn pack(fonts: &[(u16, &[u8])]) -> Vec<u8> {
        let (mut out, mut body) = (b"HFP1".to_vec(), Vec::new());
        out.push(fonts.len() as u8);
        for (weight, font) in fonts {
            let mut z = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::best());
            z.write_all(font).unwrap();
            let z = z.finish().unwrap();
            out.extend(weight.to_le_bytes());
            out.extend((font.len() as u32).to_le_bytes());
            out.extend((z.len() as u32).to_le_bytes());
            body.extend(z);
        }
        out.extend(body);
        out
    }

    #[test]
    fn a_weight_comes_out_of_the_pack_unchanged() {
        let p = pack(&[(400, b"regular font"), (700, b"bold"), (900, b"black ones")]);
        assert_eq!(unpack(&p, 400).unwrap(), b"regular font");
        assert_eq!(unpack(&p, 900).unwrap(), b"black ones");
        assert_eq!(unpack(&p, 500), None);
        assert_eq!(unpack(&p[..p.len() - 3], 900), None);
        assert_eq!(unpack(b"HFP1\xff", 400), None);
        assert_eq!(unpack(b"", 400), None);
    }

    #[test]
    fn subtitles_get_the_shipped_fonts_and_both_weights() {
        let root = std::env::temp_dir().join(format!("harbor-fonts-{}", std::process::id()));
        let (shipped, dir) = (root.join("shipped"), root.join("used"));
        std::fs::create_dir_all(&shipped).unwrap();
        std::fs::write(shipped.join("Noto.otf"), b"noto").unwrap();
        std::fs::write(shipped.join("LICENSE.txt"), b"-").unwrap();
        std::fs::write(shipped.join(PACKED), pack(&[(400, b"r"), (700, b"bb")])).unwrap();
        for _ in 0..2 {
            gather(&shipped, &dir).unwrap();
            let mut files: Vec<_> = std::fs::read_dir(&dir).unwrap().flatten().map(|e| std::fs::read(e.path()).unwrap()).collect();
            files.sort();
            assert_eq!(files, [b"bb".to_vec(), b"noto".to_vec(), b"r".to_vec()]);
        }
        // another version of the pack takes the place of the first
        std::fs::write(shipped.join(PACKED), pack(&[(400, b"new r"), (700, b"new bold")])).unwrap();
        gather(&shipped, &dir).unwrap();
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 3);
        std::fs::remove_dir_all(root).unwrap();
    }
}
