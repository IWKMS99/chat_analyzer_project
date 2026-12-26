//! Save only a user-picked destination. No arbitrary filesystem paths or
//! general write primitives are exposed to the renderer.
use std::{
    fs::{self, OpenOptions},
    io::Write,
    path::Path,
    sync::atomic::{AtomicU64, Ordering},
};

fn extension(name: &str) -> Result<&str, String> {
    if name.len() > 120
        || !name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b))
    {
        return Err("name".into());
    }
    let (base, ext) = name.split_once('.').ok_or("name")?;
    if !(base.starts_with("chat-") || base == "transcript")
        || !matches!(
            ext,
            "png" | "html" | "csv" | "json" | "zip" | "pdf" | "srt" | "txt" | "mp4" | "webm"
        )
    {
        return Err("name".into());
    }
    Ok(ext)
}

fn save_to(path: &Path, bytes: &[u8]) -> Result<(), String> {
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let dir = path.parent().ok_or("destination")?;
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    // Keep the previous document intact on a full disk or a failed write.
    for _ in 0..50 {
        let id = NEXT.fetch_add(1, Ordering::Relaxed);
        let temp = dir.join(format!(".chat-analyzer-{}-{id}.tmp", std::process::id()));
        let mut out = match options.open(&temp) {
            Ok(file) => file,
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(_) => return Err("destination".into()),
        };
        let result = out.write_all(bytes).and_then(|_| out.sync_all());
        drop(out);
        if result.and_then(|_| fs::rename(&temp, path)).is_err() {
            let _ = fs::remove_file(&temp);
            return Err("destination".into());
        }
        return Ok(());
    }
    Err("destination".into())
}

#[tauri::command]
pub async fn save_output(request: tauri::ipc::Request<'_>) -> Result<bool, String> {
    let name = request
        .headers()
        .get("x-export-name")
        .and_then(|s| s.to_str().ok())
        .ok_or("name")?
        .to_owned();
    let ext = extension(&name)?.to_owned();
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else {
        return Err("body".into());
    };
    if data.is_empty() {
        return Err("body".into());
    }
    let Some(selected) = rfd::AsyncFileDialog::new()
        .set_file_name(name)
        .add_filter(ext.to_ascii_uppercase(), &[ext.as_str()])
        .save_file()
        .await
    else {
        return Ok(false);
    };
    let path = selected.path().to_path_buf();
    if !path
        .extension()
        .and_then(|s| s.to_str())
        .is_some_and(|s| s.eq_ignore_ascii_case(&ext))
    {
        return Err("extension".into());
    }
    let bytes = data.clone();
    tauri::async_runtime::spawn_blocking(move || save_to(&path, &bytes))
        .await
        .map_err(|_| "destination".to_string())??;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn limits_to_supported_documents() {
        for name in [
            "chat-award-1.png",
            "chat-2026-01-01_2026-03-01-daily.csv",
            "chat-book.pdf",
            "transcript.srt",
        ] {
            assert!(extension(name).is_ok())
        }
        for name in [
            "other.pdf",
            "chat-name.exe",
            "chat-../.zip",
            "chat-abc.txt.exe",
            "chat-.png:alternate",
            "chat-x.exe.png",
        ] {
            assert!(extension(name).is_err())
        }
    }

    #[test]
    fn save_and_replace_only_the_requested_document() {
        let root = std::env::temp_dir().join(format!("chat-export-test-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let target = root.join("report.txt");
        save_to(&target, b"one").unwrap();
        save_to(&target, b"second").unwrap();
        assert_eq!(fs::read(&target).unwrap(), b"second");
        assert_eq!(fs::read_dir(&root).unwrap().count(), 1);
        fs::remove_file(target).unwrap();
        fs::remove_dir(root).unwrap();
    }
}
