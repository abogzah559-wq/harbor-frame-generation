//! Boost's two text files in %LOCALAPPDATA%\app.harbor\boost. They stay on
//! this PC: nothing here or elsewhere in Harbor sends them anywhere.
//!   boost-log.txt   what Boost saw and did, enough to diagnose a report
//!   player-log.txt  tagged console lines of the player
//! Links, tokens and file names are removed before lines get here
//! (src/lib/redact.ts); the Windows user folder is removed here.

use std::io::Write;
use std::path::{Path, PathBuf};

const BOOST_LOG: &str = "boost-log.txt";
const PLAYER_LOG: &str = "player-log.txt";

/// Replace the user's folder, however the slashes are written.
fn hide_home(line: &str, home: &str) -> String {
    if home.len() < 4 {
        return line.to_string();
    }
    let mut out = line.to_string();
    for form in [home.replace('\\', "\\\\"), home.to_string(), home.replace('\\', "/")] {
        let needle = form.to_lowercase();
        while let Some(at) = out.to_lowercase().find(&needle) {
            // Lowercasing can change byte lengths for a few letters.
            if !out.is_char_boundary(at) || !out.is_char_boundary(at + needle.len()) || at + needle.len() > out.len() {
                break;
            }
            out.replace_range(at..at + needle.len(), "%USERPROFILE%");
        }
    }
    out
}

fn append(dir: &Path, name: &str, max: u64, lines: &[String]) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)?;
    let path = dir.join(name);
    if std::fs::metadata(&path).is_ok_and(|m| m.len() > max) {
        std::fs::rename(&path, dir.join(name.replace(".txt", ".old.txt")))?;
    }
    let home = std::env::var("USERPROFILE").unwrap_or_default();
    let text: String = lines.iter().map(|l| hide_home(l, &home) + "\r\n").collect();
    std::fs::OpenOptions::new().create(true).append(true).open(&path)?.write_all(text.as_bytes())
}

/// Append diagnostic lines of the player.
#[tauri::command]
pub fn boost_log(lines: Vec<String>) {
    if let Some(r) = super::root() {
        let _ = append(&r, PLAYER_LOG, 2_000_000, &lines);
    }
}

/// Append lines to Boost's own log.
#[tauri::command]
pub fn boost_report(lines: Vec<String>) {
    if let Some(r) = super::root() {
        let _ = append(&r, BOOST_LOG, 5_000_000, &lines);
    }
}

/// Open the folder with boost-log.txt selected.
#[tauri::command]
pub fn boost_open_log() -> Result<(), String> {
    let r = super::root().ok_or("LOCALAPPDATA is not set")?;
    let path: PathBuf = r.join(BOOST_LOG);
    if !path.is_file() {
        append(&r, BOOST_LOG, 5_000_000, &[]).map_err(|e| e.to_string())?;
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("explorer.exe")
            .raw_arg(format!("/select,\"{}\"", path.display()))
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hides_the_user_folder() {
        let home = "C:\\Users\\Some One";
        for (line, want) in [
            ("at C:\\Users\\Some One\\AppData\\x.vpy", "at %USERPROFILE%\\AppData\\x.vpy"),
            ("{\"p\":\"c:\\\\users\\\\some one\\\\x\"}", "{\"p\":\"%USERPROFILE%\\\\x\"}"),
            ("file=[C:/Users/Some One/a] C:/Users/some one/b", "file=[%USERPROFILE%/a] %USERPROFILE%/b"),
            ("nothing", "nothing"),
        ] {
            assert_eq!(hide_home(line, home), want);
        }
        assert_eq!(hide_home("C:\\x", ""), "C:\\x");
    }

    #[test]
    fn rotates_once_the_file_is_large() {
        let dir = std::env::temp_dir().join(format!("harbor-log-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        for i in 0..4 {
            append(&dir, "a.txt", 10, &[format!("line {i} 0123456789")]).unwrap();
        }
        assert_eq!(std::fs::read_to_string(dir.join("a.txt")).unwrap(), "line 3 0123456789\r\n");
        assert_eq!(std::fs::read_to_string(dir.join("a.old.txt")).unwrap(), "line 2 0123456789\r\n");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
