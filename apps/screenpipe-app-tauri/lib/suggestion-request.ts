import { fetch } from "@tauri-apps/plugin-http";
import type { SuggestionRequestText } from "@/lib/pipe-suggestions";
import { commands } from "@/lib/utils/tauri";

/** Covers the model's reasoning as well as the answer. */
const MAX_OUTPUT_TOKENS = 16000;

const PROVIDERS = {
  openai: { name: "OpenAI", host: "api.openai.com" },
  anthropic: { name: "Anthropic", host: "api.anthropic.com" },
} as const;

const isProvider = (value: string): value is keyof typeof PROVIDERS => value in PROVIDERS;

/** Not among the providers above: a saved preset cannot choose it. */
const NVIDIA_TRIAL = {
  provider: "nvidia",
  name: "NVIDIA（試験用）",
  host: "integrate.api.nvidia.com",
} as const;

/** The part of a saved preset that matters here. */
interface SavedPreset {
  provider: string;
  model?: string;
  apiKey?: string | null;
  defaultPreset?: boolean;
}

export interface SuggestionPreset {
  provider: keyof typeof PROVIDERS | typeof NVIDIA_TRIAL.provider;
  name: string;
  host: string;
  model: string;
  apiKey: string;
}

export type SuggestionAnswer =
  | { status: "ok"; text: string; cutOff: boolean }
  | { status: "auth-error" | "rate-limited" | "provider-error"; httpStatus: number }
  | { status: "network-error" | "no-answer" | "cancelled" };

/** The AI to ask, or null when no OpenAI or Anthropic key is set up. */
export function suggestionPreset(
  presets: SavedPreset[] | null | undefined,
): SuggestionPreset | null {
  const usable = (presets ?? []).filter(
    ({ provider, model, apiKey }) => isProvider(provider) && model && apiKey?.trim(),
  );
  const chosen = usable.find((preset) => preset.defaultPreset) ?? usable[0];
  if (!chosen?.model || !chosen.apiKey || !isProvider(chosen.provider)) return null;
  return {
    ...PROVIDERS[chosen.provider],
    provider: chosen.provider,
    model: chosen.model,
    apiKey: chosen.apiKey.trim(),
  };
}

/**
 * NVIDIA's free API, for trying a development build on made-up screens. Its
 * terms allow testing only and forbid confidential and personal data, so no
 * other build offers it, and a development build only when it was started with
 * AIDESKBOT_TRIAL_NVIDIA_MODEL and NVIDIA_API_KEY.
 */
export async function nvidiaTrialPreset(): Promise<SuggestionPreset | null> {
  if (process.env.NODE_ENV !== "development") return null;
  const [model, apiKey] = (
    await Promise.all(
      ["AIDESKBOT_TRIAL_NVIDIA_MODEL", "NVIDIA_API_KEY"].map((name) => commands.getEnv(name)),
    )
  ).map((value) => value.trim());
  return model && apiKey ? { ...NVIDIA_TRIAL, model, apiKey } : null;
}

function buildRequest(
  { provider, host, model, apiKey }: SuggestionPreset,
  { instructions, evidence }: SuggestionRequestText,
): { url: string; headers: Record<string, string>; body: object } {
  if (provider === "anthropic") {
    return {
      url: `https://${host}/v1/messages`,
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2026-10-21",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: {
        model,
        max_tokens: MAX_OUTPUT_TOKENS,
        system: instructions,
        messages: [{ role: "user", content: evidence }],
      },
    };
  }
  if (provider === "nvidia") {
    return {
      url: `https://${host}/v1/chat/completions`,
      headers: { Authorization: `Bearer ${apiKey}` },
      body: {
        model,
        max_tokens: MAX_OUTPUT_TOKENS,
        messages: [
          { role: "system", content: instructions },
          { role: "user", content: evidence },
        ],
      },
    };
  }
  return {
    url: `https://${host}/v1/chat/completions`,
    headers: { Authorization: `Bearer ${apiKey}` },
    body: {
      model,
      store: false,
      max_completion_tokens: MAX_OUTPUT_TOKENS,
      messages: [
        { role: "developer", content: instructions },
        { role: "user", content: evidence },
      ],
    },
  };
}

/** Anthropic answers in blocks, and the first one is not always text. */
function readAnswer(provider: SuggestionPreset["provider"], reply: any) {
  if (provider === "anthropic") {
    const blocks: Array<{ type: string; text?: string }> = reply?.content ?? [];
    return {
      text: blocks.flatMap((block) => (block.type === "text" ? [block.text ?? ""] : [])).join(""),
      cutOff: reply?.stop_reason === "max_tokens",
    };
  }
  const choice = reply?.choices?.[0];
  return { text: choice?.message?.content ?? "", cutOff: choice?.finish_reason === "length" };
}

/** Sends the instructions and the masked records, and nothing else. */
export async function requestSuggestions(
  preset: SuggestionPreset,
  text: SuggestionRequestText,
  signal: AbortSignal,
): Promise<SuggestionAnswer> {
  const { url, headers, body } = buildRequest(preset, text);
  let response: Response;
  let raw: string;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal,
    });
    raw = await response.text();
  } catch {
    return { status: signal.aborted ? "cancelled" : "network-error" };
  }

  const httpStatus = response.status;
  if (httpStatus === 401 || httpStatus === 403) return { status: "auth-error", httpStatus };
  if (httpStatus === 429) return { status: "rate-limited", httpStatus };
  if (!response.ok) return { status: "provider-error", httpStatus };

  try {
    const answer = readAnswer(preset.provider, JSON.parse(raw));
    return answer.text.trim() ? { status: "ok", ...answer } : { status: "no-answer" };
  } catch {
    return { status: "no-answer" };
  }
}
