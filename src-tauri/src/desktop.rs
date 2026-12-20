use crate::config::{Result, err};
use serde::Serialize;
use std::{os::windows::process::CommandExt, process::Command, ptr::null, sync::Mutex};
use windows_sys::Win32::Graphics::Gdi::*;

#[tauri::command]
pub fn open_tool(id: String) -> Result<()> {
    crate::allow_changes()?;
    let url = match id.as_str() {
        "wiki" => "https://wiki.facepunch.com/rust/",
        "fan" => "https://rust.wiki/ru/",
        "maps" => "https://rust.wiki/map-3d",
        "wire" => "https://www.rustrician.io/",
        "wipes" => "https://just-wiped.net/",
        "servers" => "https://www.battlemetrics.com/servers/rust",
        "zapret" => "https://github.com/Flowseal/zapret-discord-youtube",
        "install" => "steam://install/258550",
        "storage" => "ms-settings:storagesense",
        "effects" => "ms-settings:easeofaccess-visualeffects",
        "game" => "ms-settings:gaming-gamemode",
        "gpu" => "ms-settings:display-advancedgraphics",
        "network" => "ms-settings:network-status",
        "startup" => "ms-settings:startupapps",
        _ => return Err("Нет такой ссылки".into()),
    };
    if !cfg!(feature = "fixture") {
        Command::new(r"C:\Windows\explorer.exe")
            .arg(url)
            .spawn()
            .map_err(err)?;
    }
    Ok(())
}

#[tauri::command]
pub fn connections() -> Result<[bool; 3]> {
    let out = Command::new(r"C:\Windows\System32\tasklist.exe")
        .args(["/fo", "csv", "/nh"])
        .creation_flags(0x08000000)
        .output()
        .map_err(err)?;
    if !out.status.success() {
        return Err("Не удалось получить список процессов".into());
    }
    let names = String::from_utf8_lossy(&out.stdout).to_ascii_lowercase();
    Ok(["discord.exe", "winws.exe", "winws2.exe"].map(|exe| {
        names
            .lines()
            .any(|line| line.split('"').nth(1) == Some(exe))
    }))
}

fn guid(s: &str) -> bool {
    s.len() == 36
        && s.bytes().enumerate().all(|(i, b)| {
            if matches!(i, 8 | 13 | 18 | 23) {
                b == b'-'
            } else {
                b.is_ascii_hexdigit()
            }
        })
}
#[derive(Serialize)]
pub struct Plan {
    id: String,
    name: String,
    active: bool,
}
fn power(args: &[&str]) -> Result<String> {
    let output = Command::new(r"C:\Windows\System32\powercfg.exe")
        .args(args)
        .creation_flags(0x08000000)
        .output()
        .map_err(err)?;
    if !output.status.success() {
        return Err("Windows не разрешила операцию с электропитанием".into());
    }
    Ok(String::from_utf8_lossy(&output.stdout).into_owned())
}
static TEST_PLAN: Mutex<usize> = Mutex::new(0);
#[tauri::command]
pub fn plans() -> Result<Vec<Plan>> {
    if cfg!(feature = "fixture") {
        let current = *TEST_PLAN.lock().map_err(err)?;
        return Ok(["Экономия", "Баланс"]
            .into_iter()
            .enumerate()
            .map(|(i, name)| Plan {
                id: i.to_string(),
                name: name.into(),
                active: i == current,
            })
            .collect());
    }
    let list = power(&["/list"])?;
    let plans: Vec<_> = list
        .lines()
        .filter_map(|line| {
            let id = line.split_whitespace().find(|t| guid(t))?.to_lowercase();
            let raw = line.split_once('(')?.1.rsplit_once(')')?.0;
            let name = match id.as_str() {
                "381b4222-f694-41f0-9685-ff5bb260df2e" => "Сбалансированная",
                "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c" => "Высокая производительность",
                "a1841308-3541-4fab-bc81-f71556f20b4a" => "Экономия энергии",
                _ if raw.contains('\u{fffd}') => &id,
                _ => raw,
            };
            Some(Plan {
                name: name.to_string(),
                id,
                active: line.trim_end().ends_with('*'),
            })
        })
        .collect();
    if !plans.iter().any(|p| p.active) {
        return Err("Не удалось определить активную схему".into());
    }
    Ok(plans)
}
#[tauri::command]
pub fn change_plan(id: String, expected: String) -> Result<Vec<Plan>> {
    crate::allow_changes()?;
    let all = plans()?;
    if !all.iter().any(|p| p.id == expected && p.active) {
        return Err("Схема изменилась. Обновите список.".into());
    }
    let idx = all
        .iter()
        .position(|p| p.id == id)
        .ok_or("Схема не найдена")?;
    if cfg!(feature = "fixture") {
        *TEST_PLAN.lock().map_err(err)? = idx;
    } else {
        power(&["/setactive", &id])?;
    }
    let after = plans()?;
    if !after.iter().any(|p| p.id == id && p.active) {
        return Err("Windows не переключила схему".into());
    }
    Ok(after)
}

