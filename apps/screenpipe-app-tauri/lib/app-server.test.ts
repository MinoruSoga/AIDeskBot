import { afterEach, beforeEach, expect, it, vi } from "vitest";

const config = vi.hoisted(() => ({ key: "a key+1" as string | null, port: 3430, auth_enabled: true }));

vi.mock("@tauri-apps/api/core", () => ({ invoke: async () => ({ port: 11736 }) }));
vi.mock("@/lib/utils/tauri", () => ({ commands: { getLocalApiConfig: async () => ({ ...config }) } }));

const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response("[]"));

beforeEach(() => {
  vi.resetModules();
  config.key = "a key+1";
  config.auth_enabled = true;
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => new Response("[]"));
});

const sentKey = (call: number) =>
  new Headers(fetchMock.mock.calls[call]?.[1]?.headers).get("Authorization");

it("sends the key with every call to the app's own server", async () => {
  const { appServerFetch } = await import("./app-server");
  await appServerFetch("/notifications", { method: "DELETE" });
  expect(fetchMock.mock.calls[0]?.[0]).toBe("http://localhost:11736/notifications");
  expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("DELETE");
  expect(sentKey(0)).toBe("Bearer a key+1");
});

it("asks for the key again when it was not known yet", async () => {
  config.key = null;
  config.auth_enabled = false;
  const { appServerFetch } = await import("./app-server");
  fetchMock.mockImplementationOnce(async () => {
    config.key = "late";
    config.auth_enabled = true;
    return new Response("", { status: 403 });
  });
  const answer = await appServerFetch("/notifications");
  expect(answer.status).toBe(200);
  expect(sentKey(0)).toBeNull();
  expect(sentKey(1)).toBe("Bearer late");
});

it("puts the key into the address of an app icon", async () => {
  const { appIconUrl, appServerFetch } = await import("./app-server");
  await appServerFetch("/installed-apps");
  expect(appIconUrl("Google Chrome")).toBe(
    "http://localhost:11736/app-icon?name=Google%20Chrome&token=a%20key%2B1",
  );
});
