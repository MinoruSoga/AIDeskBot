# AIDeskBot

Baritech's service that records the PC screens of SMB back-office staff and
proposes efficiency improvements.

## Hard rules

- The base is screenpipe at commit 892199f742 (2026-06-10), MIT license only.
  Never copy, merge, or read later upstream screenpipe code.
- There is no `ee/` directory. Never restore it or copy anything from it.
- The official screenpipe app may be installed and running on a developer
  machine. Never touch it, `~/.screenpipe`, its ports (3030, 11435), or its
  keychain items.
- AIDeskBot uses `~/.aideskbot`, API port 3430, focus port 11735, and bundle
  identifiers `jp.baritech.aideskbot` / `jp.baritech.aideskbot.dev`.
- Do not add telemetry, crash reporting, auto-update endpoints, or any default
  that sends captured screen text, images, or audio off the machine.
- Do not write to other tools' configuration (Claude, Codex, Cursor, pi, MCP).
  The pi agent runs with `PI_CODING_AGENT_DIR=<data dir>/pi-config`, never
  `~/.pi`.
- The pi agent is off by default (`ensure_pi_enabled` in
  `crates/screenpipe-core/src/agents/pi.rs`). Every new path that installs or
  runs pi must go through it. `AIDESKBOT_ENABLE_PI=1` turns pi on; it then
  reads the user's skills and `AGENTS.md` / `CLAUDE.md` files into the
  configured model provider.
- Keep the MIT license text and the original copyright notice in `LICENSE.md`.

## Commands

From `apps/screenpipe-app-tauri/`:

- Run the app (macOS, local development): `./scripts/dev.sh`. It links the
  Homebrew `ffmpeg` / `ffprobe` instead of downloading one. Release builds are
  blocked until a verified self-contained ffmpeg is pinned in
  `scripts/sidecars.js`; the Windows and Linux downloads in `pre_build.js` and
  the runtime fallback in `crates/screenpipe-core/src/ffmpeg.rs` are still
  unverified.
- Install: `bun install --frozen-lockfile --ignore-scripts`
- Typecheck: `bun run typecheck`
- Rust check: `cargo check --manifest-path src-tauri/Cargo.toml`
- Regenerate TypeScript bindings: `bun run bindings:generate`

Run tests only with `HOME` and `SCREENPIPE_DATA_DIR` pointing at temporary
directories.

On Swift 6.4 or later, linking (tests, `tauri dev`, `tauri build`) needs
`PATH="$PWD/scripts/swift-native:$PATH"`. `cargo check` works without it.
