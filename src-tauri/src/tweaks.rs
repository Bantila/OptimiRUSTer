use crate::{
    Store, allow_changes,
    config::{Result, err, now, read},
};
use serde::{Deserialize, Serialize};
use std::{
    collections::BTreeMap,
    fs,
    io::{ErrorKind, Write},
    path::Path,
    sync::Mutex,
};
use winreg::{RegKey, enums::*};

const ADV: &str = r"Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced";
const THEME: &str = r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize";
const TIPS: &str = r"Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager";
const GAME: &str = r"Software\Microsoft\GameBar";
const MOUSE: &str = r"Control Panel\Mouse";
const TIME: &str = r"Control Panel\International";
type Rule = (&'static str, &'static str, &'static str, &'static str);
const RULES: &[Rule] = &[
    ("game", GAME, "AllowAutoGameMode", "1"),
    ("game", GAME, "AutoGameModeEnabled", "1"),
    (
        "dvr",
        r"Software\Microsoft\Windows\CurrentVersion\GameDVR",
        "AppCaptureEnabled",
        "0",
    ),
    ("dvr", r"System\GameConfigStore", "GameDVR_Enabled", "0"),
    (
        "window",
        r"Software\Microsoft\DirectX\UserGpuPreferences",
        "DirectXUserGlobalSettings",
        "swap",
    ),
    ("mouse", MOUSE, "MouseSpeed", "s0"),
    ("mouse", MOUSE, "MouseThreshold1", "s0"),
    ("mouse", MOUSE, "MouseThreshold2", "s0"),
    (
        "background",
        r"Software\Microsoft\Windows\CurrentVersion\BackgroundAccessApplications",
        "GlobalUserDisabled",
        "1",
    ),
    ("menu", r"Control Panel\Desktop", "MenuShowDelay", "s0"),
    ("dark", THEME, "AppsUseLightTheme", "0"),
    ("dark", THEME, "SystemUsesLightTheme", "0"),
    ("left", ADV, "TaskbarAl", "0"),
    ("tasks", ADV, "ShowTaskViewButton", "0"),
    ("widgets", ADV, "TaskbarDa", "0"),
    ("seconds", ADV, "ShowSecondsInSystemClock", "1"),
    (
        "end",
        r"Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced\TaskbarDeveloperSettings",
        "TaskbarEndTask",
        "1",
    ),
    ("tips", TIPS, "RotatingLockScreenOverlayEnabled", "0"),
    ("tips", TIPS, "SubscribedContent-338387Enabled", "0"),
    ("clock", TIME, "sShortTime", "sHH:mm"),
    ("clock", TIME, "sTimeFormat", "sHH:mm:ss"),
    (
        "bing",
        r"Software\Microsoft\Windows\CurrentVersion\Search",
        "BingSearchEnabled",
        "0",
    ),
    ("suggest", TIPS, "SystemPaneSuggestionsEnabled", "0"),
];
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(untagged)]
enum Value {
    Number(u32),
    Text(String),
}
type State = Option<Value>;
fn target(rule: Rule, old: &State) -> Value {
    if rule.3 == "swap" {
        let mut value = match old {
            Some(Value::Text(v)) => v
                .split(';')
                .filter(|s| {
                    !s.is_empty()
                        && !s
                            .trim_start()
                            .to_ascii_lowercase()
                            .starts_with("swapeffectupgradeenable=")
                })
                .collect::<Vec<_>>(),
            _ => vec![],
        };
        value.push("SwapEffectUpgradeEnable=1");
        return Value::Text(value.join(";") + ";");
    }
    if let Some(s) = rule.3.strip_prefix('s') {
        Value::Text(s.into())
    } else {
        Value::Number(if rule.3 == "1" { 1 } else { 0 })
    }
}
static MOCK: Mutex<BTreeMap<String, Value>> = Mutex::new(BTreeMap::new());
fn lookup(rule: Rule) -> Result<State> {
    if cfg!(any(test, feature = "fixture")) {
        return Ok(MOCK.lock().map_err(err)?.get(rule.2).cloned());
    }
    let result = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey_with_flags(rule.1, KEY_QUERY_VALUE)
        .and_then(|key| {
            let raw = key.get_raw_value(rule.2)?;
            match (raw.vtype, target(rule, &None)) {
                (REG_DWORD, Value::Number(_)) => key.get_value(rule.2).map(Value::Number),
                (REG_SZ, Value::Text(_)) => key.get_value(rule.2).map(Value::Text),
                _ => Err(std::io::Error::other("Неожиданный тип значения")),
            }
        });
    match result {
        Ok(v) => Ok(Some(v)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("{} • {e}", rule.2)),
    }
}
fn write(rule: Rule, value: &State) -> Result<()> {
    if cfg!(any(test, feature = "fixture")) {
        let mut map = MOCK.lock().map_err(err)?;
        if let Some(v) = value {
            map.insert(rule.2.into(), v.clone());
        } else {
            map.remove(rule.2);
        }
        return Ok(());
    }
    let (key, _) = RegKey::predef(HKEY_CURRENT_USER)
        .create_subkey_with_flags(rule.1, KEY_SET_VALUE)
        .map_err(err)?;
    match value {
        Some(Value::Number(n)) => key.set_value(rule.2, n),
        Some(Value::Text(s)) => key.set_value(rule.2, s),
        None => key.delete_value(rule.2),
    }
    .map_err(err)
}
#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
pub struct Change {
    group: String,
    path: String,
    name: String,
    before: State,
    after: Value,
}
fn inspect(rule: Rule) -> Result<Change> {
    let before = lookup(rule)?;
    Ok(Change {
        group: rule.0.into(),
        path: rule.1.into(),
        name: rule.2.into(),
        after: target(rule, &before),
        before,
    })
}
fn resolve(c: &Change) -> Result<Rule> {
    RULES
        .iter()
        .copied()
        .find(|r| {
            r.0 == c.group
                && r.1 == c.path
                && r.2 == c.name
                && target(*r, &c.before) == c.after
                && match &c.before {
                    Some(v) => std::mem::discriminant(v) == std::mem::discriminant(&c.after),
                    None => true,
                }
        })
        .ok_or("Недопустимый параметр".into())
}
#[derive(Serialize)]
pub struct Catalog {
    items: Vec<Change>,
    history: Vec<String>,
    errors: Vec<String>,
}
#[tauri::command]
pub fn tweak_list(s: tauri::State<Store>) -> Result<Catalog> {
    let _guard = s.lock.lock().map_err(err)?;
    let mut out = Catalog {
        items: vec![],
        history: vec![],
        errors: vec![],
    };
    for &r in RULES {
        match inspect(r) {
            Ok(c) => out.items.push(c),
            Err(e) => out.errors.push(format!("{} • {e}", r.0)),
        }
    }
    let folder = s.base.join("windows");
    if folder.try_exists().map_err(err)? {
        for entry in folder.read_dir().map_err(err)?.flatten() {
            if let Some(id) = entry.file_name().to_string_lossy().strip_suffix(".json")
                && valid_id(id)
            {
                out.history.push(id.into())
            }
        }
    }
    out.history.sort_by(|a, b| b.cmp(a));
    Ok(out)
}
fn valid_id(id: &str) -> bool {
    id.len() == 13 && id.bytes().all(|b| b.is_ascii_digit())
}
fn revert(batch: &[Change]) -> Result<()> {
    let mut pending = vec![];
    for c in batch {
        let r = resolve(c)?;
        let current = lookup(r)?;
        if current == c.before {
            continue;
        }
        if current.as_ref() != Some(&c.after) {
            return Err(format!(
                "{} изменён вне программы. Откат остановлен.",
                c.name
            ));
        }
        pending.push((r, c))
    }
    for (r, c) in pending.into_iter().rev() {
        if lookup(r)?.as_ref() != Some(&c.after) {
            return Err(format!("Конфликт • {}", c.name));
        }
        write(r, &c.before)?;
        if lookup(r)? != c.before {
            return Err(format!("Не удалось вернуть {}", c.name));
        }
    }
    Ok(())
}
fn apply_batch(dir: &Path, chosen: &[Change]) -> Result<String> {
    if chosen.is_empty() || chosen.len() > RULES.len() {
        return Err("Пустой или неверный выбор".into());
    }
    let mut batch = vec![];
    for &r in RULES {
        if !chosen.iter().any(|c| c.group == r.0) {
            continue;
        }
        let c = inspect(r)?;
        if !chosen.contains(&c) {
            return Err(format!("{} изменён. Обновите список", r.2));
        }
        if c.before.as_ref() != Some(&c.after) {
            batch.push(c)
        }
    }
    if batch.is_empty() {
        return Err("Нет изменений".into());
    }
    fs::create_dir_all(dir).map_err(err)?;
    let id = now().to_string();
    let file = dir.join(format!("{id}.json"));
    let mut f = fs::OpenOptions::new()
        .create_new(true)
        .write(true)
        .open(&file)
        .map_err(err)?;
    f.write_all(&serde_json::to_vec_pretty(&batch).map_err(err)?)
        .map_err(err)?;
    f.sync_all().map_err(err)?;
    drop(f);
    for (i, c) in batch.iter().enumerate() {
        let r = resolve(c)?;
        let result = (|| -> Result<()> {
            if lookup(r)? != c.before {
                return Err("Параметр изменился во время записи".into());
            }
            write(r, &Some(c.after.clone()))?;
            if lookup(r)?.as_ref() != Some(&c.after) {
                return Err("Проверка записи не пройдена".into());
            }
            Ok(())
        })();
        if let Err(e) = result {
            let status = match revert(&batch[..=i]) {
                Ok(()) => "Изменения отменены".into(),
                Err(reason) => format!("Проверьте журнал {id} • {reason}"),
            };
            return Err(format!("{} • {e}. {status}", c.name));
        }
    }
    Ok(id)
}
#[tauri::command]
pub fn tweak_apply(s: tauri::State<Store>, chosen: Vec<Change>) -> Result<String> {
    allow_changes()?;
    let _guard = s.lock.lock().map_err(err)?;
    apply_batch(&s.base.join("windows"), &chosen)
}
#[tauri::command]
pub fn tweak_undo(s: tauri::State<Store>, id: String) -> Result<()> {
    allow_changes()?;
    let _guard = s.lock.lock().map_err(err)?;
    if !valid_id(&id) {
        return Err("Неверный номер".into());
    }
    let file = s.base.join("windows").join(format!("{id}.json"));
    let batch: Vec<Change> = serde_json::from_str(&read(&file)?).map_err(err)?;
    revert(&batch)?;
    fs::rename(&file, file.with_extension("restored")).map_err(err)
}
#[test]
fn roundtrip() {
    let dir = std::env::temp_dir().join(format!("optimi-test-{}", now()));
    let mut start = BTreeMap::new();
    start.insert(
        "DirectXUserGlobalSettings".to_string(),
        Value::Text("VRR=1;SwapEffectUpgradeEnable=0;".into()),
    );
    start.insert("TaskbarAl".to_string(), Value::Number(1));
    MOCK.lock().unwrap().clone_from(&start);
    let batch: Vec<_> = RULES.iter().map(|r| inspect(*r).unwrap()).collect();
    assert!(apply_batch(&dir, &batch[0..1]).is_err());
    let id = apply_batch(&dir, &batch).unwrap();
    let saved: Vec<Change> =
        serde_json::from_str(&read(&dir.join(format!("{id}.json"))).unwrap()).unwrap();
    assert_eq!(
        lookup(RULES[4]).unwrap(),
        Some(Value::Text("VRR=1;SwapEffectUpgradeEnable=1;".into()))
    );
    MOCK.lock()
        .unwrap()
        .insert("TaskbarAl".into(), Value::Number(2));
    assert!(revert(&saved).is_err());
    MOCK.lock()
        .unwrap()
        .insert("TaskbarAl".into(), Value::Number(0));
    revert(&saved).unwrap();
    assert_eq!(*MOCK.lock().unwrap(), start);
    assert!(
        resolve(&Change {
            path: "other".into(),
            ..batch[0].clone()
        })
        .is_err()
    );
    fs::remove_dir_all(dir).unwrap()
}
