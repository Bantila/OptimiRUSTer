use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeMap,
    fs,
    io::{self, Write},
    path::Path,
    time::{SystemTime, UNIX_EPOCH},
};
pub type Map = BTreeMap<String, String>;
pub type Result<T> = std::result::Result<T, String>;
pub fn err(e: impl ToString) -> String {
    e.to_string()
}
pub fn now() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
}
#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
pub struct Files {
    pub client: String,
    pub keys: String,
}
#[derive(Serialize, Deserialize)]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub revision: String,
}
#[derive(Serialize)]
pub struct View {
    pub cfg: Map,
    pub binds: Map,
    pub revision: String,
}
pub fn read(p: &Path) -> Result<String> {
    let meta = p
        .symlink_metadata()
        .map_err(|e| format!("{} • {e}", p.display()))?;
    if !meta.is_file() || meta.len() > 4_194_304 {
        return Err("Ожидался обычный CFG до 4 МБ".into());
    }
    fs::read_to_string(p).map_err(err)
}
fn line_item(line: &str, bind: bool) -> Option<(&str, &str)> {
    let s = line.trim_start_matches('\u{feff}').trim();
    let s = if bind {
        s.strip_prefix("bind ")?.trim_start()
    } else {
        s
    };
    let (k, v) = s.split_once(char::is_whitespace)?;
    let v = v.trim();
    Some((
        k,
        if bind {
            v
        } else {
            v.strip_prefix('"')?.strip_suffix('"')?
        },
    ))
}
fn parse(s: &str, bind: bool) -> Map {
    s.lines()
        .filter_map(|l| line_item(l, bind))
        .map(|(k, v)| (k.to_lowercase(), v.into()))
        .collect()
}
fn valid_key(k: &str) -> bool {
    let single =
        |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_');
    k.len() <= 96
        && (single(k)
            || k.strip_prefix('[')
                .and_then(|s| s.strip_suffix(']'))
                .is_some_and(|s| s.contains('+') && s.split('+').all(single)))
}
fn validate(cfg: &Map, binds: &Map) -> Result<()> {
    let catalog: BTreeMap<String, BTreeMap<String, Vec<Value>>> =
        serde_json::from_str(include_str!("../../src/settings.json")).map_err(err)?;
    for (k, v) in cfg {
        let spec = catalog
            .values()
            .find_map(|m| m.get(k))
            .ok_or_else(|| format!("Неизвестный параметр {k}"))?;
        let ok = match spec.len() {
            1 => matches!(v.as_str(), "True" | "False"),
            2 => {
                v.len() == 7 && v.starts_with('#') && v[1..].bytes().all(|b| b.is_ascii_hexdigit())
            }
            4 => v.parse::<f64>().is_ok_and(|n| {
                n.is_finite()
                    && n >= spec[1].as_f64().unwrap()
                    && n <= spec[2].as_f64().unwrap()
                    && (spec[3] != 1 || n.fract() == 0.0)
            }),
            _ => false,
        };
        if !ok {
            return Err(format!("Значение вне диапазона • {k}"));
        }
    }
    for (k, v) in binds {
        if !valid_key(k) || v.len() > 8192 || v.chars().any(char::is_control) || v.trim() != v {
            return Err(format!("Проверьте назначение {k}"));
        }
    }
    Ok(())
}
fn rewrite(text: &str, edits: &Map, bind: bool) -> Result<String> {
    let mut pending = edits.clone();
    let mut out = String::new();
    let nl = if text.contains("\r\n") { "\r\n" } else { "\n" };
    for line in text.split_inclusive('\n') {
        let Some((key, _)) = line_item(line, bind) else {
            out.push_str(line);
            continue;
        };
        let k = key.to_lowercase();
        if !edits.contains_key(&k) {
            out.push_str(line);
            continue;
        }
        let value = pending
            .remove(&k)
            .ok_or_else(|| format!("Дублируется {key}. Проверьте конфиг"))?;
        if line.starts_with('\u{feff}') {
            out.push('\u{feff}')
        }
        if bind && value.is_empty() {
            continue;
        }
        if bind {
            out.push_str(&format!("bind {key} {value}"))
        } else {
            out.push_str(&format!("{key} \"{value}\""))
        }
        if line.ends_with("\r\n") {
            out.push_str("\r\n")
        } else if line.ends_with('\n') {
            out.push('\n')
        }
    }
    for (k, v) in pending {
        if !bind {
            return Err(format!("Параметр отсутствует • {k}"));
        }
        if v.is_empty() {
            continue;
        }
        if !out.is_empty() && !out.ends_with('\n') {
            out.push_str(nl)
        }
        out.push_str(&format!("bind {k} {v}{nl}"))
    }
    Ok(out)
}
impl Files {
    pub fn load(dir: &Path) -> Result<Self> {
        Ok(Self {
            client: read(&dir.join("client.cfg"))?,
            keys: read(&dir.join("keys.cfg"))?,
        })
    }
    pub fn revision(&self) -> String {
        let mut h = Sha256::new();
        h.update(self.client.len().to_le_bytes());
        h.update(self.client.as_bytes());
        h.update(self.keys.as_bytes());
        h.finalize().iter().map(|b| format!("{b:02x}")).collect()
    }
    pub fn view(&self) -> View {
        View {
            cfg: parse(&self.client, false),
            binds: parse(&self.keys, true),
            revision: self.revision(),
        }
    }
    pub fn edit(&self, cfg: &Map, binds: &Map) -> Result<Self> {
        validate(cfg, binds)?;
        let result = Self {
            client: rewrite(&self.client, cfg, false)?,
            keys: rewrite(&self.keys, binds, true)?,
        };
        if result.keys.len() > 4_194_304 || result.client.len() > 4_194_304 {
            return Err("Файл слишком большой".into());
        }
        Ok(result)
    }
    pub fn save(&self, base: &Path, name: String) -> Result<Profile> {
        if name.trim().is_empty() || name.chars().count() > 64 {
            return Err("Введите название до 64 символов".into());
        }
        fs::create_dir_all(base).map_err(err)?;
        let info = Profile {
            id: now().to_string(),
            name,
            revision: self.revision(),
        };
        let dest = base.join(&info.id);
        fs::create_dir(&dest).map_err(err)?;
        for (file, data) in [
            ("client.cfg", &self.client),
            ("keys.cfg", &self.keys),
            ("profile.json", &serde_json::to_string(&info).map_err(err)?),
        ] {
            write_new(&dest.join(file), data).map_err(err)?
        }
        Ok(info)
    }
}
pub fn profiles(base: &Path) -> Vec<Profile> {
    let mut list = vec![];
    if let Ok(dirs) = base.read_dir() {
        for dir in dirs.flatten() {
            if let Ok(p) = profile_info(base, &dir.file_name().to_string_lossy()) {
                list.push(p)
            }
        }
    }
    list.sort_by(|a, b| b.id.cmp(&a.id));
    list
}
fn profile_info(base: &Path, id: &str) -> Result<Profile> {
    if id.is_empty() || id.len() > 24 || !id.bytes().all(|b| b.is_ascii_digit()) {
        return Err("Некорректный номер копии".into());
    }
    let p: Profile =
        serde_json::from_str(&read(&base.join(id).join("profile.json"))?).map_err(err)?;
    if p.id != id {
        return Err("Неверная копия".into());
    }
    Ok(p)
}
pub fn profile_files(base: &Path, id: &str) -> Result<Files> {
    let info = profile_info(base, id)?;
    let files = Files::load(&base.join(id))?;
    if info.revision != files.revision() {
        return Err("Файлы копии изменены".into());
    }
    Ok(files)
}
fn write_new(path: &Path, data: &str) -> io::Result<()> {
    let mut file = fs::OpenOptions::new()
        .create_new(true)
        .write(true)
        .open(path)?;
    file.write_all(data.as_bytes())?;
    file.sync_all()
}
fn replace(p: &Path, expected: &str, value: &str) -> Result<()> {
    let tmp = p.with_extension(format!("{}.{}.tmp", std::process::id(), now()));
    write_new(&tmp, value).map_err(err)?;
    let checked = read(p).and_then(|s| {
        if s == expected {
            fs::rename(&tmp, p).map_err(err)
        } else {
            Err("Конфиг изменился на диске".into())
        }
    });
    if checked.is_err() {
        let _ = fs::remove_file(tmp);
    }
    checked
}
pub fn commit(dir: &Path, base: &Path, before: &Files, after: &Files) -> Result<()> {
    if before == after {
        return Err("Конфиги уже совпадают".into());
    }
    if &Files::load(dir)? != before {
        return Err("Конфиг изменился. Обновите данные".into());
    }
    let backup = before.save(base, "Перед изменением".into())?;
    let client = dir.join("client.cfg");
    let first = before.client != after.client;
    if first {
        replace(&client, &before.client, &after.client)?
    }
    if before.keys != after.keys
        && let Err(e) = replace(&dir.join("keys.cfg"), &before.keys, &after.keys)
    {
        if first && replace(&client, &after.client, &before.client).is_err() {
            return Err(format!(
                "Частичная запись! Восстановите копию {} • {e}",
                backup.id
            ));
        }
        return Err(e);
    }
    if &Files::load(dir)? != after {
        return Err(format!("Проверка записи не пройдена. Копия {}", backup.id));
    }
    Ok(())
}

