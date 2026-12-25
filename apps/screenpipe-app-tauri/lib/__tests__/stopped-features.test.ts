/**
 * Features that the first release does not offer. Each one is cut where it
 * starts, so that a setting saved earlier cannot bring it back.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path/posix";
import { describe, expect, it } from "vitest";
import type { AIPreset } from "@/lib/hooks/use-settings";
import { usablePresets, withHiddenPresets } from "@/lib/old-service-settings";

// With the same separators on Windows.
const APP_ROOT = join(__dirname.replaceAll("\\", "/"), "..", "..");
const REPO_ROOT = join(APP_ROOT, "..", "..");
const read = (path: string) => readFileSync(join(APP_ROOT, path), "utf8");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "node_modules" || name === "__tests__") return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const ui = ["app", "components", "lib"].flatMap((dir) => sources(join(APP_ROOT, dir)));
const using = (pattern: RegExp) =>
  ui
    .filter((path) => pattern.test(readFileSync(path, "utf8")))
    .map((path) => relative(APP_ROOT, path));

/** Files that some page or layout loads, directly or through other files. */
const reachable = (() => {
  const known = new Set(ui);
  const resolve = (from: string, spec: string) => {
    const base = spec.startsWith("@/")
      ? join(APP_ROOT, spec.slice(2))
      : spec.startsWith(".")
        ? join(dirname(from), spec)
        : null;
    if (!base) return undefined;
    return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find(
      (path) => known.has(path) && existsSync(path),
    );
  };
  const seen = new Set<string>();
  const queue = ui.filter((path) =>
    /\/app\/(.*\/)?(page|layout|error|global-error)\.tsx$/.test(path),
  );
  while (queue.length > 0) {
    const path = queue.pop()!;
    if (seen.has(path)) continue;
    seen.add(path);
    for (const [, spec] of readFileSync(path, "utf8").matchAll(
      /(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g,
    )) {
      const next = resolve(path, spec);
      if (next) queue.push(next);
    }
  }
  return [...seen].map((path) => relative(APP_ROOT, path)).sort();
})();
const reached = (pattern: RegExp) => reachable.filter((path) => pattern.test(path));

describe("stopped features", () => {
  it("are looked for in the files that the screens load", () => {
    expect(reached(/^(app\/home\/page|components\/improvement-suggestions|components\/rewind\/timeline\/timeline)\.tsx$/)).toHaveLength(3);
  });

  it("never start the on-device model", () => {
    expect(using(/from ".*\/(apple-intelligence-card|daily-summary|use-auto-suggestions)"/)).toEqual([]);
    expect(read("components/standalone-chat.tsx")).not.toMatch(/\/ai\/(status|chat)/);
    const workflows = join(REPO_ROOT, ".github/workflows");
    for (const name of readdirSync(workflows)) {
      expect(readFileSync(join(workflows, name), "utf8")).not.toMatch(/,apple-intelligence/);
    }
  });

  it("make no chat suggestions, tags or titles", () => {
    expect(read("src-tauri/src/main.rs")).not.toMatch(/\bmod suggestions;/);
    expect(read("components/hooks/use-chat-conversations.ts")).not.toContain("titleCreatedByAI(");
    expect(using(/autoGenerateChatTitles:/)).toEqual([]);
  });

  it("offer no memories", () => {
    expect(using(/from ".*\/memories-section"/)).toEqual([]);
    expect(read("app/home/page.tsx")).not.toContain('"memories"');
    expect(read("components/rewind/timeline/timeline.tsx")).not.toContain("/memories");
  });

  it("take no files or images into the chat", () => {
    expect(read("components/standalone-chat.tsx")).not.toMatch(
      /onDragDropEvent|openFileDialog|processImageFile\(|processDocFile\(/,
    );
  });

  it("do not offer the media analysis or the thinking display", () => {
    expect(using(/cloudMediaAnalysisEnabled\b(?!\?:)|setCloudMediaAnalysisSkill\(\w+\);/)).toEqual([]);
    expect(using(/settings\??\.hideThinkingBlocks/)).toEqual([]);
  });
});

describe("audio and meetings", () => {
  const rust = (name: string) => read(`src-tauri/src/${name}`);

  it("start nothing in the background", () => {
    expect(rust("main.rs")).not.toMatch(
      /download_whisper_model|ensure_model_downloaded|get_or_download_model|restart_capture_on_mic_grant/,
    );
    expect(rust("main.rs")).not.toMatch(
      /meeting_live_notes::start|meeting_stall_notifications::start|start_calendar_events_publisher|start_ics_calendar_poller|start_google_calendar_publisher/,
    );
    expect(rust("capture_session.rs")).not.toMatch(/start_speaker_identification|start_meeting_watcher/);
    expect(rust("server_core.rs")).not.toMatch(/start_meeting_session|server\.high_fps_controller = /);
  });

  it("cannot be started from the tray or a shortcut", () => {
    expect(rust("tray.rs")).not.toMatch(/hd_timer_|toggle_audio_device_|\/audio\/device\//);
    expect(rust("shortcuts.rs")).not.toMatch(/"disableAudio"/);
    expect(rust("commands.rs")).not.toMatch(/\/meetings\/(start|stop)/);
    expect(using(/shortcut-(start|stop)-audio|(start|stop)AudioShortcut"/)).toEqual([]);
  });

  it("do not raise a recording warning", () => {
    expect(rust("health.rs")).not.toMatch(/show_capture_stall_notification\(&app, "audio"\)/);
    expect(rust("tray.rs")).not.toContain("perms.microphone");
    expect(rust("main.rs")).not.toMatch(/mic_ok|permissions_check\.microphone/);
  });

  it("have no screen", () => {
    expect(
      reached(/meeting(?!-state)|speaker|conversation-bubble|audio-(?!equalizer)|use-audio|subtitle-bar|transcription|voice-training/),
    ).toEqual([]);
    expect(read("app/home/page.tsx")).not.toMatch(/"meetings"|\/meetings\/|\/audio\/device|meeting-status/);
    expect(read("app/settings/navigation.ts")).not.toContain("speakers");
    expect(read("components/deeplink-handler.tsx")).not.toMatch(/meeting/i);
    expect(read("components/settings/recording-settings.tsx")).not.toMatch(
      /音声|マイク|会議|文字起こし|話者|HD 録画/,
    );
    expect(read("components/settings/notifications-settings.tsx")).not.toMatch(/音声|会議|文字起こし/);
  });
});

describe("pipes and connections", () => {
  const rust = (name: string) => read(`src-tauri/src/${name}`);

  it("start nothing in the background", () => {
    expect(rust("server_core.rs")).not.toMatch(
      /PipeManager|install_builtin_pipes|start_scheduler|OAuthRefreshScheduler/,
    );
    expect(rust("main.rs") + rust("recording.rs")).not.toMatch(/spawn_install_when_ready|OwnedBrowser/);
    expect(rust("main.rs")).not.toContain("SyncScheduler");
    const engine = readFileSync(join(REPO_ROOT, "crates/screenpipe-engine/src/server.rs"), "utf8");
    expect(engine).toMatch(
      /if !is_stopped_route\("\/connections", self\.stopped_routes\) && wa_lock\.has_session\(\)/,
    );
  });

  it("cannot run a program from a screen", () => {
    expect(read("src-tauri/capabilities/main.json")).not.toMatch(/shell:allow-(execute|spawn)/);
  });

  it("have no local API", () => {
    const [list] = rust("server_core.rs").match(/const STOPPED_ROUTES[^;]*;/) ?? [""];
    for (const route of ["/pipes", "/connections", "/mcp-servers", "/browser", "/sync", "/archive", "/memories"]) {
      expect(list).toContain(`"${route}"`);
    }
  });

  it("have no screen", () => {
    expect(
      reached(
        /pipe(?!-suggestions|-ai-icon)|connection|gmail|google-|-calendar-card|mcp|agent-card|skills-card|user-browser-card|browser-(sidebar|pairing)|voice-memos|schedule-prompt/,
      ),
    ).toEqual([]);
  });

  it("are not called by any screen", () => {
    const stopped =
      /[fF]etch\(\s*["`](\$\{\w+\})?\/(pipes|connections|mcp-servers|browser|sync|archive|memories|meetings|speakers|audio|export)\b/;
    const commands =
      /commands\s*\.\s*(oauth|remoteSync|ownedBrowser|\w*BrowserCookie|googleCalendar|icsCalendar|openViewerWindow)/;
    expect(
      reachable.filter((path) => stopped.test(read(path)) || commands.test(read(path))),
    ).toEqual([]);
  });

  it("leave the permission cards in the privacy settings", () => {
    expect(read("components/settings/privacy-section.tsx")).toMatch(/<InputMonitoringCard/);
    expect(read("components/settings/privacy-section.tsx")).toMatch(/<BrowserUrlCard/);
  });
});

describe("remaining screens and defaults", () => {
  const rust = (name: string) => read(`src-tauri/src/${name}`);
  const live = () => reachable.map((path) => read(path)).join("\n");

  it("start nothing in the background", () => {
    expect(rust("main.rs")).not.toMatch(/show_shortcut_reminder\(|monitor_events::start|hf-mirror/);
    expect(live()).not.toMatch(/commands\.showShortcutReminder/);
  });

  it("resolve the API key whatever was saved about authentication", () => {
    expect(rust("main.rs") + rust("recording.rs")).not.toMatch(/if \w+\.recording\.api_auth/);
  });

  it("have no screen", () => {
    expect(
      reached(/settings\/usage-section|feedback-|share-logs|battery-saver|settings-search|search-index|tag-toolbar|selectable-text|shortcut-reminder\/page/),
    ).toEqual([]);
    expect(read("app/settings/navigation.ts")).not.toContain("usage");
    expect(read("app/home/page.tsx")).not.toContain('"help"');
    expect(rust("tray.rs")).not.toContain('"feedback"');
  });

  it("have no setting", () => {
    expect(read("components/settings/privacy-section.tsx")).not.toMatch(
      /disableClipboardCapture|disableKeyboardCapture|listenOnLan|apiAuth|analyticsEnabled/,
    );
    expect(read("components/settings/recording-settings.tsx")).not.toMatch(/useChineseMirror|BatterySaver/);
    expect(read("components/settings/display-section.tsx")).not.toMatch(
      /overlayMode|chatAlwaysOnTop|showOverlayInScreenRecording|showShortcutOverlay|minimizeToTray/,
    );
    expect(read("components/settings/notifications-settings.tsx")).not.toContain("displayChanges");
    expect(read("components/settings/storage-section.tsx")).not.toMatch(/[cC]ache/);
  });

  it("keep the windows at their defaults, whatever was saved", () => {
    expect(rust("window/show.rs") + rust("shortcuts.rs") + rust("main.rs")).not.toMatch(
      /\.(overlay_mode|chat_always_on_top|show_overlay_in_screen_recording|minimize_to_tray_on_close)\b/,
    );
    expect(read("components/rewind/timeline.tsx")).not.toContain("overlayMode");
  });

  it("use no tags and search no typed text", () => {
    expect(live()).not.toMatch(/FROM (vision_)?tags|[fF]etch\(\s*["`]\/tags\b|content_type: "input"/);
    const [list] = rust("server_core.rs").match(/const STOPPED_ROUTES[^;]*;/) ?? [""];
    expect(list).toContain('"/tags"');
  });

  it("send no logs and link to no support of the old service", () => {
    expect(live()).not.toMatch(/discord\.com|docs\.screenpi\.pe|screenpipe\/screenpipe\/issues|sendLogs/);
  });
});

describe("settings and routes left out on 2026-12-25", () => {
  const rust = (name: string) => read(`src-tauri/src/${name}`);

  it("offer no smart masking and start no worker for it", () => {
    expect(read("components/settings/privacy-section.tsx")).not.toMatch(
      /asyncPiiRedaction|asyncImagePiiRedaction|piiRedactionLabels|スマート/,
    );
    expect(rust("server_core.rs")).not.toMatch(/screenpipe_redact|async_(image_)?pii_redaction/);
  });

  it("leave the sidebar opaque", () => {
    expect(read("components/settings/display-section.tsx")).not.toMatch(/translucentSidebar|半透明/);
    expect(using(/isTranslucent|macos-vibrancy|vibrant-/)).toEqual([]);
    expect(read("app/globals.css")).not.toMatch(/macos-vibrancy|vibrant-/);
  });

  it("offer one picture quality", () => {
    expect(read("components/settings/recording-settings.tsx")).not.toMatch(/videoQuality/);
  });

  it("offer no update of the app", () => {
    expect(read("components/settings/general-settings.tsx")).not.toMatch(
      /autoUpdate|triggerUpdateCheck|getPendingUpdate|UpdateBanner|screenpipe\.com|cloud-disabled/,
    );
    expect(read("components/settings/notifications-settings.tsx")).not.toMatch(/appUpdates/);
    expect(rust("main.rs")).not.toMatch(/"check_for_updates"|update_now_menu_item_ref/);
    expect(rust("tray.rs")).not.toMatch(/"update_now"|UPDATE_MENU_ITEM/);
    expect(rust("dock_menu.rs")).not.toMatch(/check_for_updates|checkUpdates/);
  });

  it("answer 404 on the routes that no screen calls", () => {
    const [list] = rust("server_core.rs").match(/const STOPPED_ROUTES[^;]*;/) ?? [""];
    for (const route of [
      "/add",
      "/ai",
      "/data/backup",
      "/data/checkpoint",
      "/data/delete-device",
      "/data/device-storage",
      "/data/evict-media",
      "/elements",
      "/experimental",
      "/power",
      "/vault",
      "/vision",
    ]) {
      expect(list).toContain(`"${route}"`);
    }
    const called =
      /[fF]etch\(\s*["`](\$\{\w+\})?\/(add|ai|elements|experimental|power|vault|vision|data\/(backup|checkpoint|delete-device|device-storage|evict-media))\b/;
    expect(reachable.filter((path) => called.test(read(path)))).toEqual([]);
  });

  it("build and publish no stand-alone engine", () => {
    const workflows = readdirSync(join(REPO_ROOT, ".github/workflows"));
    expect(workflows.filter((name) => /cli/.test(name))).toEqual([]);
    expect(existsSync(join(REPO_ROOT, "packages/cli"))).toBe(false);
  });

  it("keep no documents of the base product", () => {
    expect(readdirSync(join(REPO_ROOT, "docs")).filter((name) => !/^(DeskRefit_|\.)/.test(name))).toEqual([]);
  });

  it("build no part of the smart masking, which fetched models", () => {
    const crates = readdirSync(join(REPO_ROOT, "crates"));
    expect(crates.filter((name) => /redact|rfdetr/.test(name))).toEqual([]);
    // Whichever workflows this copy of the repository carries.
    const workflows = readdirSync(join(REPO_ROOT, ".github/workflows"));
    for (const manifest of [
      "crates/screenpipe-engine/Cargo.toml",
      "apps/screenpipe-app-tauri/src-tauri/Cargo.toml",
      "apps/screenpipe-app-tauri/src-tauri/build.rs",
      "crates/screenpipe-engine/src/bin/screenpipe-engine.rs",
      ...workflows.map((name) => `.github/workflows/${name}`),
    ]) {
      expect(readFileSync(join(REPO_ROOT, manifest), "utf8"), manifest).not.toMatch(
        /screenpipe[-_]redact|rfdetr|redact-onnx/i,
      );
    }
  });
});

describe("the chat agent", () => {
  const pi = read("src-tauri/src/pi.rs");

  it("gets no skill, no extension of the old service and no shell", () => {
    expect(pi).not.toMatch(
      /ensure_screenpipe_skill|web-search|mcp-bridge|BASH_ENV|ensure_bash_available|"SCREENPIPE_API_KEY"/,
    );
    expect(readdirSync(join(APP_ROOT, "src-tauri/assets/extensions"))).toEqual(["deskrefit-records.ts"]);
  });

  it("gets the instructions of DeskRefit in place of the ones of a coding agent", () => {
    expect(pi).toContain('"--system-prompt"');
    expect(pi).not.toContain('"--append-system-prompt"');
  });

  it("is started only through the switch", () => {
    for (const start of pi.matchAll(/fn (pi_start_inner|run_pi_package_install|pi_install)\b[^]*?\n}\n/g)) {
      expect(start[0]).toContain("ensure_pi_enabled()");
    }
    expect(read("scripts/dev.sh")).toMatch(/--chat\)/);
  });

  it("has its messages shown without written HTML, pictures or drawings", () => {
    expect(read("components/standalone-chat.tsx")).toContain("<ChatMarkdown");
    expect(using(/rehype-raw|mermaid/i)).toEqual([]);
    // The one place left sets the theme before the first paint, from fixed text.
    expect(using(/dangerouslySetInnerHTML/)).toEqual(["app/layout.tsx"]);
    expect(read("package.json")).not.toMatch(/"(rehype-raw|mermaid)"/);
  });

  it("is handed the text of a record and never the picture of a screen", () => {
    expect(using(/showChatWithPrefill\(\{[^}]*(frameId|images)/)).toEqual([]);
    expect(read("components/standalone-chat.tsx")).not.toMatch(/prefillFrameId|prefillImages/);
  });

  it("is not asked by a new preset for what a message cannot show", () => {
    expect(using(/file\.mp4|Meetings: extract|gantt/)).toEqual([]);
  });
});

describe("the old account", () => {
  it("has no settings, team or referral screen", () => {
    expect(read("app/settings/navigation.ts")).not.toMatch(/"(account|team|referral)"/);
    expect(using(/友人を紹介|招待リンク|無料期間/)).toEqual([]);
  });
});

describe("AI providers", () => {
  const preset = (id: string, provider: string, defaultPreset = false) =>
    ({ id, provider, defaultPreset, model: "m", url: "", prompt: "" }) as unknown as AIPreset;
  const saved = [
    preset("a", "openai-chatgpt", true),
    preset("b", "native-ollama"),
    preset("c", "custom"),
    preset("d", "anthropic"),
    preset("e", "openai"),
  ];

  it("are limited to OpenAI and Anthropic, whatever was saved", () => {
    expect(usablePresets(saved).map(({ id, defaultPreset }) => [id, defaultPreset])).toEqual([
      ["d", true],
      ["e", false],
    ]);
  });

  it("keep the hidden presets in the saved settings", () => {
    expect(withHiddenPresets(usablePresets(saved), saved).map(({ id }) => id).sort()).toEqual([
      "a", "b", "c", "d", "e",
    ]);
  });

  it("are offered in the settings with an API key only", () => {
    for (const form of ["components/settings/ai-presets.tsx", "components/rewind/ai-presets-selector.tsx"]) {
      expect(read(form)).not.toMatch(/"(openai-chatgpt|native-ollama|custom|screenpipe-cloud)"/);
      expect(read(form)).not.toMatch(/localhost:11434|chatgpt\.com/);
    }
  });
});
