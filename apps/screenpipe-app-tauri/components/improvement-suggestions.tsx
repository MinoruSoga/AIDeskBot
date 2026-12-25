"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useSettings } from "@/lib/hooks/use-settings";
import {
  buildSuggestionRequestText,
  fetchPipeSuggestionEvidence,
  type PipeSuggestionSearchResult,
} from "@/lib/pipe-suggestions";
import {
  nvidiaTrialPreset,
  requestSuggestions,
  suggestionPreset,
  type SuggestionAnswer,
  type SuggestionPreset,
} from "@/lib/suggestion-request";
import {
  deleteSuggestion,
  loadSuggestions,
  newSavedSuggestion,
  saveSuggestion,
  type SavedSuggestion,
  type SuggestionDecision,
} from "@/lib/saved-suggestions";

const SEARCH_PROBLEMS = {
  empty: "直近24時間の記録がありません。記録がたまってから、もう一度開いてください。",
  "search-error":
    "記録を検索できませんでした。記録の有無は分かりません。記録が動いているか確認し、読み直してください。",
  "mask-error": "個人情報を伏せる処理に失敗しました。安全のため、送信できません。",
};

function answerProblem(answer: Exclude<SuggestionAnswer, { status: "ok" }>): string {
  switch (answer.status) {
    case "auth-error":
      return `API キーが認証されませんでした（HTTP ${answer.httpStatus}）。AI の設定でキーと権限を確認してください。`;
    case "rate-limited":
      return "AI の提供元の利用上限に達したか、混み合っています（HTTP 429）。時間を置くか、利用枠を確認してください。";
    case "provider-error":
      return `AI の提供元がエラーを返しました（HTTP ${answer.httpStatus}）。モデル名と提供元の状態を確認してください。`;
    case "network-error":
      return "AI の提供元に接続できませんでした。ネットワーク接続を確認してください。";
    case "no-answer":
      return "AI から回答が返りませんでした。もう一度送るか、別のモデルを選んでください。";
    case "cancelled":
      return "中止しました。内容の一部または全部が、すでに提供元へ届いている場合があります。";
  }
}

const DECISIONS: Array<[SuggestionDecision, string]> = [
  ["do", "やる"],
  ["skip", "やらない"],
];

/** Plain text: rendered Markdown could load images named by the answer. */
const PLAIN = "select-text whitespace-pre-wrap break-words";

/** The list with this answer in it, the newest first. */
const withAnswer = (list: SavedSuggestion[], answer: SavedSuggestion) =>
  [answer, ...list.filter(({ id }) => id !== answer.id)].sort((a, b) =>
    b.receivedAt.localeCompare(a.receivedAt),
  );

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="border border-border bg-muted/30 px-3 py-2 text-sm">
      {children}
    </div>
  );
}

