//! The recorded screens leave the local API only with the key.

use axum::body::{to_bytes, Body};
use axum::http::{Request, StatusCode};
use axum::Router;
use screenpipe_audio::audio_manager::AudioManagerBuilder;
use screenpipe_db::DatabaseManager;
use screenpipe_engine::SCServer;
use std::net::SocketAddr;
use std::sync::Arc;
use tower::ServiceExt;

const KEY: &str = "test key+1";
const SCREEN_TEXT: &str = "SYNTHETIC-SCREEN-TEXT";

/// A server of an app that shows the screen but captures nothing.
async fn server_with_one_frame(dir: &std::path::Path) -> (Router, i64) {
    let db_url = format!("sqlite:{}?mode=rwc", dir.join("test.sqlite").display());
    let db = Arc::new(
        DatabaseManager::new(&db_url, Default::default())
            .await
            .unwrap(),
    );
    let image = dir.join("frame.jpg");
    image::DynamicImage::new_rgb8(64, 64).save(&image).unwrap();
    let nodes = format!(r#"[{{"role":"AXStaticText","text":"{SCREEN_TEXT}","depth":0}}]"#);
    let frame_id = db
        .insert_snapshot_frame_with_ocr(
            "monitor",
            chrono::Utc::now(),
            image.to_str().unwrap(),
            Some("SampleApp"),
            Some("Sample window"),
            None,
            None,
            true,
            Some("idle"),
            Some(SCREEN_TEXT),
            Some("accessibility"),
            Some(&nodes),
            None,
            None,
            None,
            None,
        )
        .await
        .unwrap();
    let audio = Arc::new(
        AudioManagerBuilder::new()
            .is_disabled(true)
            .output_path(dir.join("audio"))
            .build(db.clone())
            .await
            .unwrap(),
    );
    let mut server = SCServer::new(
        db,
        SocketAddr::from(([127, 0, 0, 1], 23998)),
        dir.to_path_buf(),
        false,
        true,
        audio,
        false,
        "balanced".to_string(),
    );
    server.api_auth = true;
    server.api_auth_key = Some(KEY.to_string());
    (server.create_router().await, frame_id)
}

async fn get(app: &Router, uri: &str, headers: &[(&str, &str)]) -> (StatusCode, String, String) {
    let mut request = Request::builder().uri(uri);
    for (name, value) in headers {
        request = request.header(*name, *value);
    }
    let response = app
        .clone()
        .oneshot(request.body(Body::empty()).unwrap())
        .await
        .unwrap();
    let status = response.status();
    let allowed = response
        .headers()
        .get("access-control-allow-origin")
        .map(|value| value.to_str().unwrap().to_string())
        .unwrap_or_default();
    let body = to_bytes(response.into_body(), 1 << 20).await.unwrap();
    (status, allowed, String::from_utf8_lossy(&body).into_owned())
}

#[tokio::test(flavor = "multi_thread")]
async fn recorded_screens_need_the_key() {
    let dir = tempfile::tempdir().unwrap();
    let (app, id) = server_with_one_frame(dir.path()).await;

    for path in ["", "/text", "/ocr", "/context", "/metadata", "/elements"] {
        let uri = format!("/frames/{id}{path}");
        let (status, _, body) = get(&app, &uri, &[]).await;
        assert_eq!(status, StatusCode::FORBIDDEN, "{uri} without a key");
        assert!(!body.contains(SCREEN_TEXT), "{uri} leaked the screen text");

        let bearer = format!("Bearer {KEY}");
        let (status, _, _) = get(&app, &uri, &[("Authorization", &bearer)]).await;
        assert_eq!(status, StatusCode::OK, "{uri} with the key");
        // <img> cannot set a header.
        let (status, _, _) = get(&app, &format!("{uri}?token=test%20key%2B1"), &[]).await;
        assert_eq!(status, StatusCode::OK, "{uri} with ?token=");
    }
    let (status, _, _) = get(&app, "/frames/next-valid?frame_id=1", &[]).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test(flavor = "multi_thread")]
async fn only_pages_of_this_machine_may_read_an_answer() {
    let dir = tempfile::tempdir().unwrap();
    let (app, _) = server_with_one_frame(dir.path()).await;

    for origin in [
        "tauri://localhost",
        "http://tauri.localhost",
        "http://localhost:1420",
        "http://127.0.0.1:3430",
    ] {
        let (_, allowed, _) = get(&app, "/health", &[("Origin", origin)]).await;
        assert_eq!(allowed, origin);
    }
    for origin in [
        "https://example.com",
        "http://localhost.example.com",
        "http://127.0.0.1.example.com",
        "http://localhost:1420.example.com",
        "tauri://localhost.example.com",
        "null",
    ] {
        let (_, allowed, _) = get(&app, "/health", &[("Origin", origin)]).await;
        assert_eq!(allowed, "", "{origin} must not read an answer");
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn the_server_counts_as_running_while_nothing_is_captured() {
    let dir = tempfile::tempdir().unwrap();
    let (app, _) = server_with_one_frame(dir.path()).await;

    // The app starts, stops and restarts by the status of this answer. Trouble
    // with the capture is told in the body only.
    let (status, _, body) = get(&app, "/health", &[]).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    let body: serde_json::Value = serde_json::from_str(&body).unwrap();
    assert_ne!(body["frame_status"], "ok", "{body}");
}
