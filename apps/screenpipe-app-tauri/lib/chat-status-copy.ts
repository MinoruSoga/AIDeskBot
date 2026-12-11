// Display copy for chat status surfaces: the per-turn work-duration summary
// shown on tool-call groups, and the empty-state reason explaining why the
// composer is unavailable. Extracted from standalone-chat.tsx so the exact
// strings the panel renders can be unit-tested without mounting the tree.

export function formatWorkDuration(durationMs: number): string {
  if (!durationMs || durationMs <= 0) return "作業完了";
  const seconds = Math.max(1, Math.round(durationMs / 1000));
  if (seconds < 60) return "作業時間 1分未満";
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `作業時間 ${minutes}分`;
}

export function getChatDisabledReason(args: {
  hasPresets: boolean;
  activePresetId: string | null;
  hasValidModel: boolean;
  piStarting: boolean;
}): string | null {
  if (!args.hasPresets) return "AI プリセットが設定されていません";
  if (!args.activePresetId) return "プリセットが選択されていません";
  if (!args.hasValidModel) return `プリセット「${args.activePresetId}」でモデルが選択されていません`;
  if (args.piStarting) return "Pi エージェントを起動しています...";
  return null;
}