export function ImprovementSuggestions() {
  const router = useRouter();
  const { settings } = useSettings();
  const [trial, setTrial] = useState<SuggestionPreset | null>(null);
  const preset = trial ?? suggestionPreset(settings.aiPresets);
  const [search, setSearch] = useState<PipeSuggestionSearchResult | null>(null);
  const [answer, setAnswer] = useState<SuggestionAnswer | null>(null);
  const [sending, setSending] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [saved, setSaved] = useState<SavedSuggestion[]>([]);
  /** Answers on screen that are not on the disk. */
  const [unsaved, setUnsaved] = useState<string[]>([]);
  const [savedProblem, setSavedProblem] = useState<string | null>(null);
  const [removed, setRemoved] = useState<SavedSuggestion | null>(null);

  const loadEvidence = useCallback(async () => {
    setSearch(null);
    setAnswer(null);
    setSearch(await fetchPipeSuggestionEvidence());
  }, []);

  useEffect(() => {
    void loadEvidence();
    return () => abortRef.current?.abort();
  }, [loadEvidence]);

  useEffect(() => {
    nvidiaTrialPreset().then(setTrial, () => undefined);
  }, []);

  useEffect(() => {
    loadSuggestions().then(
      ({ saved: onDisk, unreadable }) => {
        // An answer that is already on screen is newer than its file.
        setSaved((shown) =>
          onDisk.filter(({ id }) => !shown.some((answer) => answer.id === id)).reduce(withAnswer, shown),
        );
        if (unreadable > 0) {
          setSavedProblem(`保存した提案のうち ${unreadable} 件を読めませんでした。`);
        }
      },
      (error) => {
        console.error("suggestions: reading the saved answers failed", error);
        setSavedProblem("保存した提案を読めませんでした。");
      },
    );
  }, []);

  const text = search?.status === "ok" ? buildSuggestionRequestText(search) : null;

  const keep = async (record: SavedSuggestion) => {
    setSaved((shown) => withAnswer(shown, record));
    try {
      await saveSuggestion(record);
      setUnsaved((ids) => ids.filter((id) => id !== record.id));
    } catch (error) {
      console.error("suggestions: saving failed", error);
      setUnsaved((ids) => [...ids.filter((id) => id !== record.id), record.id]);
    }
  };

  const decide = (record: SavedSuggestion, index: number, decision: SuggestionDecision | null) =>
    keep({
      ...record,
      proposals: record.proposals.map((proposal, at) =>
        at === index ? { ...proposal, decision } : proposal,
      ),
    });

  const remove = async (record: SavedSuggestion) => {
    setSavedProblem(null);
    try {
      if (!unsaved.includes(record.id)) await deleteSuggestion(record.id);
      setSaved((shown) => shown.filter(({ id }) => id !== record.id));
      setRemoved(record);
    } catch (error) {
      console.error("suggestions: deleting failed", error);
      setSavedProblem("提案を削除できませんでした。");
    }
  };

  const restore = async () => {
    if (!removed) return;
    setRemoved(null);
    await keep(removed);
  };

  const send = async () => {
    if (!preset || !text) return;
    const abort = new AbortController();
    abortRef.current = abort;
    setSending(true);
    setAnswer(null);
    const result = await requestSuggestions(preset, text, abort.signal);
    setAnswer(result);
    setSending(false);
    if (result.status === "ok") await keep(newSavedSuggestion(result, preset));
  };

  return (
    <div className="space-y-4" data-testid="improvement-suggestions">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-medium">業務改善の提案</h1>
          <p className="text-sm text-muted-foreground">
            直近24時間の画面の記録から、なくせる作業や簡単にできる作業を AI に探してもらいます。
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadEvidence()}
          disabled={!search || sending}
        >
          記録を読み直す
        </Button>
      </div>

      {!search && <p className="text-sm text-muted-foreground">記録を確認しています…</p>}
      {search && search.status !== "ok" && <Notice>{SEARCH_PROBLEMS[search.status]}</Notice>}

      {text && !preset && (
        <Notice>
          <p>AI が設定されていません。OpenAI または Anthropic の API キーとモデルを設定してください。</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => router.push("/settings?section=ai")}
          >
            AI の設定を開く
          </Button>
        </Notice>
      )}

      {text && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium">送る内容</h2>
          <p className="text-xs text-muted-foreground">
            メールアドレス、電話番号、マイナンバーなどは伏せてあります。人名、住所、社名、金額は伏せられません。送ってよい内容か確認してください。
          </p>
          <pre
            data-testid="suggestion-evidence"
            className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words border border-border p-3 text-xs"
          >
            {text.evidence}
          </pre>
          <details className="text-xs">
            <summary className="cursor-pointer text-muted-foreground">
              一緒に送る AI への指示（毎回同じ）
            </summary>
            <pre
              data-testid="suggestion-instructions"
              className="mt-2 whitespace-pre-wrap break-words border border-border p-3"
            >
              {text.instructions}
            </pre>
          </details>
        </section>
      )}

      {text && preset && (
        <div className="space-y-2">
          {preset.provider === "nvidia" && (
            <Notice>
              試験用の NVIDIA の無料 API に送ります。利用条件により、機密情報や個人データを含む内容は送れません。架空のデータを映した記録だけを送ってください。
            </Notice>
          )}
          <p className="text-xs text-muted-foreground">
            送り先: {preset.name}（{preset.host}）／モデル: {preset.model}
          </p>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => void send()} disabled={sending}>
              この内容を送って提案を受け取る
            </Button>
            {sending && (
              <Button variant="outline" size="sm" onClick={() => abortRef.current?.abort()}>
                中止
              </Button>
            )}
          </div>
          {sending && <p className="text-sm text-muted-foreground">回答を待っています…</p>}
        </div>
      )}

      {answer && answer.status !== "ok" && <Notice>{answerProblem(answer)}</Notice>}
      {removed && (
        <Notice>
          <p>提案を削除しました。</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => void restore()}>
            元に戻す
          </Button>
        </Notice>
      )}
      {savedProblem && <Notice>{savedProblem}</Notice>}
      {saved.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-medium">提案</h2>
          <p className="text-xs text-muted-foreground">
            AI の回答です。根拠を記録と照らして確認してください。この PC に保存しています。
          </p>
          {saved.map((record) => (
            <article key={record.id} className="space-y-2 border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {new Date(record.receivedAt).toLocaleString("ja-JP")}／{record.provider}／
                  {record.model}
                </p>
                <Button variant="outline" size="sm" onClick={() => void remove(record)}>
                  削除
                </Button>
              </div>
              {record.preface && <p className={`${PLAIN} text-sm`}>{record.preface}</p>}
              {record.proposals.map((proposal, index) => (
                <div key={index} className="space-y-2 border-t border-border pt-2">
                  <div className={`${PLAIN} text-sm`}>{proposal.text}</div>
                  <div className="flex gap-2">
                    {DECISIONS.map(([decision, label]) => (
                      <Button
                        key={decision}
                        size="sm"
                        variant={proposal.decision === decision ? "default" : "outline"}
                        aria-pressed={proposal.decision === decision}
                        onClick={() =>
                          void decide(record, index, proposal.decision === decision ? null : decision)
                        }
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                </div>
              ))}
              {record.cutOff && <Notice>回答が長さの上限に達し、途中で切れています。</Notice>}
              {unsaved.includes(record.id) && (
                <Notice>この提案を保存できませんでした。この画面を離れると消えます。</Notice>
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
