import { describe, expect, it } from "vitest";
import { formatWorkDuration, getChatDisabledReason } from "../chat-status-copy";

// R2: conditional-branch / indirectly rendered status copy must read as
// Japanese. These tests feed synthetic failure states through the exact
// helpers the UI renders, so they fail while any era of English copy leaks
// through. Recognition needles (the runtime error text being matched) stay
// English on purpose — only the user-facing output is asserted here.

describe("chat status copy", () => {
  it("formats work duration in Japanese", () => {
    expect(formatWorkDuration(0)).toBe("作業完了");
    expect(formatWorkDuration(30_000)).toBe("作業時間 1分未満");
    expect(formatWorkDuration(60_000)).toBe("作業時間 1分");
    expect(formatWorkDuration(5 * 60_000)).toBe("作業時間 5分");
  });

  it("explains disabled chat states in Japanese", () => {
    expect(
      getChatDisabledReason({ hasPresets: false, activePresetId: null, hasValidModel: false, piStarting: false }),
    ).toBe("AI プリセットが設定されていません");
    expect(
      getChatDisabledReason({ hasPresets: true, activePresetId: null, hasValidModel: false, piStarting: false }),
    ).toBe("プリセットが選択されていません");
    expect(
      getChatDisabledReason({ hasPresets: true, activePresetId: "default", hasValidModel: false, piStarting: false }),
    ).toBe("プリセット「default」でモデルが選択されていません");
    expect(
      getChatDisabledReason({ hasPresets: true, activePresetId: "default", hasValidModel: true, piStarting: true }),
    ).toBe("Pi エージェントを起動しています...");
    expect(
      getChatDisabledReason({ hasPresets: true, activePresetId: "default", hasValidModel: true, piStarting: false }),
    ).toBeNull();
  });
});
