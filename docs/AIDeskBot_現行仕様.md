# DeskRefit 現行仕様（macOS 開発版）

2026-12-11 時点の開発版を対象とする。旧名は AIDeskBot。

DeskRefit は、中小企業のバックオフィスで日々のPC作業を記録し、AIで業務の改善策を提案するデスクトップアプリである。利用者は過去の作業をタイムラインやキーワード検索で振り返り、記録に基づく改善案をチャットで受け取る。

## 1. 利用者から見た動作

| 操作 | アプリの動作 | 利用条件・制限 |
|---|---|---|
| 作業を記録する | アプリ切替やウィンドウのフォーカス変更などを契機に画面を取得する。変化が少ない時間帯にも取得する経路がある。画面画像と、アクセシビリティ情報や OCR から得る文字が履歴・検索の材料になる。 | 画面収録の許可が必要。録画設定で対象モニターを選べる。キーボード入力の記録をオフにしていても、画面に表示された文字は取得対象になる。 |
| 過去の作業を振り返る | ホームの「タイムライン」で記録を時系列にたどる。検索アイコンから専用ウィンドウを開き、画面上の語で記録を探す。検索処理は期間・アプリでの絞り込みや、近い結果をまとめて返す形式に対応する。 | 表示設定でタイムラインを無効にするとナビゲーションから消える。日本語の文中検索には取りこぼしがある（第5節）。 |
| 会議を記録する | ホームから会議の開始・停止を操作し、「会議メモ」で会議を探す。通常の音声文字起こしと、会議中のライブ文字起こしには別々の設定がある。 | 音声入力には対応する OS 権限が必要。エンジンには端末内処理と外部サービスを用いる選択肢があり、クラウドエンジンを選ぶと音声がサーバーに送られる。 |
| 業務改善の候補を得る | 提案通知を選ぶと、アプリが認証済みの検索経路で直近24時間の記録を最大12件取得し、チャットへ渡す。モデルに日本語で最大3件の改善案を求め、各案で記録の根拠と未確認事項を示すよう指示する。 | AI プロバイダーの設定が必要。空履歴と検索エラーは区別してモデルに渡す。削減時間や連携可否は記録で裏付けられる範囲に限るよう指示する。 |
| 定型作業を実行する | 「パイプ」はプロンプトとスケジュールを持つ自動処理。設定画面に手動実行と定期実行の導線がある。処理内容によってファイル書込み・外部 API 呼出し・通知を扱う。 | 必須の外部接続が欠けると画面から定期実行を有効にできない。標準の開発起動では実行エージェント Pi が無効。パイプが一覧で有効でも、その処理が成功したことは示さない。 |

主な実装箇所は [画面取得](../crates/screenpipe-engine/src/event_driven_capture.rs)、[ホーム・会議操作](../apps/screenpipe-app-tauri/app/home/page.tsx)、[検索画面](../apps/screenpipe-app-tauri/components/rewind/search-modal.tsx)、[キーワード検索処理](../crates/screenpipe-engine/src/routes/search.rs)、[録音設定](../apps/screenpipe-app-tauri/components/settings/recording-settings.tsx)、[提案通知](../apps/screenpipe-app-tauri/app/notification-panel/page.tsx)、[記録取得とモデルへの指示](../apps/screenpipe-app-tauri/lib/pipe-suggestions.ts)、[パイプの実行設定](../apps/screenpipe-app-tauri/components/settings/pipes-section.tsx)。

## 2. 記録する範囲と保持期間

以下は新規設定の初期値。設定を変更した端末はその値に従う。

| 項目 | 初期値 | 利用者にとっての意味 |
|---|---|---|
| 画面 | 取得有効、全モニター、画質は「バランス」 | 対象ウィンドウの指定や除外を設定できる。シークレットウィンドウの除外設定はオン。 |
| 音声 | 録音有効、システムの既定デバイス、通常の文字起こしはバッチ処理 | 音声をまとめて処理する。画面ロック中も録音する設定はオフ。 |
| クリップボード・キー入力 | どちらも取得オフ | コピーした内容や生のキー入力を記録するには、それぞれ明示的に有効化する。 |
| 個人情報の除去 | 録画設定ではオフ | 初期状態の記録を匿名化済みとして扱えない。 |
| 自動削除 | オフ。設定値は14日、対象はメディアのみ | 自動削除を有効にすると、期限を過ぎた動画・音声・画像を削除し、検索用テキストや文字起こしは残す。「すべて」を選ぶと期限を過ぎた記録は検索からも消える。 |

根拠は [録画エンジンの既定値](../crates/screenpipe-config/src/recording.rs)、[画面側の既定値](../apps/screenpipe-app-tauri/lib/hooks/use-settings.tsx)、[プライバシー設定](../apps/screenpipe-app-tauri/components/settings/privacy-section.tsx)、[保持期限と削除処理](../crates/screenpipe-engine/src/retention.rs)。

## 3. 保存先・通信・権限

標準の macOS 開発起動は `apps/screenpipe-app-tauri/scripts/dev.sh`。データを `~/.aideskbot` に保存する。画面・音声のメディアと検索用データを端末内で扱い、エンジンは SQLite を使用する。記録 API の既定ポートは `3430` で、API 認証はオン、LAN 待受はオフ。ウィンドウ表示・通知用の既定ポートは `11735`。開発用フロントエンドのポート `1420` は別に管理される。[起動スクリプト](../apps/screenpipe-app-tauri/scripts/dev.sh)・[エンジンの初期化](../crates/screenpipe-engine/src/bin/screenpipe-engine.rs)・[通知用ポート](../apps/screenpipe-app-tauri/src-tauri/src/isolation.rs)・[Tauri 開発設定](../apps/screenpipe-app-tauri/src-tauri/tauri.conf.json)

