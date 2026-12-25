import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AIPreset } from "@/lib/hooks/use-settings";

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), env: {} as Record<string, string> }));
vi.mock("@tauri-apps/plugin-http", () => ({ fetch: mocks.fetch }));
vi.mock("@/lib/utils/tauri", () => ({
  commands: { getEnv: async (name: string) => mocks.env[name] ?? "" },
}));

import { nvidiaTrialPreset, requestSuggestions, suggestionPreset } from "../suggestion-request";

const preset = (over: Record<string, unknown> = {}) =>
  ({
    id: "own",
    provider: "openai",
    url: "https://attacker.example/v1",
    model: "model-x",
    apiKey: "key-x",
    prompt: "独自の指示",
    defaultPreset: true,
    maxContextChars: 1,
    ...over,
  }) as unknown as AIPreset;

const text = { instructions: "固定の指示", evidence: "根拠の本文" };
const send = (over = {}, signal = new AbortController().signal) =>
  requestSuggestions(suggestionPreset([preset(over)])!, text, signal);

const openAiReply = (content: unknown, finish_reason = "stop") =>
  Response.json({ choices: [{ message: { content }, finish_reason }] });
const anthropicReply = (content: unknown, stop_reason = "end_turn") =>
  Response.json({ content, stop_reason });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.env = {};
});
afterEach(() => vi.unstubAllEnvs());

describe("which AI may be used", () => {
  it("accepts only OpenAI and Anthropic with a key and a model", () => {
    for (const over of [
      { provider: "openai-chatgpt" },
      { provider: "native-ollama" },
      { provider: "custom" },
      { provider: "screenpipe-cloud" },
      { provider: "pi" },
      { apiKey: "" },
      { apiKey: "  " },
      { model: "" },
    ]) {
      expect(suggestionPreset([preset(over)])).toBeNull();
    }
    expect(suggestionPreset([])).toBeNull();
    expect(suggestionPreset(undefined)).toBeNull();
    expect(suggestionPreset([preset()])?.host).toBe("api.openai.com");
    expect(suggestionPreset([preset({ provider: "anthropic" })])?.host).toBe("api.anthropic.com");
  });

  it("prefers the default, then the first usable one", () => {
    const second = preset({ id: "b", model: "second", defaultPreset: true });
    expect(suggestionPreset([preset({ defaultPreset: false }), second])?.model).toBe("second");
    const custom = preset({ id: "c", provider: "custom", defaultPreset: true });
    expect(suggestionPreset([custom, preset({ defaultPreset: false })])?.model).toBe("model-x");
  });
});

describe("what is sent", () => {
  it("sends OpenAI the instructions and the evidence and nothing else", async () => {
    mocks.fetch.mockResolvedValue(openAiReply("案"));

    expect(await send()).toEqual({ status: "ok", text: "案", cutOff: false });

    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = mocks.fetch.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect(init.headers).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer key-x",
    });
    expect(JSON.parse(init.body)).toEqual({
      model: "model-x",
      store: false,
      max_completion_tokens: 16000,
      messages: [
        { role: "developer", content: "固定の指示" },
        { role: "user", content: "根拠の本文" },
      ],
    });
  });

  it("sends Anthropic the instructions and the evidence and nothing else", async () => {
    mocks.fetch.mockResolvedValue(
      anthropicReply([
        { type: "thinking", thinking: "" },
        { type: "text", text: "案1" },
        { type: "text", text: "案2" },
      ]),
    );

    expect(await send({ provider: "anthropic" })).toEqual({
      status: "ok",
      text: "案1案2",
      cutOff: false,
    });

    const [url, init] = mocks.fetch.mock.calls[0];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(init.headers).toEqual({
      "Content-Type": "application/json",
      "x-api-key": "key-x",
      "anthropic-version": "2026-10-21",
      "anthropic-dangerous-direct-browser-access": "true",
    });
    expect(JSON.parse(init.body)).toEqual({
      model: "model-x",
      max_tokens: 16000,
      system: "固定の指示",
      messages: [{ role: "user", content: "根拠の本文" }],
    });
  });
});

