import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const localFetch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ localFetch, getApiBaseUrl: () => "http://127.0.0.1:1" }));
vi.mock("@/lib/utils/tauri", () => ({
  commands: { resizeSearchWindow: vi.fn(async () => undefined) },
}));
vi.mock("@/lib/chat-utils", () => ({ showChatWithPrefill: vi.fn() }));
vi.mock("@/lib/chat-storage", () => ({
  CHAT_HISTORY_INITIAL_LIMIT: 20,
  listConversations: vi.fn(async () => []),
  searchConversations: vi.fn(async () => []),
}));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async () => () => {}),
  emit: vi.fn(async () => undefined),
}));

import { SearchModal } from "../search-modal";
import { useKeywordSearchStore } from "@/lib/hooks/use-keyword-search-store";

const requests = () =>
  localFetch.mock.calls.map(([path, init]) => `${path} ${init?.body ?? ""}`);

describe("search window", () => {
  beforeEach(() => {
    localFetch.mockReset();
    localFetch.mockImplementation(async () => Response.json([]));
    useKeywordSearchStore.getState().resetSearch();
  });

  it.each(["請求書の確認", "#1234", "@tanaka"])(
    "searches the screen text for %s and nothing else",
    async (query) => {
      render(<SearchModal isOpen standalone onClose={vi.fn()} onNavigateToTimestamp={vi.fn()} />);
      fireEvent.change(screen.getByRole("textbox"), { target: { value: query } });
      await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 400))));

      const sent = requests();
      expect(sent.some((r) => r.startsWith("/search/keyword?") && r.includes(encodeURIComponent(query)))).toBe(true);
      expect(sent.filter((r) => /\/speakers|vision_tags|content_type=(input|audio)/.test(r))).toEqual([]);
    },
  );

  it("offers no people, tag or typed-input search", () => {
    render(<SearchModal isOpen standalone onClose={vi.fn()} onNavigateToTimestamp={vi.fn()} />);
    expect(screen.getByRole("textbox").getAttribute("placeholder")).not.toMatch(/タグ|人物/);
    expect(screen.queryByText("キーボードとクリップボード")).toBeNull();
  });
});