type Mode = [u32; 3];
#[derive(Clone, Copy)]
struct Preview {
    before: Mode,
    target: Mode,
    started: std::time::Instant,
    confirmed: bool,
}
static DISPLAY: Mutex<Option<Preview>> = Mutex::new(None);
fn read_mode(index: u32) -> Option<Mode> {
    let mut d = DEVMODEW {
        dmSize: size_of::<DEVMODEW>() as u16,
        ..Default::default()
    };
    (unsafe { EnumDisplaySettingsW(null(), index, &mut d) } != 0).then_some([
        d.dmPelsWidth,
        d.dmPelsHeight,
        if d.dmBitsPerPel == 32 {
            d.dmDisplayFrequency
        } else {
            0
        },
    ])
}
fn current() -> Result<Mode> {
    if cfg!(feature = "fixture") {
        return Ok([1920, 1080, 60]);
    }
    read_mode(ENUM_CURRENT_SETTINGS)
        .filter(|m| m[2] > 0)
        .ok_or_else(|| "Не удалось определить режим основного монитора".into())
}
fn supported(active: Mode) -> Vec<Mode> {
    if cfg!(feature = "fixture") {
        return vec![[1280, 960, 60]];
    }
    let mut list = Vec::new();
    for i in 0..4096 {
        let Some(m) = read_mode(i) else { break };
        if m[0] >= 1024 && m[1] >= 720 && m[2] == active[2] && m != active && !list.contains(&m) {
            list.push(m)
        }
    }
    list.sort_unstable();
    list
}
#[derive(Serialize)]
pub struct Screen {
    current: Mode,
    modes: Vec<Mode>,
    original: Option<Mode>,
    remaining: Option<u64>,
}
#[tauri::command]
pub fn display_modes() -> Result<Screen> {
    let state = DISPLAY.lock().map_err(err)?;
    let now = current()?;
    let original = state.map(|p| p.before);
    Ok(Screen {
        current: state.map_or(now, |p| p.target),
        modes: supported(original.unwrap_or(now)),
        original,
        remaining: state
            .filter(|p| !p.confirmed)
            .map(|p| 15u64.saturating_sub(p.started.elapsed().as_secs())),
    })
}
fn set_mode([w, h, hz]: Mode) -> Result<()> {
    if cfg!(feature = "fixture") {
        return Ok(());
    }
    let mode = DEVMODEW {
        dmSize: size_of::<DEVMODEW>() as u16,
        dmFields: DM_PELSWIDTH | DM_PELSHEIGHT | DM_DISPLAYFREQUENCY,
        dmPelsWidth: w,
        dmPelsHeight: h,
        dmDisplayFrequency: hz,
        ..Default::default()
    };
    for flags in [CDS_TEST, CDS_FULLSCREEN] {
        let result = unsafe { ChangeDisplaySettingsW(&mode, flags) };
        if result != DISP_CHANGE_SUCCESSFUL {
            return Err(format!("Windows отклонила режим ({result})"));
        }
    }
    Ok(())
}
#[tauri::command]
pub fn try_display(target: Mode) -> Result<()> {
    crate::allow_changes()?;
    let mut state = DISPLAY.lock().map_err(err)?;
    if state.is_some() {
        return Err("Сначала верните исходный режим".into());
    }
    let before = current()?;
    if !supported(before).contains(&target) {
        return Err("Выберите режим из списка монитора".into());
    }
    let started = std::time::Instant::now();
    std::thread::Builder::new()
        .spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(15));
            if let Ok(mut state) = DISPLAY.lock()
                && state.is_some_and(|p| p.started == started && !p.confirmed)
            {
                let _ = restore(&mut state);
            }
        })
        .map_err(err)?;
    set_mode(target)?;
    *state = Some(Preview {
        before,
        target,
        started,
        confirmed: false,
    });
    Ok(())
}
#[tauri::command]
pub fn confirm_display() -> Result<()> {
    let mut state = DISPLAY.lock().map_err(err)?;
    let p = state.as_mut().ok_or("Пробный режим завершён")?;
    if p.started.elapsed().as_secs() >= 15 {
        return Err("Время подтверждения истекло".into());
    }
    p.confirmed = true;
    Ok(())
}
fn restore(state: &mut Option<Preview>) -> Result<()> {
    if let Some(p) = state {
        if cfg!(feature = "fixture") || current()? == p.target {
            set_mode(p.before)?
        }
        *state = None;
    }
    Ok(())
}
#[tauri::command]
pub fn restore_display() -> Result<()> {
    let mut state = DISPLAY.lock().map_err(err)?;
    restore(&mut state)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn allowlist() {
        assert!(guid("381b4222-f694-41f0-9685-ff5bb260df2e"));
        assert!(!guid("381b4222-f694-41f0-9685-ff5bb260df2&"));
        assert!(open_tool("file:///C:/test".into()).is_err());
    }
}
