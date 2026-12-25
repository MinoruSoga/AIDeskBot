/**
 * The only tools of the chat agent: they read the records through the local
 * API and nothing else on the machine.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import register, { MAX_ANSWER_CHARS } from "../../src-tauri/assets/extensions/deskrefit-records";

type Tool = {
  name: string;
  parameters: { required?: string[]; properties: Record<string, unknown> };
  execute: (
    id: string,
    params: Record<string, unknown>,
    signal?: AbortSignal,
  ) => Promise<{ content: { type: string; text: string }[] }>;
};

function tools(): Record<string, Tool> {
  const registered: Record<string, Tool> = {};
  register({ registerTool: (tool: Tool) => void (registered[tool.name] = tool) });
  return registered;
}

const answer = (body: unknown, status = 200) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
const text = async (run: ReturnType<Tool["execute"]>) => (await run).content[0].text;

describe("the records extension", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("SCREENPIPE_LOCAL_API_URL", "http://localhost:3430/");
    vi.stubEnv("SCREENPIPE_LOCAL_API_KEY", "local-key");
  });
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("offers two tools and no other", () => {
    expect(Object.keys(tools()).sort()).toEqual(["activity_summary", "search_records"]);
  });

  it("always asks for a start of the time range", () => {
    for (const tool of Object.values(tools())) {
      expect(tool.parameters.required).toContain("start_time");
    }
  });

  it("searches the local API with the key and a bounded number of results", async () => {
    fetchMock.mockResolvedValue(answer({ data: [], pagination: { total: 0 } }));

    await tools().search_records.execute("1", {
      start_time: "2h ago",
      q: "請求書",
      app_name: "freee",
      limit: 500,
    });

    const [url, init] = fetchMock.mock.calls[0];
    const asked = new URL(url);
    expect(asked.origin + asked.pathname).toBe("http://localhost:3430/search");
    expect(Object.fromEntries(asked.searchParams)).toMatchObject({
      start_time: "2h ago",
      q: "請求書",
      app_name: "freee",
      limit: "20",
      content_type: "all",
    });
    expect(init.method ?? "GET").toBe("GET");
    expect(init.headers.Authorization).toBe("Bearer local-key");
  });

  it("hands over the time, the app, the window and the text of each record", async () => {
    fetchMock.mockResolvedValue(
      answer({
        data: [
          {
            type: "OCR",
            content: {
              frame_id: 7,
              text: "請求番号 A-100",
              timestamp: "2026-12-25T01:00:00Z",
              app_name: "freee",
              window_name: "取引の登録",
              file_path: "/Users/someone/.aideskbot/data/x.jpg",
            },
          },
        ],
        pagination: { total: 31 },
      }),
    );

    const out = JSON.parse(await text(tools().search_records.execute("1", { start_time: "1h ago" })));

    expect(out).toEqual({
      total: 31,
      records: [
        {
          time: "2026-12-25T01:00:00Z",
          app: "freee",
          window: "取引の登録",
          frame_id: 7,
          text: "請求番号 A-100",
        },
      ],
    });
  });

  it("cuts a long answer", async () => {
    const long = "あ".repeat(5_000);
    fetchMock.mockResolvedValue(
      answer({
        data: Array.from({ length: 20 }, (_, i) => ({
          type: "OCR",
          content: { frame_id: i, text: long, timestamp: "t", app_name: "a" },
        })),
        pagination: { total: 20 },
      }),
    );

    const out = await text(tools().search_records.execute("1", { start_time: "1h ago" }));

    expect(out.length).toBeLessThanOrEqual(MAX_ANSWER_CHARS);
  });

  it("summarizes a range through the local API", async () => {
    fetchMock.mockResolvedValue(answer({ data_status: "ok", apps: [] }));

    const out = await text(
      tools().activity_summary.execute("1", { start_time: "2026-12-25T00:00:00Z", end_time: "now" }),
    );

    const asked = new URL(fetchMock.mock.calls[0][0]);
    expect(asked.pathname).toBe("/activity-summary");
    expect(asked.searchParams.get("end_time")).toBe("now");
    expect(JSON.parse(out)).toEqual({ data_status: "ok", apps: [] });
  });

  it("asks the engine to mask the answer of both tools, whatever the model passes", async () => {
    fetchMock.mockImplementation(async () => answer({ data: [], pagination: { total: 0 } }));

    await tools().search_records.execute("1", { start_time: "1h ago", filter_pii: false });
    await tools().activity_summary.execute("2", { start_time: "1h ago", filter_pii: "false" });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [url] of fetchMock.mock.calls) {
      expect(new URL(url).searchParams.getAll("filter_pii")).toEqual(["true"]);
    }
  });

  it("lets the engine mask the whole text of a record, and cuts it afterwards", async () => {
    fetchMock.mockResolvedValue(
      answer({
        data: [{ type: "OCR", content: { frame_id: 1, text: "あ".repeat(700), timestamp: "t" } }],
        pagination: { total: 1 },
      }),
    );

    const out = JSON.parse(await text(tools().search_records.execute("1", { start_time: "1h ago" })));

    // The engine cuts a text before it masks it, so the cut is made here.
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.has("max_content_length")).toBe(false);
    expect(out.records[0].text).toHaveLength(600);
  });

  it("says that the records could not be read, without the body of the error", async () => {
    fetchMock.mockResolvedValue(answer("secret detail", 403));

    const out = await text(tools().search_records.execute("1", { start_time: "1h ago" }));

    expect(out).toContain("403");
    expect(out).not.toContain("secret detail");
  });

  it("asks no other machine", async () => {
    vi.stubEnv("SCREENPIPE_LOCAL_API_URL", "https://example.com");

    const out = await text(tools().search_records.execute("1", { start_time: "1h ago" }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(out).toMatch(/local API/);
  });
});
