import React from "react";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ openPipeSuggestions: vi.fn(), showChatWithPrefill: vi.fn() }));

vi.mock("@/lib/pipe-suggestions", () => ({ openPipeSuggestions: mocks.openPipeSuggestions }));
vi.mock("@/lib/chat-utils", () => ({ showChatWithPrefill: mocks.showChatWithPrefill }));
vi.mock("@/lib/analytics", () => ({ default: { capture: () => {} } }));
vi.mock("@/lib/utils/tauri", () => ({ commands: {} }));
vi.mock("@/components/markdown", () => ({
  notificationUrlTransform: (url: string) => url,
  revealScreenpipeFileLink: async () => false,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: async () => ({ port: 1 }) }));

import { NotificationBell } from "./notification-bell";

const entry = (id: string, type: string) => ({
  id, type, title: `通知 ${id}`, body: "本文", timestamp: "2026-12-11T08:00:00Z", read: false,
});

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () =>
    Response.json([entry("a", "pipe-suggestion"), entry("b", "system")]),
  ));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const click = (element: HTMLElement) => act(async () => element.click());

it("opens the suggestions from the history instead of asking the chat", async () => {
  render(<NotificationBell />);
  await click(screen.getByTestId("notification-bell-trigger"));

  await click(await screen.findByTestId("notification-bell-item-a"));
  expect(screen.queryByTestId("notification-bell-ask-ai-a")).toBeNull();
  await click(screen.getByRole("button", { name: "業務改善の提案を開く" }));

  expect(mocks.openPipeSuggestions).toHaveBeenCalledTimes(1);
  expect(mocks.showChatWithPrefill).not.toHaveBeenCalled();
});

it("keeps the question button for other notifications", async () => {
  render(<NotificationBell />);
  await click(screen.getByTestId("notification-bell-trigger"));
  await click(await screen.findByTestId("notification-bell-item-b"));

  expect(screen.getByTestId("notification-bell-ask-ai-b")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "業務改善の提案を開く" })).toBeNull();
});
