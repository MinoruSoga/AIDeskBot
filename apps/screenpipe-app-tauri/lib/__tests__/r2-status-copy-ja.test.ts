import { describe, expect, it } from "vitest";
import {
  liveErrorSummary,
  transcriptLiveErrorEmptyCopy,
  transcriptNoMatchesCopy,
  transcriptRecoveryMessage,
} from "../meeting-transcript-copy";
import { formatWorkDuration, getChatDisabledReason } from "../chat-status-copy";
import { getAudioFallbackMessage } from "../audio-fallback-copy";
import { mcpServerSummary, skillsImportSummary } from "../connections-copy";

// R2: conditional-branch / indirectly rendered status copy must read as
// Japanese. These tests feed synthetic failure states through the exact
// helpers the UI renders, so they fail while any era of English copy leaks
// through. Recognition needles (the runtime error text being matched) stay
// English on purpose — only the user-facing output is asserted here.

describe("meeting transcript status copy", () => {
  it("summarizes a dns failure in Japanese", () => {
    expect(liveErrorSummary("lookup address invalid")).toBe("クラウド接続に失敗しました");
  });

  it("summarizes a login failure in Japanese", () => {
    expect(liveErrorSummary("screenpipe cloud login expired")).toBe("クラウドへのログインが必要です");
  });

  it("summarizes the daily limit in Japanese", () => {
    expect(liveErrorSummary("daily transcription limit hit")).toBe("1日の利用上限に達しました");
  });

  it("summarizes tls/websocket/unknown failures in Japanese", () => {
    expect(liveErrorSummary("tls handshake error")).toBe("セキュアな接続に失敗しました");
    expect(liveErrorSummary("websocket closed")).toBe("ライブストリームを利用できません");
    expect(liveErrorSummary("something unexpected")).toBe("ライブ文字起こしに失敗しました");
    expect(liveErrorSummary(null)).toBe("ライブ文字起こしに失敗しました");
  });

  it("builds the empty-state live-error copy in Japanese", () => {
    expect(transcriptLiveErrorEmptyCopy("tls handshake error")).toBe(
      "セキュアな接続に失敗しました。バックグラウンドでの録画は継続しています。",
    );
  });

  it("builds the no-matches copy in Japanese", () => {
    expect(transcriptNoMatchesCopy("予算")).toBe("「予算」に一致するものはありません");
  });

  it("builds the recovery banner in Japanese for live errors", () => {
    expect(transcriptRecoveryMessage("websocket closed", 0)).toBe(
      "ライブストリームを利用できません。録画は継続しています。バックグラウンドの文字起こしが欠けた音声を復旧します。",
    );
  });

  it("builds the recovery banner in Japanese for pending segments", () => {
    expect(transcriptRecoveryMessage(null, 1)).toBe(
      "録画は継続しています。1 件の音声セグメントがバックグラウンドの文字起こしを待っています。",
    );
    expect(transcriptRecoveryMessage(null, 3)).toBe(
      "録画は継続しています。3 件の音声セグメントがバックグラウンドの文字起こしを待っています。",
    );
  });
});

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

describe("recording settings fallback copy", () => {
  it("explains the subscription fallback in Japanese, keeping the service name", () => {
    expect(getAudioFallbackMessage("notSubscribed")).toBe(
      "Screenpipe Cloud の有効なサブスクリプションがないため、音声はローカルで文字起こしされます。",
    );
  });

  it("explains the missing deepgram key in Japanese, keeping the service name", () => {
    expect(getAudioFallbackMessage("missingDeepgramKey")).toBe(
      "Deepgram に API キーが設定されていないため、音声はローカルで文字起こしされます。",
    );
  });

  it("keeps the already-Japanese logged-out fallback unchanged", () => {
    expect(getAudioFallbackMessage("notLoggedIn")).toBe(
      "ログインしていないため、音声はローカルで文字起こしされます。",
    );
  });
});

describe("connections spotlight copy", () => {
  it("summarizes mcp servers in Japanese", () => {
    expect(mcpServerSummary(0, 0)).toBe("サーバーはまだありません");
    expect(mcpServerSummary(2, 5)).toBe("5 件中 2 件が有効");
  });

  it("summarizes imported skills in Japanese", () => {
    expect(skillsImportSummary(0)).toBe("スキルはまだありません");
    expect(skillsImportSummary(1)).toBe("1 件のスキルをインポート済み");
    expect(skillsImportSummary(4)).toBe("4 件のスキルをインポート済み");
  });
});
