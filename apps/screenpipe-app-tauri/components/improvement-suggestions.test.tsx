import React from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  localFetch: vi.fn(),
  providerFetch: vi.fn(),
  push: vi.fn(),
  presets: [] as unknown[],
  files: new Map<string, string>(),
  diskFails: false,
  env: {} as Record<string, string>,
}));

vi.mock("@/lib/api", () => ({ localFetch: mocks.localFetch }));
vi.mock("@tauri-apps/plugin-http", () => ({ fetch: mocks.providerFetch }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/lib/hooks/use-settings", () => ({
  useSettings: () => ({ settings: { aiPresets: mocks.presets } }),
}));
vi.mock("@/lib/utils/tauri", () => ({
  commands: {
    getEnv: async (name: string) => mocks.env[name] ?? "",
    maskPrivateText: async (texts: string[]) =>
      texts.map((text) => text.replace(/[\w.]+@[\w.]+/g, "[EMAIL]")),
  },
}));

vi.mock("@tauri-apps/api/path", () => ({
  join: async (...parts: string[]) => parts.join("/"),
}));
vi.mock("@/lib/app-data-dir", () => ({ getAppDataDir: async () => "/data" }));
vi.mock("@tauri-apps/plugin-fs", () => {
  const working = () => {
    if (mocks.diskFails) throw new Error("the disk does not answer");
  };
  return {
    exists: async (path: string) =>
      [...mocks.files.keys()].some((file) => file === path || file.startsWith(`${path}/`)),
    mkdir: async () => working(),
    readDir: async (dir: string) =>
      [...mocks.files.keys()]
        .filter((file) => file.startsWith(`${dir}/`))
        .map((file) => ({ name: file.slice(dir.length + 1) })),
    readTextFile: async (path: string) => mocks.files.get(path)!,
    writeTextFile: async (path: string, text: string) => {
      working();
      mocks.files.set(path, text);
    },
    rename: async (from: string, to: string) => {
      mocks.files.set(to, mocks.files.get(from)!);
      mocks.files.delete(from);
    },
    remove: async (path: string) => {
      working();
      mocks.files.delete(path);
    },
  };
});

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

const twoProposals = "案1\n転記をなくす\n案2\n確認を減らす";
const savedFiles = () => [...mocks.files.values()].map((text) => JSON.parse(text));

const sendButton = () => screen.getByRole("button", { name: "この内容を送って提案を受け取る" });
const click = (element: HTMLElement) => act(async () => element.click());

async function show() {
  render(<ImprovementSuggestions />);
  await waitFor(() => expect(screen.queryByText("記録を確認しています…")).toBeNull());
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.presets = [openai];
  mocks.files.clear();
  mocks.diskFails = false;
  mocks.env = {};
  mocks.localFetch.mockImplementation(async () => Response.json({ data: [row] }));
  mocks.providerFetch.mockImplementation(async () => answer("案1 転記をなくす"));
});

afterEach(() => vi.unstubAllEnvs());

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
    expect(await screen.findByText("転記をなくす")).toBeInTheDocument();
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

