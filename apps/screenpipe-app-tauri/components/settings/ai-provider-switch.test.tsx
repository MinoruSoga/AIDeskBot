/** A key belongs to one company. Choosing the other one must not send it there. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ request: vi.fn(), settings: { aiPresets: [] as unknown[] } }));

vi.mock("@tauri-apps/plugin-http", () => ({ fetch: mocks.request }));
vi.mock("@tauri-apps/plugin-shell", () => ({ open: async () => {} }));
vi.mock("@tauri-apps/api/path", () => ({ homeDir: async () => "/tmp", join: async () => "/tmp" }));
vi.mock("@/lib/utils/tauri", () => ({ commands: {} }));
vi.mock("@/lib/hooks/use-settings", () => ({
  DEFAULT_PROMPT: "",
  useSettings: () => ({ settings: mocks.settings, updateSettings: async () => {} }),
}));
vi.mock("@/lib/hooks/use-enterprise-policy", () => ({
  useEnterprisePolicy: () => ({ policy: { aiPresetPolicy: { allow_employee_custom_presets: true } } }),
}));
vi.mock("@/lib/hooks/use-is-enterprise-build", () => ({ useIsEnterpriseBuild: () => false }));

import { AIProviderConfig } from "@/components/rewind/ai-presets-selector";
import { AIPresets } from "./ai-presets";

const requests = () =>
  mocks.request.mock.calls.map(([url, init]) => ({
    url: String(url),
    headers: JSON.stringify(init?.headers ?? {}),
    body: String(init?.body ?? ""),
  }));
const settle = () => act(() => vi.advanceTimersByTimeAsync(3_000));
const click = (element: HTMLElement) => act(async () => fireEvent.click(element));
const type = (element: HTMLElement, value: string) =>
  act(async () => fireEvent.change(element, { target: { value } }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", mocks.request);
  mocks.request.mockImplementation(async () => Response.json({ data: [] }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const FORMS = [
  [
    "the settings",
    async () => {
      render(<AIPresets />);
      await click(screen.getAllByRole("button", { name: /プリセットを/ })[0]);
    },
  ],
  ["the preset dialog", async () => void render(<AIProviderConfig onSubmit={() => {}} />)],
] as const;

const SWITCHES = [
  ["Claude API", "sk-ant-secret-of-anthropic-0001", "OpenAI の API"],
  ["OpenAI の API", "sk-secret-of-openai-00000000001", "Claude API"],
] as const;

for (const [name, open] of FORMS) {
  for (const [from, key, to] of SWITCHES) {
    // The settings form hands a typed value over after a delay.
    it.each([
      ["after a pause", settle],
      ["right after typing", async () => {}],
    ])(`in ${name}, a key for ${from} is not sent to the other company %s`, async (_when, pause) => {
      await open();
      await click(screen.getByText(from));
      await type(screen.getByLabelText(/API キー/), key);
      await pause();
      mocks.request.mockClear();

      await click(screen.getByText(to));
      await settle();

      for (const { url, headers, body } of requests()) {
        expect(url + headers + body).not.toContain(key);
      }
      expect(screen.getByLabelText(/API キー/)).toHaveValue("");
    });
  }
}

describe("requests while a preset is set up", () => {
  const KEY = "typed-key-000000000000000000";
  const OPENAI = { Authorization: `Bearer ${KEY}` };
  const ANTHROPIC = {
    "x-api-key": KEY,
    "anthropic-version": "2023-06-01",
    "anthropic-dangerous-direct-browser-access": "true",
  };
  const JSON_TYPE = { "Content-Type": "application/json" };
  const sayHi = { messages: [{ role: "user", content: "say hi" }] };

  const fill = async (open: () => Promise<void>, provider: string) => {
    await open();
    await click(screen.getByText(provider));
    await type(screen.getByLabelText(/API キー/), KEY);
    await settle();
    // The connection test starts a second after the key arrived in the form.
    await settle();
  };
  const sent = () =>
    mocks.request.mock.calls.map(([url, init]) => [
      url,
      init?.headers,
      ...(init?.body ? [JSON.parse(init.body)] : []),
    ]);

  it("lists the models and tests the connection of OpenAI", async () => {
    mocks.request.mockImplementation(async (_url, init) => {
      if (init?.body?.includes('"max_tokens"')) {
        return new Response("Use 'max_completion_tokens' instead.", { status: 400 });
      }
      return Response.json({
        data: [{ id: "model-1" }],
        choices: [{ message: { content: "hello" } }],
      });
    });

    await fill(FORMS[0][1], "OpenAI の API");

    const chat = "https://api.openai.com/v1/chat/completions";
    expect(sent()).toEqual([
      ["https://api.openai.com/v1/models", OPENAI],
      ["https://api.openai.com/v1/models", OPENAI],
      [chat, { ...JSON_TYPE, ...OPENAI }, { model: "", ...sayHi, max_tokens: 50 }],
      [chat, { ...JSON_TYPE, ...OPENAI }, { model: "", ...sayHi, max_completion_tokens: 50 }],
    ]);
    expect(screen.getByText(/成功.*"hello"/)).toBeInTheDocument();
  });

  it("lists the models and tests the connection of Anthropic", async () => {
    mocks.request.mockImplementation(async () =>
      Response.json({ data: [{ id: "model-1" }], content: [{ text: "hello" }] }),
    );

    await fill(FORMS[0][1], "Claude API");

    expect(sent()).toEqual([
      ["https://api.anthropic.com/v1/models", ANTHROPIC],
      [
        "https://api.anthropic.com/v1/messages",
        { ...JSON_TYPE, ...ANTHROPIC },
        { model: "claude-sonnet-4-6", ...sayHi, max_tokens: 50 },
      ],
    ]);
    expect(screen.getByText(/成功.*"hello"/)).toBeInTheDocument();
  });

  it.each([
    ["OpenAI の API", /401 認証エラー.*platform\.openai\.com/],
    ["Claude API", /401: bad key/],
  ])("shows a rejected key of %s", async (provider, message) => {
    mocks.request.mockImplementation(async () => new Response("bad key", { status: 401 }));

    await fill(FORMS[0][1], provider);

    expect(screen.getByText(message)).toBeInTheDocument();
  });

  it("lists only the models of OpenAI in the preset dialog", async () => {
    await fill(FORMS[1][1], "OpenAI の API");
    expect(sent()).toEqual([
      ["https://api.openai.com/v1/models", { ...JSON_TYPE, ...OPENAI }],
    ]);

    mocks.request.mockClear();
    await click(screen.getByText("Claude API"));
    await type(screen.getByLabelText(/API キー/), KEY);
    await settle();
    expect(sent()).toEqual([]);
  });
});
