import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

// R3: the legacy product name written as "ScreenPipe" must not survive in
// user-visible UI sources. The external service is spelled "Screenpipe
// Cloud" (lowercase p) and internal identifiers use other casings, so the
// exact-case string "ScreenPipe" has no legitimate occurrence in display
// copy — including inside otherwise-Japanese sentences, which the English
// guard cannot flag.

const ROOT = path.resolve(__dirname, "../..");
const SCAN_DIRS = ["components", "app", "lib"];
const EXTENSIONS = new Set([".ts", ".tsx"]);
const SKIP_PARTS = ["__tests__", ".test.", "node_modules", "generated"];

function collectFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_PARTS.includes(entry.name)) out.push(...collectFiles(full));
    } else if (EXTENSIONS.has(path.extname(entry.name)) && !SKIP_PARTS.some((p) => entry.name.includes(p))) {
      out.push(full);
    }
  }
  return out;
}

describe("legacy product name scan", () => {
  it('no UI source contains the exact-case legacy name "ScreenPipe"', () => {
    const offenders: string[] = [];
    for (const dir of SCAN_DIRS) {
      for (const file of collectFiles(path.join(ROOT, dir))) {
        const text = fs.readFileSync(file, "utf8");
        const lines = text.split("\n");
        lines.forEach((line, i) => {
          if (line.includes("ScreenPipe")) {
            offenders.push(`${path.relative(ROOT, file)}:${i + 1}: ${line.trim()}`);
          }
        });
      }
    }
    expect(offenders).toEqual([]);
  });
});
