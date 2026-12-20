use crate::config::*;
use std::fs;
fn example() -> Files {
    Files {
        client: "\u{feff}graphics.fov \"80\"\r\nunknown.zz \"data 1\"\r\neffects.bloom \"True\""
            .into(),
        keys: "bind a +left\r\nbind [leftshift+k] kill\r\n".into(),
    }
}
fn change() -> Map {
    Map::from([("graphics.fov".into(), "90".into())])
}
#[test]
fn editing() {
    let old = example();
    let edits = Map::from([
        ("a".into(), "".into()),
        ("f1".into(), "consoletoggle;combatlog".into()),
    ]);
    let new = old.edit(&change(), &edits).unwrap();
    assert_eq!(new.client, old.client.replace("80", "90"));
    assert_eq!(
        new.keys,
        "bind [leftshift+k] kill\r\nbind f1 consoletoggle;combatlog\r\n"
    );
    assert_ne!(old.revision(), new.revision());
    assert_eq!(new.view().cfg["graphics.fov"], "90");
    assert_eq!(new, new.edit(&Map::new(), &Map::new()).unwrap())
}
#[test]
fn invalid_inputs() {
    let mut f = example();
    for v in ["100", "NaN", "80.1", "80\nquit", "-1"] {
        assert!(
            f.edit(&Map::from([("graphics.fov".into(), v.into())]), &Map::new())
                .is_err()
        )
    }
    for (k, v) in [("../", "kill"), ("f1", "abc\nquit"), ("[]", "a")] {
        assert!(
            f.edit(&Map::new(), &Map::from([(k.into(), v.into())]))
                .is_err()
        )
    }
    f.client.push_str("\ngraphics.fov \"85\"");
    assert!(f.edit(&change(), &Map::new()).is_err());
    assert!(profile_files(std::path::Path::new("."), "..").is_err())
}
#[test]
fn backup_restore_and_conflict() {
    let base = std::env::temp_dir().join(format!(
        "optimiruster-test-{}-{}",
        std::process::id(),
        now()
    ));
    let f = example();
    let info = f.save(&base, "Первый".into()).unwrap();
    let dir = base.join(&info.id);
    let archive = base.join("archive");
    let g = f.edit(&change(), &Map::new()).unwrap();
    commit(&dir, &archive, &f, &g).unwrap();
    assert_eq!(Files::load(&dir).unwrap(), g);
    assert!(commit(&dir, &archive, &f, &g).is_err());
    assert!(profile_files(&base, &info.id).is_err());
    let p = profile_files(&archive, &profiles(&archive)[0].id).unwrap();
    assert_eq!(f, p);
    std::thread::sleep(std::time::Duration::from_millis(5));
    commit(&dir, &archive, &g, &p).unwrap();
    assert_eq!(Files::load(&dir).unwrap(), f);
    fs::remove_dir_all(&base).unwrap()
}

#[test]
fn rollback_locked_second_file() {
    use std::os::windows::fs::OpenOptionsExt;
    let base = std::env::temp_dir().join(format!(
        "optimiruster-locked-{}-{}",
        std::process::id(),
        now()
    ));
    let original = example();
    let info = original.save(&base, "Before".into()).unwrap();
    let dir = base.join(&info.id);
    let locked = fs::OpenOptions::new()
        .read(true)
        .share_mode(1)
        .open(dir.join("keys.cfg"))
        .unwrap();
    let edited = original
        .edit(&change(), &Map::from([("f7".into(), "+voice".into())]))
        .unwrap();
    assert!(commit(&dir, &base.join("archive"), &original, &edited).is_err());
    drop(locked);
    assert_eq!(Files::load(&dir).unwrap(), original);
    let backups = profiles(&base.join("archive"));
    assert_eq!(backups.len(), 1);
    assert_eq!(backups[0].revision, original.revision());
    fs::remove_dir_all(&base).unwrap()
}
#[test]
fn recover_only_missing() {
    let root =
        std::env::temp_dir().join(format!("optimi-recovery-{}-{}", std::process::id(), now()));
    fs::create_dir(&root).unwrap();
    let old = example();
    assert_eq!(
        fill_missing(&root, &old).unwrap(),
        ["client.cfg", "keys.cfg"]
    );
    assert_eq!(Files::load(&root).unwrap(), old);
    assert!(fill_missing(&root, &old).is_err());
    fs::write(root.join("keys.cfg"), "bind a +right").unwrap();
    fs::remove_file(root.join("client.cfg")).unwrap();
    assert_eq!(fill_missing(&root, &old).unwrap(), ["client.cfg"]);
    assert_eq!(Files::load(&root).unwrap().keys, "bind a +right");
    fs::remove_dir_all(&root).unwrap();
}
#[test]
fn recover_cfg_folder() {
    let root = std::env::temp_dir().join(format!("optimi-folder-{}-{}", std::process::id(), now()));
    fs::create_dir(&root).unwrap();
    let dir = root.join("cfg");
    let old = example();
    assert!(fill_missing(&dir, &old).is_err());
    assert!(!dir.exists());
    fs::write(root.join("RustClient.exe"), b"fixture").unwrap();
    assert!(fill_missing(&root.join("other"), &old).is_err());
    assert_eq!(
        fill_missing(&dir, &old).unwrap(),
        ["client.cfg", "keys.cfg"]
    );
    assert_eq!(Files::load(&dir).unwrap(), old);
    fs::remove_dir_all(&root).unwrap()
}
