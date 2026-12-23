/**
 * The local server of the app itself: notices, app icons and installed apps.
 * It asks for the same key as the recording API.
 */

import { invoke } from "@tauri-apps/api/core";
import { appendAuthToken, localFetch } from "@/lib/api";

let port = 11735;

const portLoaded = (async () => {
  try {
    port = (await invoke<{ port: number }>("get_app_server_config")).port || port;
  } catch {
    // Not in the app (tests, build): the default port.
  }
})();

export async function appServerFetch(path: string, init?: RequestInit): Promise<Response> {
  await portLoaded;
  return localFetch(`http://localhost:${port}${path}`, init);
}

export function appIconUrl(appName: string): string {
  return appendAuthToken(`http://localhost:${port}/app-icon?name=${encodeURIComponent(appName)}`);
}
