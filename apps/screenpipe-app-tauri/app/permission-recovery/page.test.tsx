import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const commands = vi.hoisted(() => ({
  doPermissionsCheck: vi.fn(),
  getKeychainStatus: vi.fn(async () => ({ status: "ok", data: { state: "unavailable" } })),
  stopScreenpipe: vi.fn(async () => undefined),
  spawnScreenpipe: vi.fn(async () => undefined),
  closeWindow: vi.fn(async () => undefined),
}));
vi.mock("@/lib/utils/tauri", () => ({ commands }));
vi.mock("@/lib/utils/permission-flow", () => ({ requestPermissionWithFlow: vi.fn() }));
vi.mock("@/lib/hooks/use-platform", () => ({ usePlatform: () => ({ isMac: true }) }));
vi.mock("@/lib/analytics", () => ({ default: { capture: vi.fn() } }));

import PermissionRecoveryPage from "./page";

const settle = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

describe("permission recovery", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("finishes and restarts recording while the microphone stays denied", async () => {
    commands.doPermissionsCheck.mockResolvedValue({
      screenRecording: "granted",
      microphone: "denied",
      accessibility: "granted",
    });

    render(<PermissionRecoveryPage />);
    await settle(0);
    expect(screen.queryByText(/マイク/)).toBeNull();
    await settle(1100);

    expect(commands.spawnScreenpipe).toHaveBeenCalledTimes(1);
    expect(commands.closeWindow).toHaveBeenCalledWith("PermissionRecovery");
  });

  it("keeps waiting while screen recording is denied", async () => {
    commands.doPermissionsCheck.mockResolvedValue({
      screenRecording: "denied",
      microphone: "granted",
      accessibility: "granted",
    });

    render(<PermissionRecoveryPage />);
    await settle(1100);

    expect(commands.spawnScreenpipe).not.toHaveBeenCalled();
  });
});
