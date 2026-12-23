"use client";

import React, { useState } from "react";

/** What the user has to know before the first recording. */
const EXPLANATION: { title: string; lines: string[] }[] = [
  {
    title: "記録するもの",
    lines: [
      "画面の画像と、画面に出ている文字",
      "アプリ名、ウィンドウ名、ブラウザーの URL",
      "クリックした場所と、アプリの切り替え",
    ],
  },
  {
    title: "記録しないもの",
    lines: ["音声、打ったキー、コピーした内容（画面に出た文字は記録に残ります）"],
  },
  {
    title: "残す場所と期間",
    lines: [
      "この PC の中だけに保存します。",
      "自動削除を設定するまで消えません。日数は設定の「ストレージ」で決められます。",
    ],
  },
  {
    title: "外に送るとき",
    lines: [
      "業務改善の提案を頼むときだけです。内容を確かめて送信を押した分を、設定した AI の会社に送ります。",
    ],
  },
  {
    title: "止め方",
    lines: [
      "メニューバーのアイコンから、いつでも止められます。次にアプリを開くと、また記録が始まります。",
    ],
  },
];

interface RecordingStepProps {
  onAnswer: (approved: boolean) => Promise<void>;
}

export default function RecordingStep({ onAnswer }: RecordingStepProps) {
  const [isSaving, setIsSaving] = useState(false);

  const answer = async (approved: boolean) => {
    setIsSaving(true);
    try {
      await onAnswer(approved);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full flex flex-col items-center">
      <h1 className="text-base font-bold text-foreground mb-4">記録を始める前に</h1>
      <dl className="w-full max-w-sm space-y-3">
        {EXPLANATION.map(({ title, lines }) => (
          <div key={title}>
            <dt className="text-xs font-medium text-foreground">{title}</dt>
            {lines.map((line) => (
              <dd key={line} className="text-xs text-muted-foreground leading-relaxed">
                {line}
              </dd>
            ))}
          </div>
        ))}
      </dl>
      <button
        onClick={() => answer(true)}
        disabled={isSaving}
        className="mt-6 w-full max-w-sm border border-foreground bg-foreground text-background py-3 text-sm transition-colors duration-150 hover:bg-background hover:text-foreground disabled:opacity-50"
      >
        記録を始める
      </button>
      <button
        onClick={() => answer(false)}
        disabled={isSaving}
        className="mt-3 text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-4"
      >
        今は始めない
      </button>
    </div>
  );
}
