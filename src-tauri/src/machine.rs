use serde::Serialize;
use std::{
    fs,
    os::windows::ffi::OsStrExt,
    path::{Path, PathBuf},
    ptr::null_mut,
};
use windows_sys::Win32::{
    Foundation::*,
    Storage::FileSystem::GetDiskFreeSpaceExW,
    System::{Diagnostics::ToolHelp::*, SystemInformation::*},
};
use winreg::{RegKey, enums::*};

fn field<'a>(line: &'a str, key: &str) -> Option<&'a str> {
    let mut parts = line.split('"');
    parts.next()?;
    if parts.next()? != key {
        return None;
    }
    parts.next()?;
    parts.next()
}
pub fn detect() -> Option<(PathBuf, String)> {
    let mut roots = vec![];
    if let Ok(steam) = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(r"Software\Valve\Steam")
        .and_then(|k| k.get_value::<String, _>("SteamPath"))
    {
        let root = PathBuf::from(steam);
        if let Ok(vdf) = fs::read_to_string(root.join("steamapps/libraryfolders.vdf")) {
            roots.extend(
                vdf.lines()
                    .filter_map(|s| field(s, "path"))
                    .map(|p| PathBuf::from(p.replace(r"\\", r"\"))),
            )
        }
        roots.push(root)
    }
    for drive in 'C'..='Z' {
        roots.push(PathBuf::from(format!(r"{drive}:\SteamLibrary")))
    }
    let mut fallback = None;
    for root in roots {
        let apps = root.join("steamapps");
        let Ok(m) = fs::read_to_string(apps.join("appmanifest_252490.acf")) else {
            continue;
        };
        if m.lines().find_map(|s| field(s, "appid")) != Some("252490") {
            continue;
        }
        let path = apps.join("common").join("Rust");
        if path.join("RustClient.exe").is_file() {
            let game = (
                path.join("cfg"),
                m.lines()
                    .find_map(|s| field(s, "buildid"))
                    .unwrap_or("?")
                    .to_owned(),
            );
            if game.0.is_dir() {
                return Some(game);
            }
            if !game.0.exists() && fallback.is_none() {
                fallback = Some(game)
            }
        }
    }
    fallback
}
pub fn blocked() -> Option<String> {
    unsafe {
        let h = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if h == INVALID_HANDLE_VALUE {
            return Some("Нет списка процессов".into());
        }
        let mut item = PROCESSENTRY32W {
            dwSize: size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        let mut ok = Process32FirstW(h, &mut item);
        let mut result = Some("Не удалось проверить процессы".into());
        while ok != 0 {
            let end = item
                .szExeFile
                .iter()
                .position(|v| *v == 0)
                .unwrap_or(item.szExeFile.len());
            let name = String::from_utf16_lossy(&item.szExeFile[..end]);
            let lower = name.to_lowercase();
            if matches!(
                lower.as_str(),
                "rust.exe" | "rustclient.exe" | "rustclient_staging.exe"
            ) || lower.starts_with("easyanticheat")
            {
                result = Some(name);
                break;
            }
            ok = Process32NextW(h, &mut item);
            if ok == 0 && GetLastError() == ERROR_NO_MORE_FILES {
                result = None
            }
        }
        CloseHandle(h);
        result
    }
}
#[derive(Serialize)]
pub struct Stats {
    cpu: String,
    usage: Option<u64>,
    gpu: Vec<String>,
    ram: u64,
    available: u64,
    free: u64,
    total: u64,
    threads: usize,
    blocked: Option<String>,
}
pub fn stats(dir: &Path) -> Stats {
    let reg = RegKey::predef(HKEY_LOCAL_MACHINE);
    let cpu = reg
        .open_subkey(r"HARDWARE\DESCRIPTION\System\CentralProcessor\0")
        .and_then(|k| k.get_value("ProcessorNameString"))
        .unwrap_or_default();
    let mut gpu = vec![];
    if let Ok(class) = reg.open_subkey(
        r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}",
    ) {
        for id in class.enum_keys().flatten() {
            if let Ok(name) = class
                .open_subkey(id)
                .and_then(|k| k.get_value::<String, _>("DriverDesc"))
                && !gpu.contains(&name)
            {
                gpu.push(name)
            }
        }
    }
    let mut mem = MEMORYSTATUSEX {
        dwLength: size_of::<MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };
    let path: Vec<_> = dir.as_os_str().encode_wide().chain([0]).collect();
    let (mut free, mut total) = (0, 0);
    unsafe {
        GlobalMemoryStatusEx(&mut mem);
        GetDiskFreeSpaceExW(path.as_ptr(), &mut free, &mut total, null_mut());
    }
    Stats {
        cpu,
        usage: cpu_usage(),
        gpu,
        ram: mem.ullTotalPhys,
        available: mem.ullAvailPhys,
        free,
        total,
        threads: std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(0),
        blocked: blocked(),
    }
}
fn cpu_usage() -> Option<u64> {
    use std::sync::Mutex;
    static LAST: Mutex<Option<(u64, u64)>> = Mutex::new(None);
    let mut last = LAST.lock().ok()?;
    let (mut idle, mut kernel, mut user) = (
        FILETIME::default(),
        FILETIME::default(),
        FILETIME::default(),
    );
    if unsafe {
        windows_sys::Win32::System::Threading::GetSystemTimes(&mut idle, &mut kernel, &mut user)
    } == 0
    {
        return None;
    }
    let time = |v: FILETIME| ((v.dwHighDateTime as u64) << 32) | v.dwLowDateTime as u64;
    let (total, idle) = (time(kernel) + time(user), time(idle));
    let (prev, rest) = last.replace((total, idle))?;
    let elapsed = total.checked_sub(prev)?;
    (elapsed > 0).then(|| 100 - elapsed.min(idle.saturating_sub(rest)) * 100 / elapsed)
}
