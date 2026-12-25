import { beforeEach, describe, expect, it, vi } from "vitest";

const disk = vi.hoisted(() => ({ files: new Map<string, string>(), slowWrites: 0 }));

vi.mock("@tauri-apps/api/path", () => ({
  join: async (...parts: string[]) => parts.join("/"),
}));
vi.mock("@/lib/app-data-dir", () => ({ getAppDataDir: async () => "/data" }));
vi.mock("@tauri-apps/plugin-fs", () => ({
  exists: async (path: string) =>
    [...disk.files.keys()].some((file) => file === path || file.startsWith(`${path}/`)),
  mkdir: async () => undefined,
  readDir: async (dir: string) =>
    [...disk.files.keys()]
      .filter((file) => file.startsWith(`${dir}/`))
      .map((file) => ({ name: file.slice(dir.length + 1) })),
  readTextFile: async (path: string) => {
    const text = disk.files.get(path);
    if (text === undefined) throw new Error(`missing ${path}`);
    return text;
  },
  writeTextFile: async (path: string, text: string) => {
    if (disk.slowWrites-- > 0) await new Promise((resolve) => setTimeout(resolve, 20));
    disk.files.set(path, text);
  },
  rename: async (from: string, to: string) => {
    disk.files.set(to, disk.files.get(from)!);
    disk.files.delete(from);
  },
  remove: async (path: string) => {
    if (!disk.files.delete(path)) throw new Error(`missing ${path}`);
  },
}));

import {
  deleteSuggestion,
  loadSuggestions,
  newSavedSuggestion,
  saveSuggestion,
  splitAnswer,
} from "../saved-suggestions";

const preset = { name: "OpenAI", model: "model-x" };
const at = (time: string) => new Date(`2026-12-25T${time}+09:00`);

beforeEach(() => {
  disk.files.clear();
  disk.slowWrites = 0;
});

describe("splitting an answer into proposals", () => {
  it("starts a proposal at every line that names one", () => {
    const text = [
      "記録から2件の案を出します。",
      "",
      "案1",
      "名前：経費の二重入力をなくす",
      "根拠：14:05 の経費申請フォーム",
      "",
      "案2",
      "名前：売上の転記を簡単にする",
    ].join("\n");

    expect(splitAnswer(text)).toEqual({
      preface: "記録から2件の案を出します。",
      proposals: [
        "名前：経費の二重入力をなくす\n根拠：14:05 の経費申請フォーム",
        "名前：売上の転記を簡単にする",
      ],
    });
  });

  it.each([
    ["案1：転記をなくす", "転記をなくす"],
    ["【案１】 転記をなくす", "転記をなくす"],
    ["**案1**\n転記をなくす", "転記をなくす"],
    ["  案 1.  転記をなくす", "転記をなくす"],
  ])("reads the marker %j", (text, proposal) => {
    expect(splitAnswer(text)).toEqual({ preface: "", proposals: [proposal] });
  });

  it("keeps an answer without markers as one proposal", () => {
    const text = "根拠が足りません。\n\n1. 記録は3件でした。\n2. 転記は見つかりませんでした。";

    expect(splitAnswer(text)).toEqual({ preface: "", proposals: [text] });
  });

  it("does not split at a sentence that only begins with a proposal's name", () => {
    const text = "案1\n転記をなくす\n案1と同じ台帳を使います。";

    expect(splitAnswer(text).proposals).toEqual(["転記をなくす\n案1と同じ台帳を使います。"]);
  });
});

