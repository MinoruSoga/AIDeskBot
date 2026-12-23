import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  localFetch: vi.fn(),
  toast: vi.fn(),
  clearTimelineCache: vi.fn(async () => {}),
  listeners: [] as ((event: { payload: unknown }) => void)[],
}));

// Every window hears an event. Its payload passes through JSON.
vi.mock("@tauri-apps/api/event", () => ({
  listen: async (_name: string, listener: (event: { payload: unknown }) => void) => {
    mocks.listeners.push(listener);
    return () => {};
  },
  emit: async (_name: string, payload: unknown) => {
    for (const listener of mocks.listeners) listener({ payload: JSON.parse(JSON.stringify(payload)) });
  },
}));

vi.mock("@/lib/api", () => ({
  localFetch: mocks.localFetch,
  ensureApiReady: async () => {},
  getApiBaseUrl: () => "http://localhost",
  appendAuthToken: (url: string) => url,
}));
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@/lib/hooks/use-settings", () => ({
  useSettings: () => ({ settings: {}, updateSettings: async () => {} }),
}));
vi.mock("@/lib/hooks/use-timeline-cache", () => ({
  clearTimelineCache: mocks.clearTimelineCache,
  saveFramesToCache: async () => {},
  loadCachedFrames: async () => null,
}));

import { useTimelineStore } from "@/lib/hooks/use-timeline-store";
import { RetentionSettings } from "./retention-settings";

const frameAt = (timestamp: string) => ({ timestamp, devices: [] });
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const deleteLast15Minutes = async () => {
  render(<RetentionSettings />);
  fireEvent.click(screen.getByText("直近 15 分"));
  fireEvent.click(await screen.findByText("直近 15 分のデータを削除"));
  await waitFor(() => expect(mocks.toast).toHaveBeenCalled());
};

describe("deleting the last minutes in the settings", () => {
  const [old, recent] = [minutesAgo(60), minutesAgo(5)];

  beforeEach(() => {
    vi.clearAllMocks();
    useTimelineStore.setState({
      frames: [frameAt(recent), frameAt(old)],
      frameTimestamps: new Set([recent, old]),
    });
  });

  it("takes them out of the timeline's own copies too", async () => {
    const deleted = { frames_deleted: 1, snapshot_files_deleted: 1 };
    mocks.localFetch.mockImplementation(async () => new Response(JSON.stringify(deleted)));
    await deleteLast15Minutes();
    expect(mocks.toast.mock.calls[0][0].description).toContain("1 個のファイル");
    const { frames, frameTimestamps } = useTimelineStore.getState();
    expect(frames.map((frame) => frame.timestamp)).toEqual([old]);
    expect([...frameTimestamps]).toEqual([old]);
    expect(mocks.clearTimelineCache).toHaveBeenCalled();
  });

  it("takes them out of a timeline open in another window", async () => {
    await useTimelineStore.getState().loadFromCache();
    await useTimelineStore.getState().loadFromCache();
    expect(mocks.listeners).toHaveLength(1);
    const heard = vi.fn();
    mocks.listeners.push(heard);
    mocks.localFetch.mockImplementation(async () => new Response("{}"));
    await deleteLast15Minutes();
    const { start, end } = heard.mock.calls[0][0].payload;
    expect(new Date(end).getTime() - new Date(start).getTime()).toBe(15 * 60_000);

    // The other window acts on the event alone.
    useTimelineStore.setState({
      frames: [frameAt(recent), frameAt(old)],
      frameTimestamps: new Set([recent, old]),
    });
    mocks.listeners[0]({ payload: { start, end } });
    expect(useTimelineStore.getState().frames.map((frame) => frame.timestamp)).toEqual([old]);
  });

  it("keeps the copies when nothing was deleted", async () => {
    mocks.localFetch.mockImplementation(async () => new Response("{}", { status: 500 }));
    await deleteLast15Minutes();
    expect(useTimelineStore.getState().frames).toHaveLength(2);
    expect(mocks.clearTimelineCache).not.toHaveBeenCalled();
  });
});
