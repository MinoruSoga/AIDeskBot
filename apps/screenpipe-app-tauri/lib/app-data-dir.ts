import { homeDir, join } from "@tauri-apps/api/path";
import { commands } from "@/lib/utils/tauri";

const APP_DATA_DIR_NAME = ".aideskbot";
/** Data dir of the official screenpipe app. AIDeskBot must never use it. */
const OFFICIAL_DATA_DIR_NAME = ".screenpipe";

async function readDataDirOverride(): Promise<string> {
  try {
    const value = await commands.getEnv("SCREENPIPE_DATA_DIR");
    return typeof value === "string" ? value.replace(/[\\/]+$/, "") : "";
  } catch {
    return "";
  }
}

function isSameOrInside(path: string, dir: string): boolean {
  const normalize = (value: string) =>
    value.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  const child = normalize(path);
  const parent = normalize(dir);
  return child === parent || child.startsWith(`${parent}/`);
}

/**
 * AIDeskBot data directory. Mirrors `default_screenpipe_data_dir()` in
 * `crates/screenpipe-core/src/paths.rs`: `SCREENPIPE_DATA_DIR` when set and not
 * pointing into the official app's directory, otherwise `~/.aideskbot`.
 */
export async function getAppDataDir(): Promise<string> {
  const home = await homeDir();
  const override = await readDataDirOverride();
  if (override) {
    const official = await join(home, OFFICIAL_DATA_DIR_NAME);
    if (!isSameOrInside(override, official)) return override;
  }
  return join(home, APP_DATA_DIR_NAME);
}