pub fn can_recover(dir: &Path) -> bool {
    if dir.as_os_str().is_empty() {
        return false;
    }
    if dir.is_dir() {
        return true;
    }
    dir.file_name() == Some(std::ffi::OsStr::new("cfg"))
        && dir
            .parent()
            .is_some_and(|game| game.join("RustClient.exe").is_file())
        && matches!(dir.try_exists(), Ok(false))
}
pub fn fill_missing(dir: &Path, files: &Files) -> Result<Vec<String>> {
    if !can_recover(dir) {
        return Err("Не найдена установка Rust".into());
    }
    if !dir.is_dir() {
        fs::create_dir(dir).map_err(err)?
    }
    let mut created = Vec::new();
    for (name, value) in [("client.cfg", &files.client), ("keys.cfg", &files.keys)] {
        let path = dir.join(name);
        if path.try_exists().map_err(err)? {
            continue;
        }
        let tmp = path.with_extension(format!("{}.{}.tmp", std::process::id(), now()));
        write_new(&tmp, value).map_err(err)?;
        // An exclusive hard link publishes a complete file and cannot replace a raced-in CFG.
        let result = fs::hard_link(&tmp, &path);
        let _ = fs::remove_file(tmp);
        result.map_err(|e| {
            format!("Не удалось создать {name} • {e}. Проверьте уже созданные файлы.")
        })?;
        if &read(&path)? != value {
            return Err(format!("Проверка {name} не пройдена"));
        }
        created.push(name.to_string())
    }
    if created.is_empty() {
        return Err("Оба файла уже существуют. Обновите данные.".into());
    }
    Ok(created)
}

