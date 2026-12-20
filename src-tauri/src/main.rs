#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod bench;
mod config;
mod machine;
mod server;
use config::*;
use serde::Serialize;
use std::{path::PathBuf, sync::Mutex};
use tauri::Manager;

struct Store {
    dir: PathBuf,
    base: PathBuf,
    build: String,
    lock: Mutex<()>,
}
impl Store {
    fn new(_app: &tauri::App) -> Self {
        #[cfg(feature = "fixture")]
        {
            let dir = std::env::current_dir()
                .unwrap()
                .join(".local/test-game/cfg");
            Self {
                base: dir.with_file_name("profiles"),
                dir,
                build: "TEST".into(),
                lock: Mutex::new(()),
            }
        }
        #[cfg(not(feature = "fixture"))]
        {
            let (dir, build) = machine::detect().unwrap_or_default();
            let base = _app
                .path()
                .app_local_data_dir()
                .expect("local data")
                .join("profiles");
            Self {
                dir,
                base,
                build,
                lock: Mutex::new(()),
            }
        }
    }
    fn load(&self) -> Result<Files> {
        if self.dir.as_os_str().is_empty() {
            return Err(
                "Steam не нашёл Rust. Проверьте установку и запустите игру хотя бы один раз."
                    .into(),
            );
        }
        Files::load(&self.dir)
    }
    fn current(&self, revision: &str) -> Result<Files> {
        let f = self.load()?;
        if f.revision() != revision {
            return Err("Файлы на диске изменились. Обновите данные.".into());
        }
        Ok(f)
    }
    fn data(&self) -> Result<Data> {
        Ok(Data {
            dir: self.dir.display().to_string(),
            base: self.base.display().to_string(),
            build: self.build.clone(),
            view: self.load()?.view(),
            profiles: profiles(&self.base),
            stats: machine::stats(&self.dir),
        })
    }
}
#[derive(Serialize)]
struct Data {
    dir: String,
    base: String,
    build: String,
    view: View,
    profiles: Vec<Profile>,
    stats: machine::Stats,
}
#[tauri::command]
fn load(s: tauri::State<Store>) -> Result<Data> {
    s.data()
}
#[tauri::command]
fn monitor(s: tauri::State<Store>) -> machine::Stats {
    machine::stats(&s.dir)
}
#[tauri::command]
fn preview(s: tauri::State<Store>, id: String) -> Result<View> {
    Ok(profile_files(&s.base, &id)?.view())
}
#[tauri::command]
fn save(
    s: tauri::State<Store>,
    revision: String,
    name: String,
    cfg: Map,
    binds: Map,
) -> Result<Vec<Profile>> {
    let _guard = s.lock.lock().map_err(err)?;
    s.current(&revision)?
        .edit(&cfg, &binds)?
        .save(&s.base, name)?;
    Ok(profiles(&s.base))
}
#[tauri::command]
fn apply(
    s: tauri::State<Store>,
    revision: String,
    cfg: Map,
    binds: Map,
    restore: Option<String>,
    scope: String,
) -> Result<Data> {
    let _guard = s.lock.lock().map_err(err)?;
    let before = s.current(&revision)?;
    let after = match restore {
        Some(id) => {
            let mut files = profile_files(&s.base, &id)?;
            match scope.as_str() {
                "both" => {}
                "cfgonly" => files.keys.clone_from(&before.keys),
                "bindonly" => files.client.clone_from(&before.client),
                _ => return Err("Проверьте выбор файлов".into()),
            }
            files
        }
        None => before.edit(&cfg, &binds)?,
    };
    if let Some(process) = machine::blocked() {
        return Err(format!("Запись заблокирована • {process}"));
    }
    commit(&s.dir, &s.base, &before, &after)?;
    s.data()
}
#[tauri::command]
fn launch() -> Result<()> {
    std::process::Command::new(r"C:\Windows\explorer.exe")
        .arg("steam://rungameid/252490")
        .spawn()
        .map_err(err)?;
    Ok(())
}
fn main() {
    tauri::Builder::default()
        .setup(|app| {
            app.manage(Store::new(app));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load,
            monitor,
            preview,
            save,
            apply,
            launch,
            bench::capture,
            server::server_path,
            server::start_server
        ])
        .run(tauri::generate_context!())
        .expect("OptimiRUSTer");
}

#[cfg(test)]
mod tests;
