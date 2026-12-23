//! Names under which this product's own windows appear.

/// Lowercase substrings shared by capture and the SQLite activity queries.
pub const OWN_APP_NAME_FRAGMENTS: &[&str] = &["deskrefit", "aideskbot", "screenpipe"];

/// True when `app_name` belongs to DeskRefit, an older installation, or the
/// screenpipe app it derives from. Such windows are excluded from capture and
/// search results. Both the current and the previous product name are matched
/// because older installs may still run under the old name.
pub fn is_own_app_name(app_name: &str) -> bool {
    let name = app_name.to_lowercase();
    OWN_APP_NAME_FRAGMENTS
        .iter()
        .any(|part| name.contains(part))
}

#[cfg(test)]
mod tests {
    use super::is_own_app_name;

    #[test]
    fn own_windows_are_recognised_under_every_name() {
        assert!(is_own_app_name("AIDeskBot"));
        assert!(is_own_app_name("aideskbot - dev"));
        // The dev binary keeps the upstream crate name.
        assert!(is_own_app_name("screenpipe-app"));
    }

    #[test]
    fn own_windows_are_recognised_under_the_deskrefit_name() {
        // Exclude DeskRefit, its development build and its helper windows.
        assert!(is_own_app_name("DeskRefit"));
        assert!(is_own_app_name("deskrefit - dev"));
        assert!(is_own_app_name("DeskRefit Helper"));
    }

    #[test]
    fn other_apps_are_not_own_windows() {
        assert!(!is_own_app_name("Google Chrome"));
        assert!(!is_own_app_name("Desk"));
        assert!(!is_own_app_name(""));
    }
}