#[derive(Serialize)]
pub struct Favorites {
    current: Option<String>,
    backups: Vec<String>,
}
fn digest(text: &str) -> String {
    Sha256::digest(text.as_bytes())
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}
fn snapshot(base: &Path, content: &str) -> Result<()> {
    fs::create_dir_all(base).map_err(err)?;
    let dest = base.join(format!("{}-{}.cfg", now(), digest(content)));
    write_new(&dest, content).map_err(err)?;
    if read(&dest)? != content {
        return Err("Проверка копии избранного не пройдена".into());
    }
    Ok(())
}
fn favorite_id(id: &str) -> bool {
    id.split_once('-').is_some_and(|(stamp, hash)| {
        stamp.len() == 13
            && stamp.bytes().all(|b| b.is_ascii_digit())
            && hash.len() == 64
            && hash.bytes().all(|b| b.is_ascii_hexdigit())
    })
}
pub fn favorite_info(dir: &Path, base: &Path) -> Result<Favorites> {
    let file = dir.join("favorites.cfg");
    let current = if file.try_exists().map_err(err)? {
        Some(digest(&read(&file)?))
    } else {
        None
    };
    let mut backups = Vec::new();
    if base.try_exists().map_err(err)? {
        for entry in fs::read_dir(base).map_err(err)?.flatten() {
            if let Some(id) = entry.file_name().to_string_lossy().strip_suffix(".cfg")
                && favorite_id(id)
            {
                backups.push(id.to_string())
            }
        }
    }
    backups.sort_by(|a, b| b.cmp(a));
    Ok(Favorites { current, backups })
}
pub fn save_favorites(
    dir: &Path,
    base: &Path,
    expected: Option<String>,
    restore: Option<String>,
) -> Result<Favorites> {
    let file = dir.join("favorites.cfg");
    let before = if file.try_exists().map_err(err)? {
        Some(read(&file)?)
    } else {
        None
    };
    if before.as_deref().map(digest) != expected {
        return Err("Избранное изменилось. Обновите список.".into());
    }
    if let Some(id) = restore {
        if !favorite_id(&id) {
            return Err("Неверная копия".into());
        }
        let content = read(&base.join(format!("{id}.cfg")))?;
        if id.split_once('-').unwrap().1 != digest(&content) {
            return Err("Копия избранного изменена".into());
        }
        if let Some(value) = before {
            if value == content {
                return Err("Список уже совпадает".into());
            }
            snapshot(base, &value)?;
            replace(&file, &value, &content)?;
        } else {
            write_new(&file, &content).map_err(err)?
        }
        if read(&file)? != content {
            return Err("Не удалось проверить избранное".into());
        }
    } else {
        snapshot(base, before.as_deref().ok_or("Нет favorites.cfg")?)?
    }
    favorite_info(dir, base)
}
#[test]
fn favorites_guard() {
    let dir = std::env::temp_dir().join(format!("optimi-fav-{}-{}", std::process::id(), now()));
    let base = dir.join("history");
    fs::create_dir(&dir).unwrap();
    let file = dir.join("favorites.cfg");
    fs::write(&file, "A").unwrap();
    let result = save_favorites(&dir, &base, Some(digest("A")), None).unwrap();
    let id = Some(result.backups[0].clone());
    fs::write(&file, "B").unwrap();
    assert!(save_favorites(&dir, &base, result.current, id.clone()).is_err());
    assert_eq!(read(&file).unwrap(), "B");
    assert!(save_favorites(&dir, &base, Some(digest("B")), Some("../escape".into())).is_err());
    let restored = save_favorites(&dir, &base, Some(digest("B")), id.clone()).unwrap();
    assert_eq!(restored.backups.len(), 2);
    assert_eq!(read(&file).unwrap(), "A");
    fs::write(
        base.join(format!("{}.cfg", id.as_ref().unwrap())),
        "tampered",
    )
    .unwrap();
    assert!(save_favorites(&dir, &base, Some(digest("A")), id).is_err());
    fs::remove_dir_all(dir).unwrap();
}
