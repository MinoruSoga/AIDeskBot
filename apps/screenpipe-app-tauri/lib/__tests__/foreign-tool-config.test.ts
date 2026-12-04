/**
 * AIDeskBot never writes the configuration of other tools on this machine.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const APP_ROOT = join(__dirname, "..", "..");

const FOREIGN_DIRS = [
  "$HOME/.claude",
  "$HOME/.codex",
  "$HOME/.cursor",
  "$HOME/.pi",
  "$HOME/Library/Application Support/Claude",
  "$APPDATA/Claude",
  "$HOME/AppData/Roaming/Claude",
  "$HOME/AppData/Local/Packages/Claude_pzs8sxrjxfjjc/LocalCache/Roaming/Claude",
];

type ScopeEntry = { path: string };
type Permission = string | { identifier: string; allow?: ScopeEntry[]; deny?: ScopeEntry[] };

function fsScope(kind: "allow" | "deny"): string[] {
  const capability = JSON.parse(
    readFileSync(join(APP_ROOT, "src-tauri", "capabilities", "main.json"), "utf8"),
  ) as { permissions: Permission[] };
  return capability.permissions.flatMap((permission) =>
    typeof permission !== "string" && permission.identifier === "fs:scope"
      ? (permission[kind] ?? []).map((entry) => entry.path)
      : [],
  );
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "__tests__" || name === "node_modules") return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("other tools' configuration", () => {
  it("is denied to the webview file system scope", () => {
    const deny = fsScope("deny");
    const expected = [
      ...FOREIGN_DIRS.flatMap((dir) => [dir, `${dir}/**`]),
      "$HOME/.claude.json",
    ];
    expect(expected.filter((path) => !deny.includes(path))).toEqual([]);
  });

  it("is never explicitly allowed", () => {
    const allowed = fsScope("allow").filter((path) =>
      FOREIGN_DIRS.some((dir) => path === dir || path.startsWith(`${dir}/`)),
    );
    expect(allowed).toEqual([]);
  });

  it("has no writer or remote MCP package left in the UI sources", () => {
    const forbidden =
      /claude_desktop_config|(["'`]|~\/)\.(cursor|codex)(["'`/])|screenpipe-mcp@latest|hermes skills install/;
    const offenders = ["app", "components", "lib"]
      .flatMap((dir) => sources(join(APP_ROOT, dir)))
      .filter((path) => forbidden.test(readFileSync(path, "utf8")))
      .map((path) => relative(APP_ROOT, path));
    expect(offenders).toEqual([]);
  });
});
