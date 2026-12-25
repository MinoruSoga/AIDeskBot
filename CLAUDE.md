# DeskRefit

Baritech's service that records the PC screens of SMB back-office staff and
proposes efficiency improvements.

## Hard rules

- The base is screenpipe at commit 892199f742 (2026-06-10), MIT license only.
  Never copy, merge, or read later upstream screenpipe code.
- There is no `ee/` directory. Never restore it or copy anything from it.
- The official screenpipe app may be installed and running on a developer
  machine. Never touch it, `~/.screenpipe`, its ports (3030, 11435), or its
  keychain items.
- DeskRefit uses `~/.aideskbot`, API port 3430, focus port 11735, and bundle
  identifiers `jp.baritech.aideskbot` / `jp.baritech.aideskbot.dev`.
- Do not add telemetry, crash reporting, auto-update endpoints, or any default
  that sends captured screen text, images, or audio off the machine.
- Do not write to other tools' configuration (Claude, Codex, Cursor, pi, MCP).
  The pi agent runs with `PI_CODING_AGENT_DIR=<data dir>/pi-config`, never
  `~/.pi`.
- The pi agent is off by default (`ensure_pi_enabled` in
  `crates/screenpipe-core/src/agents/pi.rs`). Every new path that installs or
  runs pi must go through it. `AIDESKBOT_ENABLE_PI=1` turns pi on, for the
  chat; `./scripts/dev.sh --chat` sets it.
- The chat starts pi with `chat_agent_args` (`src-tauri/src/pi.rs`): no skills,
  no `AGENTS.md` / `CLAUDE.md`, no extension of the machine and none of pi's
  own tools (shell, files). The model can only search the records through
  `assets/extensions/deskrefit-records.ts`. Left to itself, pi loads
  `~/.agents/skills` and every `AGENTS.md` up to the home directory into the
  model provider and can run commands. Do not loosen these options, and keep
  `PI_OFFLINE=1`: pi otherwise checks for updates and reports its install.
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
