import React from "react";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  localFetch: vi.fn(),
  updateSettings: vi.fn(async () => {}),
  next: vi.fn(),
  checkScreenRecordingPermission: vi.fn(),
  spawnScreenpipe: vi.fn(),
  startCapture: vi.fn(),
}));

vi.mock("@/lib/api", () => ({ localFetch: mocks.localFetch }));
vi.mock("@/lib/utils/tauri", () => ({
  commands: {
    getAppIdentifier: async () => "jp.baritech.aideskbot.dev",
    checkScreenRecordingPermission: mocks.checkScreenRecordingPermission,
    spawnScreenpipe: mocks.spawnScreenpipe,
    startCapture: mocks.startCapture,
    getBootPhase: async () => ({ phase: "ready", message: null, error: null, sinceEpochSecs: 0 }),
  },
}));
vi.mock("@/lib/utils/permission-flow", () => ({ openPermissionSettingsWithFlow: () => {} }));
vi.mock("@/lib/app-data-dir", () => ({ getAppDataDir: async () => "/tmp/deskrefit-test" }));
vi.mock("@tauri-apps/plugin-shell", () => ({ open: async () => {} }));
vi.mock("@tauri-apps/plugin-opener", () => ({ revealItemInDir: async () => {} }));
vi.mock("@tauri-apps/plugin-fs", () => ({ readTextFile: async () => "" }));
vi.mock("@tauri-apps/plugin-os", () => ({ platform: () => "macos", version: () => "0" }));
vi.mock("@tauri-apps/api/app", () => ({ getVersion: async () => "0.0.0" }));
vi.mock("./particle-stream", () => ({ ParticleStream: () => null, ProgressSteps: () => null }));
vi.mock("@/lib/hooks/use-settings", () => ({
  makeDefaultPresets: () => [],
  useSettings: () => ({
    // A saved preset with a key used to be enough to send the captured text.
    settings: {
      user: { token: "old-token" },
      aiPresets: [
        {
          id: "own", provider: "openai", url: "https://api.openai.com/v1",
          model: "gpt-test", apiKey: "test-key", defaultPreset: true,
        },
      ],
    },
    updateSettings: mocks.updateSettings,
  }),
}));

import EngineStartup from "./engine-startup";

beforeEach(() => {
  vi.useFakeTimers();
  mocks.checkScreenRecordingPermission.mockResolvedValue("granted");
  mocks.spawnScreenpipe.mockResolvedValue({ status: "ok", data: null });
  mocks.startCapture.mockResolvedValue({ status: "ok", data: null });
  mocks.localFetch.mockImplementation(async (path: string) =>
    path.startsWith("/health")
      ? Response.json({ frame_status: "ok", audio_status: "disabled" })
      : Response.json({
          data: path.includes("content_type=audio")
            ? []
            : [{ content: { app_name: "会計ソフト", text: "請求書 taro@example.com", timestamp: "t1" } }],
        }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const wait = async (seconds: number) => {
  for (let second = 0; second < seconds; second++) {
    await act(() => vi.advanceTimersByTimeAsync(1_000));
  }
};

it("starts recording on a server that is already running", async () => {
  // The server runs before the user chose to record.
  mocks.startCapture
    .mockResolvedValueOnce({ status: "error", error: "Server not running — cannot start capture" })
    .mockResolvedValue({ status: "ok", data: null });
  render(<EngineStartup handleNextSlide={mocks.next} />);
  await wait(5);

  expect(mocks.spawnScreenpipe).not.toHaveBeenCalled();
  expect(mocks.startCapture).toHaveBeenCalledTimes(2);
  expect(screen.getByText("記録が始まりました")).toBeInTheDocument();
});

it("shows why recording did not start instead of a running engine", async () => {
  mocks.startCapture.mockResolvedValue({ status: "error", error: "no monitors matched" });
  vi.spyOn(console, "error").mockImplementation(() => {});
  render(<EngineStartup handleNextSlide={mocks.next} />);
  await wait(5);

  expect(screen.getByText("no monitors matched")).toBeInTheDocument();
  expect(screen.queryByText("記録が始まりました")).toBeNull();
});

it("asks for the screen permission when it is missing", async () => {
  mocks.checkScreenRecordingPermission.mockResolvedValue("denied");
  vi.spyOn(console, "error").mockImplementation(() => {});
  render(<EngineStartup handleNextSlide={mocks.next} />);
  await wait(2);

  expect(screen.getByText("画面録画の権限が必要です。")).toBeInTheDocument();
  expect(mocks.startCapture).not.toHaveBeenCalled();
});

it("summarizes the first activity on the device and lets the user continue", async () => {
  const request = vi.fn(async () => new Response("", { status: 500 }));
  vi.stubGlobal("fetch", request);

  render(<EngineStartup handleNextSlide={mocks.next} />);
  for (let second = 0; second < 20; second++) {
    await act(() => vi.advanceTimersByTimeAsync(1_000));
  }

  expect(screen.getByText(/会計ソフト を記録しました/)).toBeInTheDocument();
  expect(request).not.toHaveBeenCalled();

  await act(async () => screen.getByRole("button", { name: "続行" }).click());
  expect(mocks.next).toHaveBeenCalledTimes(1);
  expect(mocks.updateSettings).not.toHaveBeenCalled();
});

it.each([
  ["nothing was captured yet", 5],
  ["nothing was captured for a while", 20],
])("does not sound like surveillance while %s", async (_, seconds) => {
  mocks.localFetch.mockImplementation(async (path: string) =>
    path.startsWith("/health")
      ? Response.json({ frame_status: "ok", audio_status: "disabled" })
      : Response.json({ data: [] }),
  );
  const { container } = render(<EngineStartup handleNextSlide={mocks.next} />);
  await wait(seconds);

  expect(screen.getByText("記録が始まりました")).toBeInTheDocument();
  expect(container.textContent).not.toMatch(/監視|見守|見かけ|見ていた|収集|視聴|落ち着いて|把握/);
});
