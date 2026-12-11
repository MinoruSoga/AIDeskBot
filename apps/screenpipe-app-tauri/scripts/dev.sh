#!/bin/bash
# Start DeskRefit in local development mode (macOS).
set -euo pipefail
cd "$(dirname "$0")/.."

export PATH="$PWD/scripts/swift-native:$PATH"
export NEXT_TELEMETRY_DISABLED=1
export SCREENPIPE_DATA_DIR="$HOME/.aideskbot"
# Dev only: link the ffmpeg on PATH instead of downloading one.
export AIDESKBOT_DEV_SYSTEM_FFMPEG=1
# A leftover port override could point at the official app; pi stays off.
unset SCREENPIPE_PORT AIDESKBOT_ENABLE_PI

exec bun tauri dev "$@"
