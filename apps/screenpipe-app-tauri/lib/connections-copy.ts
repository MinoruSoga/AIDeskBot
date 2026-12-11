// Display copy for the connections settings spotlights (MCP servers, skills).
// Extracted from connections-section.tsx so the exact strings the settings
// page renders can be unit-tested without mounting the component tree.

export function mcpServerSummary(enabledCount: number, totalCount: number): string {
  return totalCount === 0
    ? "サーバーはまだありません"
    : `${totalCount} 件中 ${enabledCount} 件が有効`;
}

export function skillsImportSummary(count: number): string {
  return count === 0 ? "スキルはまだありません" : `${count} 件のスキルをインポート済み`;
}
