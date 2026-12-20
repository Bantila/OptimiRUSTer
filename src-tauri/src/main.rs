#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod bench;
mod config;
mod desktop;
mod machine;
mod sensors;
mod server;
mod tweaks;
use config::*;
use serde::Serialize;
use std::{path::PathBuf, sync::Mutex};
use tauri::Manager;

fn allow_changes() -> Result<()> {
    if !cfg!(feature = "fixture") && std::env::var_os("OPTIMIRUSTER_READ_ONLY").is_some() {
        return Err("Проверка без записи".into());
    }
    Ok(())
}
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
        if !self.dir.is_dir() {
            return Err(
                "Папка cfg отсутствует. Запустите Rust или восстановите её из профиля.".into(),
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
            archive: profiles(&self.base.join("archive")),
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
    archive: Vec<Profile>,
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
    allow_changes()?;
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
    allow_changes()?;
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
fn archive_profile(s: tauri::State<Store>, id: String, undo: bool) -> Result<Vec<Profile>> {
    allow_changes()?;
    let _guard = s.lock.lock().map_err(err)?;
    let archive = s.base.join("archive");
    let (src, dst) = if undo {
        (&archive, &s.base)
    } else {
        (&s.base, &archive)
    };
    profile_files(src, &id)?;
    std::fs::create_dir_all(dst).map_err(err)?;
    if dst.join(&id).exists() {
        return Err("Такая копия уже существует".into());
    }
    std::fs::rename(src.join(&id), dst.join(&id)).map_err(err)?;
    Ok(profiles(&s.base))
}
#[tauri::command]
fn recovery_options(s: tauri::State<Store>) -> Vec<Profile> {
    if !can_recover(&s.dir)
        || ["client.cfg", "keys.cfg"]
            .iter()
            .all(|n| s.dir.join(n).exists())
    {
        return vec![];
    }
    profiles(&s.base)
}
#[tauri::command]
fn recover(s: tauri::State<Store>, id: String) -> Result<Vec<String>> {
    allow_changes()?;
    let _guard = s.lock.lock().map_err(err)?;
    if let Some(process) = machine::blocked() {
        return Err(format!("Закройте {process}"));
    }
    fill_missing(&s.dir, &profile_files(&s.base, &id)?)
}
#[tauri::command]
fn launch() -> Result<()> {
    allow_changes()?;
    if cfg!(feature = "fixture") {
        return Ok(());
    }
    if let Some(process) = machine::blocked() {
        return Err(format!("Запуск недоступен • {process}"));
    }
    std::process::Command::new(r"C:\Windows\explorer.exe")
        .arg("steam://rungameid/252490")
        .spawn()
        .map_err(err)?;
    Ok(())
}
#[tauri::command]
fn favorites(
    s: tauri::State<Store>,
    op: String,
    expected: Option<String>,
    id: Option<String>,
) -> Result<Favorites> {
    if !s.dir.is_dir() {
        return Err("Не найдена папка игры".into());
    }
    let _guard = s.lock.lock().map_err(err)?;
    let base = s.base.join("favorites");
    if op == "list" {
        return favorite_info(&s.dir, &base);
    }
    allow_changes()?;
    if op == "restore"
        && let Some(process) = machine::blocked()
    {
        return Err(format!("Закройте {process}"));
    }
    match (op.as_str(), id) {
        ("backup", None) => save_favorites(&s.dir, &base, expected, None),
        ("restore", Some(key)) => save_favorites(&s.dir, &base, expected, Some(key)),
        _ => Err("Неизвестная операция".into()),
    }
}
fn main() {
    tauri::Builder::default()
        .setup(|app| {
            if std::env::var_os("OPTIMIRUSTER_SMOKE").is_some() {
                app.get_webview_window("main").expect("main").hide()?;
            }
            app.manage(Store::new(app));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load,
            monitor,
            sensors::sensors,
            tweaks::tweak_list,
            tweaks::tweak_apply,
            tweaks::tweak_undo,
            preview,
            save,
            apply,
            launch,
            favorites,
            recovery_options,
            recover,
            server::server_status,
            desktop::open_tool,
            desktop::display_modes,
            desktop::try_display,
            desktop::confirm_display,
            desktop::restore_display,
            desktop::plans,
            desktop::change_plan,
            desktop::connections,
            archive_profile,
            bench::capture,
            server::server_path,
            server::start_server
        ])
        .on_window_event(|_, ev| {
            if matches!(ev, tauri::WindowEvent::Destroyed) {
                let _ = desktop::restore_display();
            }
        })
        .run(tauri::generate_context!())
        .expect("OptimiRUSTer");
}

#[cfg(test)]
mod tests;
