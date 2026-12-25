/**
 * The tools of the DeskRefit chat. pi is started without its own tools (shell,
 * files), so these two are all the model can do: read the recorded screens
 * through the local API of this machine. What they hand to the model is
 * masked by the engine first.
 *
 * The parameters are plain JSON Schema, so the file imports nothing.
 */

/** Characters of text handed to the model for one tool call. */
export const MAX_ANSWER_CHARS = 12_000;
const MAX_RESULTS = 20;
const DEFAULT_RESULTS = 10;
const MAX_TEXT_CHARS = 600;

type Answer = { content: { type: "text"; text: string }[] };
type Tool = {
  name: string;
  label: string;
  description: string;
  parameters: unknown;
  execute: (id: string, params: Record<string, unknown>, signal?: AbortSignal) => Promise<Answer>;
};
type Pi = { registerTool: (tool: Tool) => void };

const say = (text: string): Answer => ({
  content: [{ type: "text", text: text.slice(0, MAX_ANSWER_CHARS) }],
});

/** The local API, or null when the address is not one of this machine. */
function localApi(): { base: string; key: string } | null {
  try {
    const url = new URL(process.env.SCREENPIPE_LOCAL_API_URL ?? "");
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol !== "http:" || !local) return null;
    return { base: url.origin, key: process.env.SCREENPIPE_LOCAL_API_KEY ?? "" };
  } catch {
    return null;
  }
}

async function read(
  path: string,
  query: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<{ body: unknown } | { failure: string }> {
  const api = localApi();
  if (!api) return { failure: "The local API of DeskRefit is not available." };
  const url = new URL(path, api.base);
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(name, String(value));
    }
  }
  // Every answer goes on to an AI provider, so the engine masks what its
  // rules recognize (addresses of people, phone numbers, card numbers, keys).
  url.searchParams.set("filter_pii", "true");
  try {
    const response = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${api.key}` },
      signal,
    });
    if (!response.ok) {
      return { failure: `The records could not be read (HTTP ${response.status}).` };
    }
    return { body: await response.json() };
  } catch {
    return { failure: "The records could not be read: the local API did not answer." };
  }
}

const text = (value: unknown) => (typeof value === "string" ? value : undefined);
const count = (value: unknown, fallback: number, max: number) => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : fallback;
};

function record(item: unknown) {
  const content = ((item as { content?: unknown })?.content ?? {}) as Record<string, unknown>;
  return {
    time: text(content.timestamp),
    app: text(content.app_name),
    window: text(content.window_name),
    url: text(content.browser_url),
    frame_id: content.frame_id ?? content.id,
    text: (text(content.text) ?? "").slice(0, MAX_TEXT_CHARS),
  };
}

/** The records as JSON, dropping from the end until the answer fits. */
function fitted(total: unknown, records: ReturnType<typeof record>[]): string {
  for (let kept = records.length; kept >= 0; kept--) {
    const out = JSON.stringify({ total, records: records.slice(0, kept) });
    if (out.length <= MAX_ANSWER_CHARS) return out;
  }
  return JSON.stringify({ total, records: [] });
}

const range = {
  start_time: {
    type: "string",
    description:
      'Start of the time range: ISO 8601, or relative such as "30m ago", "2h ago", "1d ago".',
  },
  end_time: {
    type: "string",
    description: 'End of the time range, in the same forms. Default: "now".',
  },
  app_name: { type: "string", description: "Only this app. Matches a part of the name." },
};

export default function (pi: Pi) {
  pi.registerTool({
    name: "search_records",
    label: "記録を検索",
    description:
      "Search the text of the screens that DeskRefit recorded on this PC. Returns the time, app, window and text of each record, newest first. Leave out q to list what was recorded in the range.",
    parameters: {
      type: "object",
      properties: {
        ...range,
        q: { type: "string", description: "Words that were on the screen. Not an app name." },
        window_name: { type: "string", description: "Only windows whose title contains this." },
        limit: {
          type: "number",
          description: `Records to return, at most ${MAX_RESULTS}. Default ${DEFAULT_RESULTS}.`,
        },
        offset: { type: "number", description: "Records to skip, for the next page." },
      },
      required: ["start_time"],
    },
    async execute(_id, params, signal) {
      const result = await read(
        "/search",
        {
          content_type: "all",
          start_time: params.start_time,
          end_time: params.end_time,
          q: params.q,
          app_name: params.app_name,
          window_name: params.window_name,
          limit: count(params.limit, DEFAULT_RESULTS, MAX_RESULTS),
          offset: count(params.offset, 0, Number.MAX_SAFE_INTEGER),
          // No max_content_length: the engine would cut a text before it
          // masks it. record() cuts the masked text instead.
        },
        signal,
      );
      if ("failure" in result) return say(result.failure);
      const body = result.body as { data?: unknown[]; pagination?: { total?: unknown } };
      return say(fitted(body.pagination?.total, (body.data ?? []).map(record)));
    },
  });

  pi.registerTool({
    name: "activity_summary",
    label: "記録の概要",
    description:
      "Summarize what was recorded in a time range: the apps and windows used, how long, and samples of the text. Use it first for questions about time spent or about what was done.",
    parameters: { type: "object", properties: range, required: ["start_time"] },
    async execute(_id, params, signal) {
      const result = await read(
        "/activity-summary",
        {
          start_time: params.start_time,
          end_time: params.end_time ?? "now",
          app_name: params.app_name,
        },
        signal,
      );
      if ("failure" in result) return say(result.failure);
      return say(JSON.stringify(result.body));
    },
  });
}
