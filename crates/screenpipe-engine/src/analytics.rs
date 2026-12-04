//! AIDeskBot sends no product analytics.
//!
//! The engine inherited these entry points from its upstream base. They keep
//! their signatures so call sites stay unchanged, and none of them performs
//! any network or disk I/O.

use once_cell::sync::Lazy;
use serde_json::Value;

static DISTINCT_ID: Lazy<String> = Lazy::new(|| uuid::Uuid::new_v4().to_string());

/// Accepted for compatibility; there is nothing to enable.
pub fn init(_telemetry_enabled: bool) {}

/// Random per-process id, used only to salt locally hashed values.
pub fn get_distinct_id() -> &'static str {
    &DISTINCT_ID
}

/// Discards the event.
pub async fn capture_event(_event: &str, _properties: Value) {}

/// Discards the event.
pub fn capture_event_nonblocking(_event: &'static str, _properties: Value) {}

/// Nothing to report.
pub fn check_macos_version() {}

/// Discards the count.
pub fn track_api_usage(_request_count: usize) {}
