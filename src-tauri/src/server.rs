use crate::config::{Result, err};
use std::{
    os::windows::process::CommandExt,
    path::PathBuf,
    process::{Child, Command},
    sync::Mutex,
};
static SERVER: Mutex<Option<Child>> = Mutex::new(None);
fn locate() -> Result<PathBuf> {
    let app = std::env::current_exe().map_err(err)?;
    let dir = app.parent().ok_or("Не найдена папка приложения")?;
    let mut paths = vec![dir.join("server").join("RustDedicated.exe")];
    if let Some((cfg, _)) = crate::machine::detect()
        && let Some(common) = cfg.parent().and_then(|p| p.parent())
    {
        paths.push(common.join("RustDedicated").join("RustDedicated.exe"));
        paths.push(
            common
                .join("Rust Dedicated Server")
                .join("RustDedicated.exe"),
        );
    }
    paths.into_iter().find(|p|p.is_file()).ok_or("Сервер не найден. Установите Rust Dedicated Server (Steam 258550) в server рядом с OptimiRUSTer.exe или в библиотеку игры.".into())
}
fn args(seed: u32, world: u32, port: u32, players: u32) -> Result<Vec<String>> {
    if seed > 2147483647
        || !(1000..=6000).contains(&world)
        || !(1024..=65532).contains(&port)
        || !(1..=500).contains(&players)
    {
        return Err("Проверьте параметры сервера".into());
    }
    Ok([
        "-batchmode",
        "+server.ip",
        "127.0.0.1",
        "+server.port",
        &port.to_string(),
        "+server.level",
        "Procedural Map",
        "+server.seed",
        &seed.to_string(),
        "+server.worldsize",
        &world.to_string(),
        "+server.maxplayers",
        &players.to_string(),
        "+server.hostname",
        "OptimiRUSTer",
        "+server.identity",
        &format!("optimiruster_{seed}_{world}"),
    ]
    .iter()
    .map(|s| s.to_string())
    .collect())
}
#[tauri::command]
pub fn server_path() -> Result<String> {
    Ok(locate()?.display().to_string())
}
#[tauri::command]
pub fn start_server(path: String, seed: u32, world: u32, port: u32, players: u32) -> Result<u32> {
    crate::allow_changes()?;
    let exe = locate()?;
    if exe != std::path::Path::new(&path) {
        return Err("Изменился путь сервера".into());
    }
    let mut slot = SERVER.lock().map_err(err)?;
    if let Some(running) = slot.as_mut()
        && running.try_wait().map_err(err)?.is_none()
    {
        return Err("Сервер уже запущен".into());
    }
    let child = Command::new(&exe)
        .current_dir(exe.parent().unwrap())
        .args(args(seed, world, port, players)?)
        .creation_flags(0x10)
        .spawn()
        .map_err(err)?;
    let id = child.id();
    *slot = Some(child);
    Ok(id)
}
#[test]
fn local_only() {
    let a = args(1234, 3000, 28015, 2).unwrap();
    assert!(a.windows(2).any(|p| p == ["+server.ip", "127.0.0.1"]));
    assert!(args(0, 2000, 0, 2).is_err());
    assert!(args(u32::MAX, 2000, 28015, 2).is_err());
}

#[derive(serde::Serialize)]
pub struct Status {
    pid: Option<u32>,
    path: Option<String>,
    plugins: Vec<String>,
    exit: Option<String>,
}
#[tauri::command]
pub fn server_status() -> Result<Status> {
    let mut guard = SERVER.lock().map_err(err)?;
    let mut pid = None;
    let mut exit = None;
    if let Some(server) = guard.as_mut() {
        if let Some(result) = server.try_wait().map_err(err)? {
            exit = Some(result.to_string())
        } else {
            pid = Some(server.id())
        }
    }
    let path = locate().ok();
    let mut plugins = Vec::new();
    if let Some(dir) = path.as_ref().and_then(|p| p.parent()) {
        for folder in ["oxide/plugins", "carbon/plugins"] {
            if let Ok(files) = dir.join(folder).read_dir() {
                for f in files.flatten().take(500) {
                    if f.path()
                        .extension()
                        .is_some_and(|s| s.eq_ignore_ascii_case("cs"))
                    {
                        plugins.push(format!("{folder}/{}", f.file_name().to_string_lossy()))
                    }
                }
            }
        }
    }
    plugins.sort();
    Ok(Status {
        pid,
        exit,
        plugins,
        path: path.map(|p| p.display().to_string()),
    })
}
