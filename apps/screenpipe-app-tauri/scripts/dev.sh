#!/bin/bash
# Start DeskRefit in local development mode (macOS).
set -euo pipefail
cd "$(dirname "$0")/.."

export PATH="$PWD/scripts/swift-native:$PATH"
export NEXT_TELEMETRY_DISABLED=1
export SCREENPIPE_DATA_DIR="$HOME/.aideskbot"
# Dev only: link the ffmpeg on PATH instead of downloading one.
export AIDESKBOT_DEV_SYSTEM_FFMPEG=1
# A leftover port override could point at the official app; pi stays off
# unless this run asks for the chat.
unset SCREENPIPE_PORT AIDESKBOT_ENABLE_PI
case "${1:-}" in
  --chat)
    # The chat agent (pi) is fetched from the npm registry on first use.
    shift
    export AIDESKBOT_ENABLE_PI=1
    ;;
esac

exec bun tauri dev "$@"
