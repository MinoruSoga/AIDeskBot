//! AIDeskBot data directory resolution.
//!
//! This is the single source of truth. `screenpipe-core` re-exports it as
//! `default_screenpipe_data_dir`, and `lib/app-data-dir.ts` mirrors it for the
//! desktop frontend.

use std::path::{Component, Path, PathBuf};

/// Directory name under `$HOME` that holds all AIDeskBot data.
pub const DATA_DIR_NAME: &str = ".aideskbot";

/// Data directory of the official screenpipe app. AIDeskBot must never use it.
const OFFICIAL_DATA_DIR_NAME: &str = ".screenpipe";

/// `SCREENPIPE_DATA_DIR` when set and not pointing into the official app's
/// directory, otherwise `~/.aideskbot`.
pub fn default_data_dir() -> PathBuf {
    let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("/tmp"));
    resolve(
        std::env::var_os("SCREENPIPE_DATA_DIR").map(PathBuf::from),
        &home,
    )
}

/// True when `path` is the official screenpipe app's data directory or lies
/// inside it. Used to reject user-chosen data directories.
pub fn is_official_data_dir(path: &Path) -> bool {
    dirs::home_dir().is_some_and(|home| is_same_or_inside(path, &home.join(OFFICIAL_DATA_DIR_NAME)))
}

fn resolve(override_dir: Option<PathBuf>, home: &Path) -> PathBuf {
    let official = home.join(OFFICIAL_DATA_DIR_NAME);
    override_dir
        .filter(|dir| !dir.as_os_str().is_empty())
        .filter(|dir| !is_same_or_inside(dir, &official))
        .unwrap_or_else(|| home.join(DATA_DIR_NAME))
}

/// Compares both the lexical and the symlink-resolved forms, ignoring case
/// because the default macOS and Windows filesystems do.
fn is_same_or_inside(path: &Path, dir: &Path) -> bool {
    let contains = |child: PathBuf, parent: PathBuf| child.starts_with(parent);
    if contains(comparable(path), comparable(dir)) {
        return true;
    }
    match (path.canonicalize(), dir.canonicalize()) {
        (Ok(child), Ok(parent)) => contains(comparable(&child), comparable(&parent)),
        _ => false,
    }
}

/// Absolute, `.`/`..`-free, lowercased copy of `path` for comparisons only.
fn comparable(path: &Path) -> PathBuf {
    let absolute = std::path::absolute(path).unwrap_or_else(|_| path.to_path_buf());
    let mut normalized = PathBuf::new();
    for component in absolute.components() {
        match component {
            Component::CurDir => {}
            Component::ParentDir => {
                normalized.pop();
            }
            other => normalized.push(other.as_os_str().to_string_lossy().to_lowercase()),
        }
    }
    normalized
}

#[cfg(test)]
mod tests {
    use super::*;

    fn home() -> PathBuf {
        PathBuf::from("/home/someone")
    }

    #[test]
    fn defaults_to_aideskbot_dir() {
        assert_eq!(resolve(None, &home()), home().join(".aideskbot"));
        assert_eq!(
            resolve(Some(PathBuf::new()), &home()),
            home().join(".aideskbot")
        );
    }

    #[test]
    fn honours_an_unrelated_override() {
        let custom = PathBuf::from("/data/custom");
        assert_eq!(resolve(Some(custom.clone()), &home()), custom);
    }

    #[test]
    fn refuses_an_override_inside_the_official_dir() {
        for official in [
            "/home/someone/.screenpipe",
            "/home/someone/.screenpipe/",
            "/home/someone/.ScreenPipe",
            "/home/someone/.screenpipe/nested",
            "/home/someone/other/../.screenpipe",
        ] {
            assert_eq!(
                resolve(Some(PathBuf::from(official)), &home()),
                home().join(".aideskbot"),
                "{official}"
            );
        }
    }

    #[test]
    fn allows_a_sibling_with_a_similar_name() {
        let sibling = PathBuf::from("/home/someone/.screenpipe-dev");
        assert_eq!(resolve(Some(sibling.clone()), &home()), sibling);
    }
}
