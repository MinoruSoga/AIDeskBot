// Display copy for the meeting transcript panel's error/empty/recovery
// states. Extracted from transcript-panel.tsx so the exact strings the panel
// renders can be unit-tested without mounting the component tree.
//
// NOTE: liveErrorSummary matches on English runtime error text coming from
// the transcription backend. Those needles are recognition inputs and must
// stay English even though the returned summaries are user-facing copy.

export function liveErrorSummary(message: string | null): string {
  const lower = (message ?? "").toLowerCase();
  if (
    lower.includes("lookup address") ||
    lower.includes("nodename") ||
    lower.includes("dns")
  ) {
    return "クラウド接続に失敗しました";
  }
  if (lower.includes("screenpipe cloud login")) {
    return "クラウドへのログインが必要です";
  }
  if (lower.includes("daily") && lower.includes("limit")) {
    return "1日の利用上限に達しました";
  }
  if (lower.includes("tls")) {
    return "セキュアな接続に失敗しました";
  }
  if (lower.includes("websocket")) {
    return "ライブストリームを利用できません";
  }
  return "ライブ文字起こしに失敗しました";
}

export function transcriptLiveErrorEmptyCopy(liveError: string): string {
  return `${liveErrorSummary(liveError)}。バックグラウンドでの録画は継続しています。`;
}

export function transcriptNoMatchesCopy(query: string): string {
  return `「${query}」に一致するものはありません`;
}

export function transcriptRecoveryMessage(
  liveError: string | null,
  pendingTranscriptSegments: number,
): string {
  return liveError
    ? `${liveErrorSummary(liveError)}。録画は継続しています。バックグラウンドの文字起こしが欠けた音声を復旧します。`
    : `録画は継続しています。${pendingTranscriptSegments} 件の音声セグメントがバックグラウンドの文字起こしを待っています。`;
}
