//! AIDeskBot has no managed-device UI policy, so nothing is ever hidden.
//! These stubs keep the existing window and tray call sites unchanged.

pub fn is_app_ui_hidden() -> bool {
    false
}

pub fn is_tray_item_hidden(_item_id: &str) -> bool {
    false
}