describe("keeping the proposals", () => {
  beforeEach(() => {
    mocks.providerFetch.mockImplementation(async () => answer(twoProposals));
  });

  async function receive() {
    await show();
    await click(sendButton());
    await screen.findByText("転記をなくす");
  }

  it("saves the answer on this computer, one proposal after the other, and says so", async () => {
    await receive();

    await waitFor(() => expect(savedFiles()).toHaveLength(1));
    expect(savedFiles()[0]).toMatchObject({
      provider: "OpenAI",
      model: "model-x",
      cutOff: false,
      proposals: [
        { text: "転記をなくす", decision: null },
        { text: "確認を減らす", decision: null },
      ],
    });
    expect([...mocks.files.keys()][0]).toMatch(/^\/data\/suggestions\/[\w-]+\.json$/);
    expect(document.body.textContent).toContain("この PC に保存しています");
    expect(document.body.textContent).not.toContain("離れると消えます");
  });

  it("shows the saved proposals again when the screen is opened later, even without records", async () => {
    await receive();
    await waitFor(() => expect(savedFiles()).toHaveLength(1));
    cleanup();
    mocks.localFetch.mockImplementation(async () => Response.json({ data: [] }));

    await show();

    expect(await screen.findByText("転記をなくす")).toBeInTheDocument();
    expect(screen.getByText("確認を減らす")).toBeInTheDocument();
    expect(mocks.providerFetch).toHaveBeenCalledTimes(1);
  });

  it("keeps the choice to do a proposal or not, and lets it be taken back", async () => {
    await receive();
    const doIt = () => screen.getAllByRole("button", { name: "やる" });
    const skipIt = () => screen.getAllByRole("button", { name: "やらない" });
    const decisions = () => savedFiles()[0].proposals.map((proposal: any) => proposal.decision);

    await click(doIt()[0]);
    await click(skipIt()[1]);

    await waitFor(() => expect(decisions()).toEqual(["do", "skip"]));
    expect(doIt()[0]).toHaveAttribute("aria-pressed", "true");
    expect(skipIt()[0]).toHaveAttribute("aria-pressed", "false");
    expect(skipIt()[1]).toHaveAttribute("aria-pressed", "true");

    await click(doIt()[0]);

    await waitFor(() => expect(decisions()).toEqual([null, "skip"]));
    expect(doIt()[0]).toHaveAttribute("aria-pressed", "false");
  });

  it("deletes an answer from the disk and brings it back on request", async () => {
    await receive();
    await waitFor(() => expect(savedFiles()).toHaveLength(1));

    await click(screen.getByRole("button", { name: "削除" }));

    await waitFor(() => expect(mocks.files.size).toBe(0));
    expect(screen.queryByText("転記をなくす")).toBeNull();

    await click(screen.getByRole("button", { name: "元に戻す" }));

    await waitFor(() => expect(savedFiles()).toHaveLength(1));
    expect(screen.getByText("転記をなくす")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "元に戻す" })).toBeNull();
  });

  it("says so when the answer cannot be saved, and still shows it", async () => {
    mocks.diskFails = true;

    await receive();

    expect(await screen.findByRole("alert")).toHaveTextContent("保存できませんでした");
    expect(screen.getByText("確認を減らす")).toBeInTheDocument();
    expect(mocks.files.size).toBe(0);
  });

  it("says so when an answer cannot be deleted, and keeps showing it", async () => {
    await receive();
    await waitFor(() => expect(savedFiles()).toHaveLength(1));
    mocks.diskFails = true;

    await click(screen.getByRole("button", { name: "削除" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("削除できませんでした");
    expect(screen.getByText("転記をなくす")).toBeInTheDocument();
    expect(savedFiles()).toHaveLength(1);
  });

  it("says how many saved answers cannot be read", async () => {
    mocks.files.set("/data/suggestions/broken.json", "{");

    await show();

    expect(await screen.findByRole("alert")).toHaveTextContent("1 件を読めませんでした");
  });

  it("does not save an answer that failed", async () => {
    mocks.providerFetch.mockImplementation(async () => Response.json({}, { status: 500 }));
    await show();

    await click(sendButton());

    expect(screen.getByRole("alert")).toHaveTextContent("HTTP 500");
    expect(mocks.files.size).toBe(0);
  });

  it("shows a saved answer as plain text too", async () => {
    mocks.files.set(
      "/data/suggestions/2026-12-25T01-00-00-000Z.json",
      JSON.stringify({
        receivedAt: "2026-12-25T01:00:00.000Z",
        provider: "OpenAI",
        model: "model-x",
        cutOff: false,
        preface: "",
        proposals: [{ text: "<img src='https://attacker.example/'> [x](https://attacker.example)", decision: null }],
      }),
    );

    await show();

    expect(await screen.findByText(/attacker\.example/)).toBeInTheDocument();
    expect(document.querySelector("img, a")).toBeNull();
  });
});

describe("the trial with NVIDIA's free API", () => {
  beforeEach(() => {
    mocks.env = { AIDESKBOT_TRIAL_NVIDIA_MODEL: "vendor/model-n", NVIDIA_API_KEY: "nv-key" };
  });

  it("names NVIDIA as the destination and warns that only made-up screens may go there", async () => {
    vi.stubEnv("NODE_ENV", "development");
    await show();

    expect(await screen.findByText(/送り先: NVIDIA/)).toHaveTextContent("integrate.api.nvidia.com");
    expect(screen.getByRole("alert")).toHaveTextContent("機密情報や個人データ");
    expect(screen.getByRole("alert")).toHaveTextContent("架空のデータ");

    await click(sendButton());

    expect(mocks.providerFetch.mock.calls[0][0]).toBe(
      "https://integrate.api.nvidia.com/v1/chat/completions",
    );
    expect(document.body.textContent).not.toContain("nv-key");
    await waitFor(() => expect(savedFiles()[0]).toMatchObject({ provider: "NVIDIA（試験用）" }));
  });

  it("is not offered by a build that is not for development", async () => {
    await show();

    expect(screen.getByText(/送り先/)).toHaveTextContent("api.openai.com");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
