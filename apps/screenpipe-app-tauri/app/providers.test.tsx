import React from "react";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  stopScreenpipe: vi.fn(async () => {}),
  setCloudToken: vi.fn(async () => {}),
  loadUser: vi.fn(async () => {}),
}));
const passthrough = vi.hoisted(() => ({ children }: { children?: React.ReactNode }) => children);

vi.mock("nuqs/adapters/next/app", () => ({ NuqsAdapter: passthrough }));
vi.mock("@/lib/hooks/use-changelog-dialog", () => ({ ChangelogDialogProvider: passthrough }));
vi.mock("@/lib/hooks/use-permission-monitor", () => ({ PermissionMonitorProvider: passthrough }));
vi.mock("@/components/theme-provider", () => ({ ThemeProvider: passthrough }));
vi.mock("@/components/update-banner", () => ({ useUpdateListener: () => {} }));
vi.mock("@/components/deeplink-handler", () => ({ DeeplinkHandler: () => null }));
vi.mock("@tauri-apps/plugin-shell", () => ({ open: async () => {} }));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ label: "home" }) }));
vi.mock("@/lib/hooks/use-settings", () => ({
  SettingsProvider: passthrough,
  useSettings: () => ({
    settings: { user: null },
    isSettingsLoaded: true,
    loadUser: mocks.loadUser,
    updateSettings: async () => {},
  }),
}));
vi.mock("@/lib/utils/tauri", () => ({
  commands: {
    stopScreenpipe: mocks.stopScreenpipe,
    setCloudToken: mocks.setCloudToken,
    writeBrowserLogs: async () => {},
  },
}));

import { Providers } from "./providers";

beforeEach(() => {
  // The conditions of a distribution build: no development or e2e bypass.
  vi.stubEnv("TAURI_ENV_DEBUG", "false");
  vi.stubEnv("NEXT_PUBLIC_SCREENPIPE_DEV_BILLING_BYPASS", "false");
  vi.stubEnv("NEXT_PUBLIC_SCREENPIPE_E2E", "false");
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("shows the app without an account and never stops recording", async () => {
  render(
    <Providers>
      <div data-testid="app">app</div>
    </Providers>,
  );
  await act(() => vi.advanceTimersByTimeAsync(11 * 60 * 1000));

  expect(screen.getByTestId("app")).toBeInTheDocument();
  expect(mocks.stopScreenpipe).not.toHaveBeenCalled();
  expect(mocks.loadUser).not.toHaveBeenCalled();
});
