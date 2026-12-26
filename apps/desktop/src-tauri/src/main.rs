#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod exports;

use serde_json::{json, Value};
use std::{
    io::{BufRead, BufReader, Write},
    path::PathBuf,
    process::{Child, ChildStdin, ChildStdout, Command, Stdio},
    sync::{Arc, Mutex},
};
use tauri::{AppHandle, Emitter, Manager, State};

struct Worker {
    child: Child,
    output: BufReader<ChildStdout>,
}
impl Drop for Worker {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

#[derive(Default)]
struct Engine {
    worker: Mutex<Option<Worker>>,
    input: Mutex<Option<ChildStdin>>,
}

impl Engine {
    fn start(&self, app: &AppHandle) -> Result<Worker, String> {
        let resources = app.path().resource_dir().map_err(|_| "resources")?;
        let directory = app.path().app_local_data_dir().map_err(|_| "storage")?;
        // A portable copy is opt-in. Installed copies keep using the per-user data directory.
        #[cfg(target_os = "windows")]
        let directory = if resources.join("portable.txt").is_file() {
            resources.join("data")
        } else {
            directory
        };
        let binary = resources
            .join("engine")
            .join(format!("chat-library{}", std::env::consts::EXE_SUFFIX));
        let mut command = Command::new(&binary);
        command
            .arg(directory)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x08000000);
        }
        let mut child = command.spawn().map_err(|_| "engine")?;
        let output = BufReader::new(child.stdout.take().ok_or("engine")?);
        *self.input.lock().map_err(|_| "engine")? = child.stdin.take();
        Ok(Worker { child, output })
    }

    fn send(&self, data: &[u8]) -> Result<(), String> {
        let mut input = self.input.lock().map_err(|_| "engine")?;
        let pipe = input.as_mut().ok_or("engine")?;
        pipe.write_all(data)
            .and_then(|_| pipe.write_all(b"\n"))
            .and_then(|_| pipe.flush())
            .map_err(|_| "engine".to_owned())
    }

    fn run(&self, app: &AppHandle, request: Value) -> Result<Value, String> {
        let mut guard = self.worker.lock().map_err(|_| "engine")?;
        if guard.is_none() {
            *guard = Some(self.start(app)?);
        }
        let serialized = serde_json::to_vec(&request).map_err(|_| "operation")?;
        if serialized.len() >= 1_048_576 {
            return Err("range".into());
        }
        if self.send(&serialized).is_err() {
            *guard = None;
            return Err("engine".into());
        }
        let worker = guard.as_mut().ok_or("engine")?;
        loop {
            let mut line = String::new();
            if worker.output.read_line(&mut line).unwrap_or(0) == 0 {
                *guard = None;
                return Err("engine".into());
            }
            let mut response: Value = serde_json::from_str(&line).map_err(|_| "engine")?;
            if let Some(update) = response.get("progress") {
                let _ = app.emit_to("main", "library-progress", update);
                continue;
            }
            if let Some(reason) = response.get("error").and_then(Value::as_str) {
                return Err(reason.to_owned());
            }
            return Ok(response["ok"].take());
        }
    }
}

#[tauri::command]
fn interrupt(engine: State<'_, Arc<Engine>>) -> Result<(), String> {
    engine.send(b"cancel")
}

// No path from the webview is accepted. A file always comes from a native picker.
fn selected_path(data: &mut Value, path: Option<PathBuf>) -> Result<(), String> {
    let path = path.ok_or("cancelled")?;
    data["path"] = json!(path.to_str().ok_or("invalid")?);
    Ok(())
}

#[tauri::command]
async fn library(
    app: AppHandle,
    engine: State<'_, Arc<Engine>>,
    mut request: Value,
) -> Result<Value, String> {
    if !request.is_object() {
        return Err("operation".into());
    }
    request.as_object_mut().unwrap().remove("path");
    match request.get("op").and_then(Value::as_str).unwrap_or("") {
        "import" => {
            let file = rfd::AsyncFileDialog::new()
                .add_filter("Telegram JSON", &["json"])
                .pick_file()
                .await;
            selected_path(&mut request, file.map(|f| f.path().to_owned()))?;
        }
        "install" if request["local"] == true => {
            let folder = rfd::AsyncFileDialog::new().pick_folder().await;
            selected_path(&mut request, folder.map(|f| f.path().to_owned()))?;
        }
        "status" | "active" | "select" | "lock" | "unlock" | "remove" | "page" | "overview"
        | "search" | "index" | "speech" | "media" | "context" | "install" => (),
        _ => return Err("operation".into()),
    }
    let worker = Arc::clone(engine.inner());
    tauri::async_runtime::spawn_blocking(move || worker.run(&app, request))
        .await
        .map_err(|_| "engine".to_owned())?
}

fn main() {
    tauri::Builder::default()
        .manage(Arc::new(Engine::default()))
        .invoke_handler(tauri::generate_handler![
            library,
            interrupt,
            exports::save_output
        ])
        .run(tauri::generate_context!())
        .expect("Could not start Chat Analyzer");
}
