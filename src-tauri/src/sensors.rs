use crate::config::{Result, err};
use serde::Serialize;
use std::{
    os::windows::process::CommandExt,
    process::{Command, Stdio},
    sync::Mutex,
    time::{Duration, Instant},
};

#[derive(Serialize, Debug)]
pub struct Reading {
    index: u32,
    name: String,
    usage: Option<u32>,
    temperature: Option<u32>,
    used: Option<u32>,
    total: Option<u32>,
}
fn parse(csv: &str) -> Vec<Reading> {
    csv.lines()
        .filter_map(|row| {
            let p: Vec<_> = row.split(',').map(str::trim).collect();
            if p.len() != 6 || p[1].is_empty() {
                return None;
            }
            Some(Reading {
                index: p[0].parse().ok()?,
                name: p[1].into(),
                usage: p[2].parse().ok().filter(|n| *n <= 100),
                temperature: p[3].parse().ok(),
                used: p[4].parse().ok(),
                total: p[5].parse().ok(),
            })
        })
        .collect()
}

fn sample() -> Result<Vec<Reading>> {
    if cfg!(feature = "fixture") {
        return Ok(parse("0, Test GPU, 75, 58, 2400, 4096"));
    }
    static QUERY: Mutex<()> = Mutex::new(());
    let _guard = QUERY.try_lock().map_err(|_| "Опрос датчиков уже идёт")?;
    let exe = std::path::Path::new(r"C:\Windows\System32\nvidia-smi.exe");
    if !exe.is_file() {
        return Ok(vec![]);
    }
    let mut child = Command::new(exe)
        .current_dir(exe.parent().unwrap())
        .creation_flags(0x08000000)
        .args([
            "--query-gpu=index,name,utilization.gpu,temperature.gpu,memory.used,memory.total",
            "--format=csv,noheader,nounits",
        ])
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(err)?;
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) if status.success() => break,
            Ok(Some(_)) => return Err("Нет данных NVIDIA".into()),
            Ok(None) if start.elapsed() < Duration::from_secs(3) => {
                std::thread::sleep(Duration::from_millis(40))
            }
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("Датчики NVIDIA не ответили".into());
            }
        }
    }
    let out = child.wait_with_output().map_err(err)?;
    Ok(parse(&String::from_utf8_lossy(&out.stdout)))
}
#[tauri::command]
pub async fn sensors() -> Result<Vec<Reading>> {
    tauri::async_runtime::spawn_blocking(sample)
        .await
        .map_err(err)?
}
#[test]
fn gpu_rows() {
    let rows = parse(
        "0, NVIDIA GPU A, 0, 42, 0, 8192\r\n1, NVIDIA GPU B, 105, [N/A], 1024, 4096\ninvalid",
    );
    assert_eq!(rows.len(), 2);
    assert_eq!(rows[0].usage, Some(0));
    assert_eq!(rows[1].usage, None);
    assert_eq!(rows[1].temperature, None);
    assert_eq!(rows[1].used, Some(1024));
}
