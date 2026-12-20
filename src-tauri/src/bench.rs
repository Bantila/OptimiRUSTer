use crate::config::{Result, err};
use sha2::{Digest, Sha256};
#[cfg(any(not(feature = "fixture"), test))]
use std::collections::HashMap;
use std::{fs, sync::Mutex};
#[cfg(not(feature = "fixture"))]
use std::{os::windows::process::CommandExt, process::Command};
static CAPTURE: Mutex<()> = Mutex::new(());
#[cfg(any(not(feature = "fixture"), test))]
fn extract(csv: &str) -> Result<Vec<f64>> {
    let mut rows = csv.lines();
    let header = rows
        .find(|s| s.to_ascii_lowercase().contains("msbetweenpresents"))
        .ok_or(
            "Нет кадров RustClient.exe. Откройте игру и убедитесь, что Windows разрешает сбор ETW.",
        )?;
    let col = |key: &str| {
        header
            .split(',')
            .position(|s| s.trim().eq_ignore_ascii_case(key))
            .ok_or("Неизвестный формат PresentMon")
    };
    let (pid, chain, ms) = (
        col("ProcessID")?,
        col("SwapChainAddress")?,
        col("MsBetweenPresents")?,
    );
    let mut groups = HashMap::<(&str, &str), Vec<f64>>::new();
    for row in rows {
        let values: Vec<_> = row.split(',').map(str::trim).collect();
        if let (Some(p), Some(c), Some(t)) = (values.get(pid), values.get(chain), values.get(ms))
            && let Ok(v) = t.parse::<f64>()
            && v.is_finite()
            && v > 0.
        {
            groups.entry((p, c)).or_default().push(v);
        }
    }
    groups
        .into_values()
        .max_by_key(Vec::len)
        .filter(|v| v.len() >= 20)
        .ok_or("Слишком мало кадров для отчёта".into())
}
#[tauri::command]
pub async fn capture(seconds: u32) -> Result<Vec<f64>> {
    if !matches!(seconds, 30 | 60 | 180 | 900) {
        return Err("Проверьте длительность".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let _g = CAPTURE.try_lock().map_err(|_| "Замер уже идёт")?;
        let exe = std::env::current_exe()
            .map_err(err)?
            .with_file_name("PresentMon.exe");
        let bytes = fs::read(&exe)
            .map_err(|_| "Положите PresentMon.exe 2.6.1 x64 рядом с OptimiRUSTer.exe")?;
        let hash: String = Sha256::digest(bytes)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();
        if hash != "809c339627136cb618b1c702a330045614d90bed42a9a4c74f0d817d8142845a" {
            return Err("Не совпадает SHA-256 PresentMon".into());
        }
        #[cfg(feature = "fixture")]
        {
            if seconds == 60 {
                return Ok(vec![10.; 6000]);
            }
            Ok([vec![10.; 95], vec![20.; 4], vec![100.]].concat())
        }
        #[cfg(not(feature = "fixture"))]
        let result = Command::new(exe)
            .creation_flags(0x08000000)
            .args([
                "--process_name",
                "RustClient.exe",
                "--output_stdout",
                "--v1_metrics",
                "--session_name",
                &format!("OptimiRUSTer{}", std::process::id()),
                "--timed",
                &seconds.to_string(),
                "--terminate_after_timed",
                "--no_console_stats",
            ])
            .output()
            .map_err(err)?;
        #[cfg(not(feature = "fixture"))]
        if !result.status.success() {
            return Err(format!(
                "PresentMon • {}",
                String::from_utf8_lossy(&result.stderr)
            ));
        }
        #[cfg(not(feature = "fixture"))]
        extract(&String::from_utf8_lossy(&result.stdout))
    })
    .await
    .map_err(err)?
}
#[test]
fn separate_chains() {
    let csv = format!(
        "Application,ProcessID,SwapChainAddress,msBetweenPresents\n{}RustClient.exe,1,1,0\nRustClient.exe,1,2,70\n",
        "RustClient.exe,1,1,12.5\n".repeat(30)
    );
    assert_eq!(extract(&csv).unwrap(), vec![12.5; 30]);
    assert!(extract("").is_err())
}