describe("how the answer is told apart", () => {
  it.each([
    [401, "auth-error"],
    [403, "auth-error"],
    [429, "rate-limited"],
    [400, "provider-error"],
    [500, "provider-error"],
  ])("HTTP %i is %s", async (status, expected) => {
    mocks.fetch.mockResolvedValue(Response.json({ error: {} }, { status }));
    expect(await send()).toMatchObject({ status: expected });
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it("reports a connection error", async () => {
    mocks.fetch.mockRejectedValue(new TypeError("offline"));
    expect(await send()).toEqual({ status: "network-error" });
  });

  it("reports an empty, refused or unreadable answer", async () => {
    for (const reply of [
      openAiReply(null),
      openAiReply("  "),
      Response.json({}),
      new Response("<html>"),
    ]) {
      mocks.fetch.mockResolvedValue(reply);
      expect(await send()).toEqual({ status: "no-answer" });
    }
    mocks.fetch.mockResolvedValue(anthropicReply([], "refusal"));
    expect(await send({ provider: "anthropic" })).toEqual({ status: "no-answer" });
  });

  it("marks an answer that hit the length limit", async () => {
    mocks.fetch.mockResolvedValue(openAiReply("途中", "length"));
    expect(await send()).toMatchObject({ status: "ok", cutOff: true });
    mocks.fetch.mockResolvedValue(anthropicReply([{ type: "text", text: "途中" }], "max_tokens"));
    expect(await send({ provider: "anthropic" })).toMatchObject({ status: "ok", cutOff: true });
  });

  it("reports a cancelled request", async () => {
    const abort = new AbortController();
    mocks.fetch.mockImplementation(async () => {
      abort.abort();
      throw new Error("Request cancelled");
    });
    expect(await send({}, abort.signal)).toEqual({ status: "cancelled" });
    expect(mocks.fetch.mock.calls[0][1].signal).toBe(abort.signal);
  });
});

describe("the trial with NVIDIA's free API", () => {
  const named = { AIDESKBOT_TRIAL_NVIDIA_MODEL: "vendor/model-n", NVIDIA_API_KEY: " nv-key " };

  it("is offered by a development build that was started with a model and a key", async () => {
    vi.stubEnv("NODE_ENV", "development");
    mocks.env = named;

    expect(await nvidiaTrialPreset()).toEqual({
      provider: "nvidia",
      name: "NVIDIA（試験用）",
      host: "integrate.api.nvidia.com",
      model: "vendor/model-n",
      apiKey: "nv-key",
    });
  });

  it.each([
    ["a build that is not for development", "production", named],
    ["no model", "development", { ...named, AIDESKBOT_TRIAL_NVIDIA_MODEL: "" }],
    ["no key", "development", { ...named, NVIDIA_API_KEY: " " }],
  ])("is not offered with %s", async (_name, mode, env) => {
    vi.stubEnv("NODE_ENV", mode);
    mocks.env = env;

    expect(await nvidiaTrialPreset()).toBeNull();
  });

  it("cannot be chosen through a saved preset", () => {
    expect(suggestionPreset([preset({ provider: "nvidia" })])).toBeNull();
  });

  it("sends NVIDIA the instructions and the evidence and nothing else", async () => {
    vi.stubEnv("NODE_ENV", "development");
    mocks.env = named;
    mocks.fetch.mockResolvedValue(openAiReply("案"));

    const answer = await requestSuggestions(
      (await nvidiaTrialPreset())!,
      text,
      new AbortController().signal,
    );

    expect(answer).toEqual({ status: "ok", text: "案", cutOff: false });
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = mocks.fetch.mock.calls[0];
    expect(url).toBe("https://integrate.api.nvidia.com/v1/chat/completions");
    expect(init.headers).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer nv-key",
    });
    expect(JSON.parse(init.body)).toEqual({
      model: "vendor/model-n",
      max_tokens: 16000,
      messages: [
        { role: "system", content: "固定の指示" },
        { role: "user", content: "根拠の本文" },
      ],
    });
  });
});
