//! Names under which this product's own windows appear.

/// True when `app_name` belongs to AIDeskBot, or to the screenpipe app it
/// derives from. Such windows are excluded from capture and search results.
pub fn is_own_app_name(app_name: &str) -> bool {
    let name = app_name.to_lowercase();
    name.contains("aideskbot") || name.contains("screenpipe")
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
    fn other_apps_are_not_own_windows() {
        assert!(!is_own_app_name("Google Chrome"));
        assert!(!is_own_app_name("Desk"));
        assert!(!is_own_app_name(""));
    }
}
