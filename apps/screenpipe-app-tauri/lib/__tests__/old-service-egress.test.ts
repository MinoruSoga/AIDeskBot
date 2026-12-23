/**
 * Captured text, images and saved accounts must not reach the old service.
 * This fails if any of the removed paths comes back.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const APP_ROOT = join(__dirname, "..", "..");
const REPO_ROOT = join(APP_ROOT, "..", "..");

function sources(dir: string, pattern: RegExp): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (["node_modules", "target", "__tests__", "examples", "tests"].includes(name)) return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path, pattern);
    return pattern.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

function callers(paths: string[], pattern: RegExp): string[] {
  return paths
    .filter((path) => pattern.test(readFileSync(path, "utf8")))
    .map((path) => relative(REPO_ROOT, path));
}

const rust = [join(REPO_ROOT, "crates"), join(APP_ROOT, "src-tauri", "src")].flatMap((dir) =>
  sources(dir, /\.rs$/),
);
const ui = ["app", "components", "lib"].flatMap((dir) => sources(join(APP_ROOT, dir), /\.tsx?$/));

describe("old service", () => {
  it("receives no text or image for masking", () => {
    expect(
      callers(rust, /Tinfoil(Image)?Redactor|privacy_filter::/),
    ).toEqual([]);
    expect(callers(ui, /["']tinfoil["']/)).toEqual([]);
  });

  it("does not decide whether recording may start", () => {
    expect(callers(rust, /app_entitled_or_dev|require_app_entitlement/)).toEqual([]);
    expect(callers(ui, /<AppEntitlementGate|<AuthGuard|installAuthInterceptor\(/)).toEqual([]);
  });

  it("is not contacted by startup jobs", () => {
    expect(callers(rust, /auto_start_sync|auto_start_archive|EnhancedAIConfig/)).toEqual([]);
    // Sent recent app names and window titles every 30 s when its setting was saved as on.
    expect(callers(rust, /start_workflow_classifier/)).toEqual([]);
    expect(
      callers([join(APP_ROOT, "src-tauri", "src", "main.rs")], /auto_start_retention/),
    ).toHaveLength(1);
  });
});
