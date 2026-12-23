import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const commands = vi.hoisted(() => ({
  checkScreenRecordingPermission: vi.fn(async () => "granted"),
  checkMicrophonePermission: vi.fn(async () => "denied"),
  checkAccessibilityPermissionCmd: vi.fn(async () => "granted"),
  checkBrowsersAutomationPermission: vi.fn(async () => false),
  getInstalledBrowsers: vi.fn(async () => []),
  requestPermission: vi.fn(async () => undefined),
}));
vi.mock("@/lib/utils/tauri", () => ({ commands }));
vi.mock("@/lib/utils/permission-flow", () => ({ requestPermissionWithFlow: vi.fn() }));
vi.mock("@/lib/hooks/use-platform", () => ({
  usePlatform: () => ({ isMac: true, isLoading: false }),
}));
vi.mock("@/lib/analytics", () => ({ default: { capture: vi.fn() } }));

import PermissionsStep from "./permissions-step";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("moves on without asking for the microphone", async () => {
  const next = vi.fn();
  render(<PermissionsStep handleNextSlide={next} />);
  // Each step lets React arm the next timer before time moves on.
  for (let step = 0; step < 4; step++) {
    await act(async () => void (await vi.advanceTimersByTimeAsync(500)));
  }

  expect(screen.queryByText("発言内容をキャプチャ")).toBeNull();
  expect(commands.checkMicrophonePermission).not.toHaveBeenCalled();
  expect(next).toHaveBeenCalledTimes(1);
});
