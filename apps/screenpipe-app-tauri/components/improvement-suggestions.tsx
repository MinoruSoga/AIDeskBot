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
  requestSuggestions,
  suggestionPreset,
  type SuggestionAnswer,
} from "@/lib/suggestion-request";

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
  const preset = suggestionPreset(settings.aiPresets);
  const [search, setSearch] = useState<PipeSuggestionSearchResult | null>(null);
  const [answer, setAnswer] = useState<SuggestionAnswer | null>(null);
  const [sending, setSending] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const loadEvidence = useCallback(async () => {
    setSearch(null);
    setAnswer(null);
    setSearch(await fetchPipeSuggestionEvidence());
  }, []);

  useEffect(() => {
    void loadEvidence();
    return () => abortRef.current?.abort();
  }, [loadEvidence]);

  const text = search?.status === "ok" ? buildSuggestionRequestText(search) : null;

  const send = async () => {
    if (!preset || !text) return;
    const abort = new AbortController();
    abortRef.current = abort;
    setSending(true);
    setAnswer(null);
    setAnswer(await requestSuggestions(preset, text, abort.signal));
    setSending(false);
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
      {answer?.status === "ok" && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium">提案</h2>
          <p className="text-xs text-muted-foreground">
            AI の回答です。根拠を記録と照らして確認してください。この画面を離れると消えます。
          </p>
          {/* Plain text: rendered Markdown could load images named by the answer. */}
          <div className="select-text whitespace-pre-wrap break-words border border-border p-3 text-sm">
            {answer.text}
          </div>
          {answer.cutOff && <Notice>回答が長さの上限に達し、途中で切れています。</Notice>}
        </section>
      )}
    </div>
  );
}
