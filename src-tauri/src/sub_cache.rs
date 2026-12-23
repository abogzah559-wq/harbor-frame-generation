//! Translated subtitles kept on disk, one small file per episode.

use std::path::{Path, PathBuf};
use std::time::SystemTime;

use tauri::{AppHandle, Manager};

const MAX_FILES: usize = 1000;

fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("ai-subs");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// A plain file name, never a path.
fn safe_name(name: &str) -> Result<&str, String> {
    let ok = !name.is_empty()
        && name.len() <= 120
        && !name.starts_with('.')
        && name.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'));
    ok.then_some(name).ok_or_else(|| "bad file name".into())
}

/// Written beside the target first: a crash never leaves half a file.
fn write_file(dir: &Path, name: &str, contents: &str) -> std::io::Result<PathBuf> {
    let path = dir.join(name);
    let part = dir.join(format!("{}.part", name));
    std::fs::write(&part, contents)?;
    std::fs::rename(&part, &path)?;
    Ok(path)
}

/// Removes the files used longest ago once there are more than `keep`.
fn prune(dir: &Path, keep: usize) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    let mut files: Vec<(SystemTime, PathBuf)> = entries
        .flatten()
        .filter_map(|e| Some((e.metadata().ok().filter(|m| m.is_file())?.modified().ok()?, e.path())))
        .collect();
    if files.len() <= keep {
        return;
    }
    files.sort_by_key(|f| std::cmp::Reverse(f.0));
    for (_, path) in files.drain(keep..) {
        let _ = std::fs::remove_file(path);
    }
}

#[tauri::command]
pub async fn subtitle_cache_read(app: AppHandle, name: String) -> Result<Option<String>, String> {
    let path = folder(&app)?.join(safe_name(&name)?);
    match std::fs::read_to_string(path) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

/// Returns the full path, which the player loads subtitles from.
#[tauri::command]
pub async fn subtitle_cache_write(app: AppHandle, name: String, contents: String) -> Result<String, String> {
    let dir = folder(&app)?;
    let path = write_file(&dir, safe_name(&name)?, &contents).map_err(|e| e.to_string())?;
    prune(&dir, MAX_FILES);
    Ok(path.to_string_lossy().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_cannot_leave_the_folder() {
        assert!(safe_name("tt1-s1e2-abc.json").is_ok());
        for bad in ["", "../x", "a/b", "a\\b", ".hidden", "C:x"] {
            assert!(safe_name(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn newest_files_stay() {
        let dir = std::env::temp_dir().join(format!("harbor-sub-cache-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        for i in 0..5 {
            write_file(&dir, &format!("{i}.json"), "x").unwrap();
            std::thread::sleep(std::time::Duration::from_millis(15));
        }
        prune(&dir, 2);
        let mut left: Vec<String> = std::fs::read_dir(&dir).unwrap().flatten().map(|e| e.file_name().to_string_lossy().into()).collect();
        left.sort();
        std::fs::remove_dir_all(&dir).unwrap();
        assert_eq!(left, ["3.json", "4.json"]);
    }
}
