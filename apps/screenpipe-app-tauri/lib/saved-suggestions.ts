import { join } from "@tauri-apps/api/path";
import {
  exists,
  mkdir,
  readDir,
  readTextFile,
  remove,
  rename,
  writeTextFile,
} from "@tauri-apps/plugin-fs";
import { getAppDataDir } from "@/lib/app-data-dir";

export type SuggestionDecision = "do" | "skip";

export interface SavedProposal {
  text: string;
  /** Null until the user has chosen. */
  decision: SuggestionDecision | null;
}

/** One answer of the AI, kept on this computer. */
export interface SavedSuggestion {
  /** Also the name of the file. */
  id: string;
  receivedAt: string;
  provider: string;
  model: string;
  cutOff: boolean;
  /** What the AI wrote before the first proposal. */
  preface: string;
  proposals: SavedProposal[];
}

/** A line such as 「案1」, which the instructions ask for at the start of a proposal. */
const MARKER = /^[\s#*]*[【\[(（]?案\s*[0-9０-９]{1,2}(?:[】\])）:：.．、*]|\s|$)[\s:：.．、*】\])）]*/;

/** An answer without such lines is kept whole, as one proposal. */
export function splitAnswer(text: string): { preface: string; proposals: string[] } {
  const parts: string[][] = [[]];
  for (const line of text.split("\n")) {
    const marker = MARKER.exec(line);
    if (marker) parts.push([line.slice(marker[0].length)]);
    else parts[parts.length - 1].push(line);
  }
  const [preface, ...proposals] = parts.map((lines) => lines.join("\n").trim());
  const written = proposals.filter(Boolean);
  return written.length > 0
    ? { preface, proposals: written }
    : { preface: "", proposals: [text.trim()] };
}

export function newSavedSuggestion(
  answer: { text: string; cutOff: boolean },
  preset: { name: string; model: string },
  now: Date = new Date(),
): SavedSuggestion {
  const receivedAt = now.toISOString();
  const { preface, proposals } = splitAnswer(answer.text);
  return {
    id: receivedAt.replace(/[:.]/g, "-"),
    receivedAt,
    provider: preset.name,
    model: preset.model,
    cutOff: answer.cutOff,
    preface,
    proposals: proposals.map((text) => ({ text, decision: null })),
  };
}

const suggestionsDir = async () => join(await getAppDataDir(), "suggestions");

/** The id becomes a file name, so it must not lead out of the folder. */
async function fileOf(id: string): Promise<string> {
  if (!/^[\w-]+$/.test(id)) throw new Error("not the id of a saved suggestion");
  return join(await suggestionsDir(), `${id}.json`);
}

function isSaved(value: any): value is SavedSuggestion {
  return (
    typeof value?.receivedAt === "string" &&
    typeof value.provider === "string" &&
    typeof value.model === "string" &&
    typeof value.preface === "string" &&
    Array.isArray(value.proposals) &&
    value.proposals.every(
      (proposal: any) =>
        typeof proposal?.text === "string" && [null, "do", "skip"].includes(proposal.decision),
    )
  );
}

let lastChange: Promise<unknown> = Promise.resolve();

/** One change at a time: two saves of an answer must not overtake each other. */
function inTurn<T>(change: () => Promise<T>): Promise<T> {
  const done = lastChange.then(change);
  lastChange = done.catch(() => undefined);
  return done;
}

/** Writes beside the file and swaps it in, so that a crash cannot leave half an answer. */
export function saveSuggestion(saved: SavedSuggestion): Promise<void> {
  return inTurn(async () => {
    const path = await fileOf(saved.id);
    const dir = await suggestionsDir();
    if (!(await exists(dir))) await mkdir(dir, { recursive: true });
    const draft = `${path}.${Date.now()}.${Math.random().toString(36).slice(2, 10)}.tmp`;
    await writeTextFile(draft, JSON.stringify(saved, null, 2));
    try {
      await rename(draft, path);
    } catch (error) {
      await remove(draft).catch(() => undefined);
      throw error;
    }
  });
}

/** The newest answer first. A file that cannot be read is counted, not shown. */
export async function loadSuggestions(): Promise<{ saved: SavedSuggestion[]; unreadable: number }> {
  const dir = await suggestionsDir();
  if (!(await exists(dir))) return { saved: [], unreadable: 0 };
  const names = (await readDir(dir)).map(({ name }) => name).filter((name) => name.endsWith(".json"));
  const saved: SavedSuggestion[] = [];
  for (const name of names) {
    try {
      const value = JSON.parse(await readTextFile(await join(dir, name)));
      if (isSaved(value)) saved.push({ ...value, id: name.slice(0, -".json".length) });
    } catch {
      // Counted below.
    }
  }
  return {
    saved: saved.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
    unreadable: names.length - saved.length,
  };
}

export function deleteSuggestion(id: string): Promise<void> {
  return inTurn(async () => remove(await fileOf(id)));
}