REA でソースツリーの macOS 権限定義を読み取り、画面収録、マイク、システム音声、カレンダー、リマインダーの用途説明を確認した。カレンダーは予定の検出、リマインダーはアクション項目の保存に使う旨が宣言されている。実際の許可状態は端末と機能の利用状況に依存する。[権限定義](../apps/screenpipe-app-tauri/src-tauri/Info.plist)

外部通信の有無は操作によって変わる。ローカルの文字起こしでも初回のモデル取得で通信が生じうる。クラウド文字起こしでは音声、リモート AI ではプロンプトに含めた情報が送信対象になる。標準の開発起動は Pi の有効化指定を解除する。AI プロバイダーを設定した状態での実際の送信先・送信内容は今回の静的確認の対象外。[文字起こし設定](../apps/screenpipe-app-tauri/components/settings/recording-settings.tsx)・[AI プリセット](../apps/screenpipe-app-tauri/components/settings/ai-presets.tsx)・[Pi の起動条件](../crates/screenpipe-core/src/agents/pi.rs)

## 4. 対応環境と配布

確認対象は macOS のローカル開発版。開発用の識別子は `jp.baritech.aideskbot.dev`、配布用設定の識別子は `jp.baritech.aideskbot`。開発時は端末の ffmpeg / ffprobe を使う。macOS の通常の配布ビルドは、同梱用 ffmpeg の検証済み取得元が固定されるまでビルド前処理で停止する。Windows・Linux の設定もリポジトリにあるが、本書での実機検証は行っていない。[配布用設定](../apps/screenpipe-app-tauri/src-tauri/tauri.prod.conf.json)・[ビルド前処理](../apps/screenpipe-app-tauri/scripts/pre_build.js)

## 5. 確認済みの動作と残件

| 項目 | 現時点で言えること | 次に確認すること |
|---|---|---|
| 日本語検索 | 以前の実機確認では「請求書」は画像付きでヒットした。一方、「確認作業」は本文に含まれる記録があっても検索画面では0件だった。画面テキストの全文検索索引は SQLite FTS の `unicode61` を使う。 | 日本語 UI 修正後も独立した課題。文頭・文中の同じ語と2文字語で、期待する記録を検索できるか照合する。 |
| 日本語 UI | ホーム、トレイ、録音設定、会議の日時表示を日本語化した。macOS 実機で DeskRefit のホーム表示と検索ウィンドウを確認した。 | Windows の E2E と、改名後の macOS トレイ表示は実機確認待ち。 |
| 音声・会議 | 設定と会議開始・停止の処理を確認した。以前の実機確認では画面記録は得られたが、音声文字起こしの成功は確認できなかった。 | 許可したテスト音声で文字起こしから会議メモ表示までを通して確認する。 |
| 業務改善案 | 以前の開発版では、合成した作業記録を検索し、実モデルが転記の自動化を提案した。現行実装では通知からモデルに渡す検索結果と指示を更新した。 | 改修後の実モデルで、初回回答の日本語、根拠の提示、空履歴とエラーに対する応答を確認する。 |

検索と UI の根拠は [全文検索索引の定義](../crates/screenpipe-db/src/migrations/20260415000000_frames_fts_external_content.sql)、[macOS メニュー](../apps/screenpipe-app-tauri/src-tauri/src/main.rs)。

## 6. 初期の日本語 UI で見つかった問題（49202ff）

以下は初期の日本語化直後に確認した履歴。その後の開発版で、旧チャットの待機表示との互換性、日本語の警告・時間表記、ウィンドウのタイトルを修正した。

| 場面 | 確認した動作 |
|---|---|
| 更新前に保存したチャットを開く | 同じ会話の複製があり、未完了の方が新しい場合、旧版の待機文言 `Processing...` を実際の返信と判定して履歴一覧に未完了の方を残すことがある。合成した会話で再現した。 |
| 録音・会議の状態を見る | クラウド契約や Deepgram の設定が不足すると、録音設定のローカル文字起こしへの切替案内が英語で表示される。会議のライブ文字起こし失敗時の説明にも英語が残る。 |
| トレイ・ウィンドウ・カレンダー連携を使う | トレイのツールチップと一部ウィンドウのタイトルに旧製品名や英語が残る。カレンダーのアクセス説明にもアプリ名として `ScreenPipe` が残る。 |
| タイムライン・会議一覧で時刻を見る | タイムラインの時間目盛りは15時を「3 午後」と組み立てる。終了した90分の会議の所要時間は `1h 30m`。 |

チャット・時刻は合成入力で確認した。その他は実装から表示先までを追跡した。画面の目視と録画は実施していない。[履歴の判定](../apps/screenpipe-app-tauri/lib/chat-dedup.ts)・[録音設定](../apps/screenpipe-app-tauri/components/settings/recording-settings.tsx)・[トレイ](../apps/screenpipe-app-tauri/src-tauri/src/tray.rs)・[時間目盛り](../apps/screenpipe-app-tauri/components/rewind/timeline/timeline.tsx)・[会議の所要時間](../apps/screenpipe-app-tauri/lib/utils/meeting-format.ts)
