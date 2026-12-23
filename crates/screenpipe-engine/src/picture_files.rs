//! Keeps the picture files on disk in step with the records.
//!
//! A picture starts as a JPEG of its own and is later packed into a video with
//! its neighbours. Deleting a time range has to reach it in either form.

use anyhow::{ensure, Context, Result};
use chrono::{DateTime, NaiveDate, Utc};
use screenpipe_db::DatabaseManager;
use screenpipe_screen::snapshot_writer::UnrecordedFile;
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::time::Duration;
use tokio::sync::{Mutex, RwLock};
use tracing::warn;

use crate::hot_frame_cache::HotFrameCache;
use crate::video_utils::extracted_frames_dir;

/// Held while pictures are packed into a video and while they are deleted.
/// Otherwise a deleted picture could end up in a video written meanwhile.
pub(crate) static LOCK: Mutex<()> = Mutex::const_new(());

/// Read-locked by every capture from its time until it is recorded. A deletion
/// takes it to wait for them: they belong to the last minutes it deletes.
pub(crate) static CAPTURES: RwLock<()> = RwLock::const_new(());

/// A video holds at most a hundred pictures, which takes seconds.
const EXTRACTION_TIMEOUT: Duration = Duration::from_secs(60);

/// Give every picture outside `[start, end]` that shares a video with pictures
/// of that range a file of its own, so that the video can be deleted.
pub(crate) async fn split_videos_at(
    db: &DatabaseManager,
    cache: &HotFrameCache,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
) -> Result<()> {
    let mut by_video: BTreeMap<String, Vec<(i64, i64, DateTime<Utc>)>> = BTreeMap::new();
    for (frame_id, video, position, timestamp) in
        db.frames_sharing_a_video_with_range(start, end).await?
    {
        let frames = by_video.entry(video).or_default();
        frames.push((frame_id, position, timestamp));
    }

    let mut files = Vec::new();
    let mut moved = Vec::new();
    for (video, frames) in &by_video {
        let video = Path::new(video);
        if !video.exists() {
            continue;
        }
        let positions = frames.iter().map(|(_, position, _)| *position).collect();
        let pictures = extract_pictures(video, &positions).await?;
        for (frame_id, position, timestamp) in frames {
            let name = format!("{}_f{}.jpg", timestamp.timestamp_millis(), frame_id);
            let path = video.with_file_name(name);
            files.push(UnrecordedFile::new(&path));
            tokio::fs::copy(&pictures[position], &path).await?;
            moved.push((*frame_id, path.to_string_lossy().to_string()));
        }
    }
    db.move_frames_to_snapshots(&moved).await?;
    files.into_iter().for_each(UnrecordedFile::keep);

    let cached: Vec<_> = moved
        .into_iter()
        .map(|(frame_id, path)| (frame_id, path, 0, 0.5))
        .collect();
    cache.update_compacted_frames(&cached).await;
    Ok(())
}

/// Write the pictures at `positions` of a video to files, by position.
async fn extract_pictures(
    video: &Path,
    positions: &BTreeSet<i64>,
) -> Result<BTreeMap<i64, PathBuf>> {
    let ffmpeg = screenpipe_core::find_ffmpeg_path().context("ffmpeg not found")?;
    let dir = extracted_frames_dir();
    tokio::fs::create_dir_all(&dir).await?;
    let prefix = format!("keep_{}", uuid::Uuid::new_v4());

    let wanted: Vec<String> = positions.iter().map(|n| format!("eq(n,{n})")).collect();
    let filter = format!("select='{}',scale=iw:ih,format=yuvj420p", wanted.join("+"));
    let mut command = screenpipe_core::ffmpeg_cmd_async(ffmpeg);
    let output = command
        .args(["-nostdin", "-v", "error", "-i"])
        .arg(video)
        // No picture is repeated or dropped to fit a frame rate.
        .args(["-vf", &filter, "-fps_mode", "passthrough"])
        .args(["-c:v", "mjpeg", "-q:v", "2"])
        .args(["-strict", "unofficial", "-start_number", "0"])
        .arg(dir.join(format!("{prefix}_%d.jpg")))
        .kill_on_drop(true)
        .output();
    // Recording waits for the deletion.
    let output = tokio::time::timeout(EXTRACTION_TIMEOUT, output).await??;
    ensure!(
        output.status.success(),
        "cannot read {}: {}",
        video.display(),
        String::from_utf8_lossy(&output.stderr)
    );

    let file = |index: usize| dir.join(format!("{prefix}_{index}.jpg"));
    ensure!(
        file(positions.len() - 1).exists() && !file(positions.len()).exists(),
        "{} does not hold the pictures it should",
        video.display()
    );
    Ok(positions
        .iter()
        .enumerate()
        .map(|(index, position)| (*position, file(index)))
        .collect())
}

/// Delete the picture files of `[start, end]` that no record refers to. A
/// video without a record is one whose writing was cut short, or one of an
/// earlier version that did not link the last picture of a video. All that is
/// known of its pictures is that they were taken between the day of its folder
/// and the time in its name.
pub(crate) async fn remove_unrecorded(
    db: &DatabaseManager,
    data_dir: &Path,
    start: DateTime<Utc>,
    end: DateTime<Utc>,
) -> Result<()> {
    let recorded = db.recorded_picture_files().await?;
    let (start, end) = (start.timestamp_millis(), end.timestamp_millis());
    let mut folders = vec![data_dir.to_path_buf()];
    while let Some(folder) = folders.pop() {
        if !folder.exists() {
            continue; // nothing recorded yet
        }
        let midnight = folder
            .file_name()
            .and_then(|name| NaiveDate::parse_from_str(&name.to_string_lossy(), "%Y-%m-%d").ok())
            .and_then(|date| date.and_hms_opt(0, 0, 0))
            .map(|time| time.and_utc().timestamp_millis());
        for entry in std::fs::read_dir(&folder)? {
            let entry = entry?;
            if entry.file_type()?.is_dir() {
                folders.push(entry.path());
                continue;
            }
            let name = entry.file_name().to_string_lossy().to_string();
            let taken = picture_time(&name).map(|ms| (ms, ms));
            let packed = video_time(&name).and_then(|ms| Some((midnight?, ms)));
            let within = taken
                .or(packed)
                .is_some_and(|(from, to)| from <= end && start <= to);
            if within && !recorded.contains(&name) {
                if let Err(e) = std::fs::remove_file(entry.path()) {
                    warn!("failed to delete unrecorded file {}: {}", name, e);
                }
            }
        }
    }
    Ok(())
}

/// The time in the name of a picture, `<ms>_m<monitor>.jpg`.
fn picture_time(name: &str) -> Option<i64> {
    let (ms, _) = name.strip_suffix(".jpg")?.split_once('_')?;
    ms.parse().ok()
}

/// The time in the name of a video, `compact_<monitor>_<ms>.mp4`.
fn video_time(name: &str) -> Option<i64> {
    let name = name.strip_prefix("compact_")?.strip_suffix(".mp4")?;
    name.rsplit_once('_')?.1.parse().ok()
}

/// Delete the copies of pictures that were taken out of videos for viewing.
/// Call this with `LOCK` held: the pictures kept from a video pass through here.
pub(crate) fn remove_viewed_copies() {
    let Ok(copies) = std::fs::read_dir(extracted_frames_dir()) else {
        return; // nothing viewed yet
    };
    for copy in copies.flatten() {
        if let Err(e) = std::fs::remove_file(copy.path()) {
            warn!("failed to delete {}: {}", copy.path().display(), e);
        }
    }
}