describe("keeping answers on this computer", () => {
  it("writes one file per answer into the data folder and reads it back", async () => {
    const saved = newSavedSuggestion(
      { text: "案1\n転記をなくす\n案2\n確認を減らす", cutOff: false },
      preset,
      at("10:00:00"),
    );
    await saveSuggestion(saved);

    expect([...disk.files.keys()]).toEqual([`/data/suggestions/${saved.id}.json`]);
    expect(await loadSuggestions()).toEqual({
      unreadable: 0,
      saved: [
        {
          id: saved.id,
          receivedAt: at("10:00:00").toISOString(),
          provider: "OpenAI",
          model: "model-x",
          cutOff: false,
          preface: "",
          proposals: [
            { text: "転記をなくす", decision: null },
            { text: "確認を減らす", decision: null },
          ],
        },
      ],
    });
  });

  it("lists the newest answer first", async () => {
    const older = newSavedSuggestion({ text: "古い案", cutOff: false }, preset, at("09:00:00"));
    const newer = newSavedSuggestion({ text: "新しい案", cutOff: false }, preset, at("11:00:00"));
    await saveSuggestion(older);
    await saveSuggestion(newer);

    const { saved } = await loadSuggestions();

    expect(saved.map(({ id }) => id)).toEqual([newer.id, older.id]);
  });

  it("keeps a decision that is saved again", async () => {
    const saved = newSavedSuggestion({ text: "案1\n転記をなくす", cutOff: false }, preset, at("10:00:00"));
    await saveSuggestion(saved);
    await saveSuggestion({ ...saved, proposals: [{ text: "転記をなくす", decision: "do" }] });

    const { saved: [again] } = await loadSuggestions();

    expect(again.proposals).toEqual([{ text: "転記をなくす", decision: "do" }]);
    expect(disk.files.size).toBe(1);
  });

  it("finishes one save before the next, so that the last choice is the one kept", async () => {
    const saved = newSavedSuggestion({ text: "案1\n転記をなくす", cutOff: false }, preset, at("10:00:00"));
    const chosen = (decision: "do" | "skip") => ({
      ...saved,
      proposals: [{ text: "転記をなくす", decision }],
    });
    disk.slowWrites = 1;

    await Promise.all([saveSuggestion(chosen("do")), saveSuggestion(chosen("skip"))]);

    const { saved: [kept] } = await loadSuggestions();
    expect(kept.proposals[0].decision).toBe("skip");
  });

  it("still saves after a save that failed", async () => {
    const saved = newSavedSuggestion({ text: "案", cutOff: false }, preset, at("10:00:00"));

    await expect(saveSuggestion({ ...saved, id: "no/such" })).rejects.toThrow();
    await saveSuggestion(saved);

    expect((await loadSuggestions()).saved).toHaveLength(1);
  });

  it("deletes the file of an answer", async () => {
    const saved = newSavedSuggestion({ text: "案1\n転記をなくす", cutOff: false }, preset, at("10:00:00"));
    await saveSuggestion(saved);

    await deleteSuggestion(saved.id);

    expect(disk.files.size).toBe(0);
    expect(await loadSuggestions()).toEqual({ saved: [], unreadable: 0 });
  });

  it("counts a file that cannot be read and still lists the others", async () => {
    const saved = newSavedSuggestion({ text: "読める案", cutOff: false }, preset, at("10:00:00"));
    await saveSuggestion(saved);
    disk.files.set("/data/suggestions/broken.json", "{");
    disk.files.set("/data/suggestions/other.json", JSON.stringify({ proposals: "x" }));
    disk.files.set("/data/suggestions/left-over.json.123.tmp", "{");

    const { saved: list, unreadable } = await loadSuggestions();

    expect(list.map(({ id }) => id)).toEqual([saved.id]);
    expect(unreadable).toBe(2);
  });

  it("is empty before anything was saved", async () => {
    expect(await loadSuggestions()).toEqual({ saved: [], unreadable: 0 });
  });

  it("uses the file name as the id, so that a changed file cannot point elsewhere", async () => {
    const saved = newSavedSuggestion({ text: "案", cutOff: false }, preset, at("10:00:00"));
    disk.files.set(
      `/data/suggestions/${saved.id}.json`,
      JSON.stringify({ ...saved, id: "../../store" }),
    );

    const { saved: [read] } = await loadSuggestions();

    expect(read.id).toBe(saved.id);
    await expect(deleteSuggestion("../../store")).rejects.toThrow();
    await expect(saveSuggestion({ ...saved, id: "../../store" })).rejects.toThrow();
  });
});
