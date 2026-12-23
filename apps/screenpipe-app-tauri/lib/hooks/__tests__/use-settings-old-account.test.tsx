import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  stored: {} as Record<string, any>,
  listener: undefined as undefined | ((value: any) => void),
  setCloudToken: vi.fn(async () => {}),
  configureApi: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-store", () => ({
  Store: {
    load: async () => ({
      get: async (key: string) => structuredClone(mocks.stored[key]),
      set: async (key: string, value: any) => {
        mocks.stored[key] = structuredClone(value);
        mocks.listener?.(structuredClone(value));
      },
      save: async () => {},
      onKeyChange: async (_key: string, callback: (value: any) => void) => {
        mocks.listener = callback;
        return () => {};
      },
    }),
  },
}));
vi.mock("@/lib/app-data-dir", () => ({ getAppDataDir: async () => "/tmp/deskrefit-test" }));
vi.mock("@tauri-apps/api/app", () => ({ getVersion: async () => "0.0.0" }));
vi.mock("@tauri-apps/api/event", () => ({ emit: async () => {}, listen: async () => () => {} }));
vi.mock("@tauri-apps/plugin-os", () => ({ platform: () => "macos" }));
vi.mock("@/lib/api", () => ({ configureApi: mocks.configureApi }));
vi.mock("@/lib/utils/tauri", () => ({
  commands: {
    reencryptStore: async () => {},
    setCloudToken: mocks.setCloudToken,
  },
}));

import { SettingsProvider, useSettings } from "../use-settings";

const cloudPreset = {
  id: "chat", provider: "screenpipe-cloud", url: "", model: "auto",
  maxContextChars: 200000, defaultPreset: true, prompt: "",
};
const ownPreset = {
  id: "own", provider: "openai", url: "https://api.openai.com/v1", model: "gpt-test",
  apiKey: "test-key", maxContextChars: 200000, defaultPreset: false, prompt: "",
};
const oldAccount = {
  id: "old-user", token: "old-token", email: "old@example.com", api_key: "old-key",
  cloud_subscribed: true, app_entitled: true, subscription_plan: "pro",
};

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <SettingsProvider>{children}</SettingsProvider>
);

async function loadSettings() {
  const view = renderHook(() => useSettings(), { wrapper });
  await waitFor(() => expect(view.result.current.isSettingsLoaded).toBe(true));
  return view;
}

describe("settings saved by the old service", () => {
  const request = vi.fn(async () => new Response("{}", { status: 200 }));

  beforeEach(() => {
    mocks.stored = {
      settings: {
        user: oldAccount,
        aiPresets: [cloudPreset, ownPreset],
        audioTranscriptionEngine: "whisper-large-v3-turbo-quantized",
        meetingLiveTranscriptionProvider: "selected-engine",
        fontSize: "medium",
      },
    };
    vi.stubGlobal("fetch", request);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("are not exposed and trigger no request, even as time passes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = await loadSettings();

    await act(() => vi.advanceTimersByTimeAsync(11 * 60 * 1000));

    expect(result.current.settings.user?.token ?? null).toBeNull();
    expect(result.current.settings.user?.id ?? null).toBeNull();
    expect(result.current.settings.user?.api_key ?? null).toBeNull();
    expect(result.current.settings.user?.cloud_subscribed ?? null).toBeNull();
    expect(request).not.toHaveBeenCalled();
    expect(mocks.setCloudToken).not.toHaveBeenCalled();
  });

  it("do not switch transcription to the old cloud", async () => {
    const { result } = await loadSettings();

    expect(result.current.settings.audioTranscriptionEngine).not.toBe("screenpipe-cloud");
    expect(result.current.settings.meetingLiveTranscriptionProvider).toBe("selected-engine");
  });

  it("hide the cloud preset and make a usable one the default", async () => {
    const { result } = await loadSettings();

    expect(result.current.settings.aiPresets.map((p) => [p.id, p.defaultPreset])).toEqual([
      ["own", true],
    ]);
  });

  it("stay in the store when other settings change", async () => {
    const { result } = await loadSettings();

    await act(() => result.current.updateSettings({ fontSize: "large" } as any));
    await act(() =>
      result.current.updateSettings({
        aiPresets: [{ ...ownPreset, model: "gpt-next", defaultPreset: true }] as any,
      }),
    );

    const saved = mocks.stored.settings;
    expect(saved.user).toEqual(oldAccount);
    expect(saved.aiPresets.map((p: any) => [p.id, p.model])).toEqual([
      ["own", "gpt-next"],
      ["chat", "auto"],
    ]);
    expect(result.current.settings.aiPresets.map((p) => p.id)).toEqual(["own"]);
  });

  it("are not recreated on a fresh install", async () => {
    mocks.stored = {};
    const { result } = await loadSettings();
    await act(() => result.current.updateSettings({ fontSize: "large" } as any));
    await act(() => result.current.reloadStore());

    expect(result.current.settings.aiPresets).toEqual([]);
    expect(JSON.stringify(mocks.stored.settings.aiPresets)).not.toContain("screenpipe-cloud");
  });

  it("do not turn off the key of the local API, which the engine always asks for", async () => {
    mocks.stored.settings.apiAuth = false;
    await loadSettings();

    expect(mocks.configureApi).toHaveBeenCalled();
    for (const [options] of mocks.configureApi.mock.calls) {
      expect(options.authEnabled).toBe(true);
    }
  });

  it("cannot be restored by loading an account", async () => {
    const { result } = await loadSettings();

    await expect(result.current.loadUser("new-token")).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
    expect(mocks.stored.settings.user).toEqual(oldAccount);
  });
});
