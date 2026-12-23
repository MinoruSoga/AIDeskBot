import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  localFetch: vi.fn(),
  providerFetch: vi.fn(),
  push: vi.fn(),
  presets: [] as unknown[],
}));

vi.mock("@/lib/api", () => ({ localFetch: mocks.localFetch }));
vi.mock("@tauri-apps/plugin-http", () => ({ fetch: mocks.providerFetch }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/lib/hooks/use-settings", () => ({
  useSettings: () => ({ settings: { aiPresets: mocks.presets } }),
}));
vi.mock("@/lib/utils/tauri", () => ({
  commands: {
    maskPrivateText: async (texts: string[]) =>
      texts.map((text) => text.replace(/[\w.]+@[\w.]+/g, "[EMAIL]")),
  },
}));

import { ImprovementSuggestions } from "./improvement-suggestions";

const openai = {
  id: "own", provider: "openai", url: "https://api.openai.com/v1",
  model: "model-x", apiKey: "secret-key", prompt: "独自の指示", defaultPreset: true,
};
const row = {
  type: "OCR",
  content: {
    timestamp: "2026-12-11T08:00:00Z",
    app_name: "Excel",
    window_name: "売上台帳.xlsx",
    text: "請求書 taro@example.com",
  },
};
const answer = (content: string) =>
  Response.json({ choices: [{ message: { content }, finish_reason: "stop" }] });

const sendButton = () => screen.getByRole("button", { name: "この内容を送って提案を受け取る" });
const click = (element: HTMLElement) => act(async () => element.click());

async function show() {
  render(<ImprovementSuggestions />);
  await waitFor(() => expect(screen.queryByText("記録を確認しています…")).toBeNull());
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.presets = [openai];
  mocks.localFetch.mockImplementation(async () => Response.json({ data: [row] }));
  mocks.providerFetch.mockImplementation(async () => answer("案1 転記をなくす"));
});

describe("before sending", () => {
  it("shows the destination and the masked text and sends nothing on its own", async () => {
    await show();

    expect(screen.getByText(/OpenAI/)).toHaveTextContent("api.openai.com");
    expect(screen.getByText(/OpenAI/)).toHaveTextContent("model-x");
    expect(screen.getByTestId("suggestion-evidence")).toHaveTextContent("請求書 [EMAIL]");
    expect(document.body.textContent).not.toContain("taro@example.com");
    expect(document.body.textContent).not.toContain("secret-key");
    expect(mocks.providerFetch).not.toHaveBeenCalled();
  });

  it("explains that nothing is set up and leads to the AI settings", async () => {
    mocks.presets = [{ ...openai, provider: "custom" }];
    await show();

    expect(screen.getByRole("alert")).toHaveTextContent("AI が設定されていません");
    expect(screen.queryByRole("button", { name: /この内容を送って/ })).toBeNull();
    await click(screen.getByRole("button", { name: "AI の設定を開く" }));
    expect(mocks.push).toHaveBeenCalledWith("/settings?section=ai");
  });

  it.each([
    ["zero records", async () => Response.json({ data: [] }), "直近24時間の記録がありません"],
    ["a failed search", async () => Response.json({}, { status: 503 }), "記録を検索できませんでした"],
  ])("does not offer to send for %s", async (_name, reply, message) => {
    mocks.localFetch.mockImplementation(reply);
    await show();

    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByRole("button", { name: /この内容を送って/ })).toBeNull();
    expect(mocks.providerFetch).not.toHaveBeenCalled();
  });
});

describe("after the click", () => {
  it("sends exactly the text on screen and shows the answer", async () => {
    await show();
    const evidence = screen.getByTestId("suggestion-evidence").textContent;
    const instructions = screen.getByTestId("suggestion-instructions").textContent;

    await click(sendButton());

    expect(mocks.providerFetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(mocks.providerFetch.mock.calls[0][1].body);
    expect(body).toEqual({
      model: "model-x",
      store: false,
      max_completion_tokens: 16000,
      messages: [
        { role: "developer", content: instructions },
        { role: "user", content: evidence },
      ],
    });
    expect(screen.getByText("案1 転記をなくす")).toBeInTheDocument();
  });

  it.each([
    [401, "API キーが認証されませんでした"],
    [429, "利用上限"],
    [500, "HTTP 500"],
  ])("explains HTTP %i in Japanese and allows another try", async (status, message) => {
    mocks.providerFetch.mockImplementation(async () => Response.json({}, { status }));
    await show();
    await click(sendButton());

    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(sendButton()).toBeEnabled();
  });

  it("shows the answer as plain text, so that it cannot load anything from the web", async () => {
    mocks.providerFetch.mockImplementation(async () =>
      answer("![x](https://attacker.example/?q=1) <img src='https://attacker.example/'>"),
    );
    await show();
    await click(sendButton());

    expect(screen.getByText(/attacker\.example/)).toBeInTheDocument();
    expect(document.querySelector("img, a")).toBeNull();
  });

  it("can be cancelled and is cancelled when the screen is left", async () => {
    const signals: AbortSignal[] = [];
    mocks.providerFetch.mockImplementation(
      (_url: string, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signals.push(signal);
          signal.addEventListener("abort", () => reject(new Error("Request cancelled")));
        }),
    );
    const view = render(<ImprovementSuggestions />);
    await waitFor(() => expect(sendButton()).toBeEnabled());

    await click(sendButton());
    await click(screen.getByRole("button", { name: "中止" }));
    expect(signals[0].aborted).toBe(true);
    expect(sendButton()).toBeEnabled();

    await click(sendButton());
    view.unmount();
    expect(signals[1].aborted).toBe(true);
  });
});
