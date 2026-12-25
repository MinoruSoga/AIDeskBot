# DeskRefit 機能別仕様と整理時の影響

**[機能選択表（Markdown）](./DeskRefit_機能選択表.md)　·　[ブラウザーで記入する（HTML）](./DeskRefit_機能選択表.html)**

macOS 開発版の整理候補を8分類・165項目に分けた。旧34項目に対応する147項目と、旧一覧に独立した判断欄がなかった18項目を含む。**4項目を整理済み。残る161項目は、2026年12月22日に採否を決めた**。12月25日に7項目を決め直した。B03 の画質、C08 のスマート、H04 の半透明表示、H18・H19・H25 の更新の操作を外し、チャット E04 は Pi を使って答える形に作り直した。各行は、その改修を終えた後の動作を示す。選択表は決め直すときに使う。記入によってアプリの動作や保存データが変わることはない。

先に、[チームの勧誘と相談予約、紹介特典と紹介メール](#cat-g)（G05・G06・G08・G09）を撤去した。続く12月22日の改修（段階1）で、旧サービスのアカウント・契約・同期・AI・文字起こしの入口と、起動時の処理を外した。対象は A03・B16・C08・C16〜C20・E03・E08・G01〜G04・G07・G11。各行の記載は改修後の動作を示す。使わなくなった旧サービス用の部品は12月23日に削除した。保存済みのデータの削除や外部契約の変更は行っていない。

## 一覧の使い方

1. **目的で探す。** 下表の分類か[旧34項目の対応表](#old-ids)から ID を選ぶ。設定やホームなど複数の入口がある機能には、一つの ID を付けた。[画面からの逆引き](#entry-points)も使える。
2. **現在の動作を読む。** 機能名から主な実装を開ける。整理済みの行は、変更後の画面や回帰テストを参照する。共通処理は参照先の ID で判断する。例として、改善案の作成 E17 は、AI の設定 E01・E02 が使えないと動かない。
3. **希望を4列に分けて記入する。** Markdown版は表を直接編集できる。HTML版は分類・回答状況・キーワードで絞り込み、機能名を開くと現状と判断メモ欄を確認できる。迷う場合は「保留」、該当しない場合は「対象外」を選ぶ。「削除候補」は影響調査のための印で、削除の承認を意味しない。
4. **回答を保存する。** HTML版の「Markdownで保存」は、絞り込み中も全165項目を書き出す。再開するときは「読み込む」で保存したファイルを選ぶ。ブラウザーの自動保存は端末や閲覧環境に依存し、リポジトリ内のファイルには反映されない。

| 分類 | 項目数 | 何を決めるか |
|---|---:|---|
| [A　初期設定・権限管理](#cat-a) | 6 | 最初の利用案内、OS への権限申請、権限の復旧 |
| [B　作業データの取得](#cat-b) | 26 | 画面・入力・音声・会議から何を取得し、どの時点で記録するか |
| [C　データの保存・保護・削除](#cat-c) | 29 | 取得範囲の制限、保護、保存後の編集・削除、記録や設定の同期 |
| [D　検索・閲覧・再生](#cat-d) | 15 | 保存した情報の探し方、再生方法、端末上への書き出し |
| [E　AI分析・業務改善提案](#cat-e) | 20 | モデル接続、記録を使った候補・要約・改善案などの生成 |
| [F　自動化・外部連携](#cat-f) | 33 | 自動化の設定と実行、外部ツールとの接続や連携 |
| [G　アカウント・契約・組織管理](#cat-g) | 11 | 認証、利用資格、支払い、組織・紹介に関する機能 |
| [H　アプリ設定・運用・保守](#cat-h) | 25 | アプリ全体の操作・表示、稼働監視、通知、更新、支援 |

### 4列の読み方

| 判断軸 | この文書で確認できること | 選択表の回答 |
|---|---|---|
| 画面表示 | 設定、メニュー、通知など利用者から見える入口 | 表示を残す／非表示 |
| バックグラウンド処理 | 画面を閉じた後の処理、自動実行、ボタン操作で呼ぶ内部処理 | 維持／停止 |
| 外部通信 | 端末外へ出る情報と条件。端末内の API や OS への照会は「端末内」とする | 許可／遮断 |
| 既存データ | 停止や移行の前に確認する保存先や対象。外部の複製も含む | 保持／移行／削除候補 |

「整理済み」の4項目は記入不要。HTML版は残る161項目を集計し、4列すべてが空欄なら「未記入」、一部だけ選ぶと「記入中」と表示する。4列すべてを選ぶと「保留」を含む行は「保留」、それ以外は「記入済」となる。読み込み時に項目の欠落や選択肢にない値が見つかった場合は、現在の回答を保持してエラーを表示する。

**記入例**　会議メモを使い続け、要約だけを外す場合、C21 は「表示を残す・維持・対象外・保持」、E05 は「非表示・停止・遮断・保持」と記入できる。記録停滞の通知 H11 を維持しながら提案通知 H17 を止めることもできる。どちらの例も選択表には未記入。

初期値は新規設定時の値。OS の許可・既存設定・契約・端末性能で実際の動作は変わる。「無効」はコード上の既定値や到達条件を指す。「未確認」は動作や影響を実機で確かめていないことを示す。「追加」は一覧で初めて独立した項目を表し、新機能の実装を意味しない。

## 判断を左右する点

- **記録と表示は別々に動く。** タイムラインを隠しても、記録停止の操作にはならない。生のキー入力は保存しないが、画面に表示された文字は取得対象になる。
- **録音と会議は3か所で止めた。** 画面の入口、起動時の処理、エンジンに渡す設定で止める。保存済みの設定で録音がオンでも始まらない。詳細は[録音と会議の停止](#stop-audio)にある。
- **提案通知と回答生成には別の条件がある。** 通知を選ぶとホームの「業務改善の提案」が開き、本人が確認して送るまで AI には何も渡らない。チャットは別で、標準起動の [dev.sh](../apps/screenpipe-app-tauri/scripts/dev.sh#L13) は実行エージェント Pi の有効化指定を解除するため、モデル設定だけではホームと専用チャットウィンドウで Pi 経由の回答を生成できない。`./scripts/dev.sh --chat` で起動すると有効になる。チャットには、送る前の確認画面がない。
- **パイプと外部接続も止めた。** 画面の入口、起動時の処理、アプリ内のローカル API で止める。保存済みの予定や接続があっても動かない。詳細は[パイプと外部接続の停止](#stop-pipes)にある。

`cloud-disabled.invalid` とそのサブドメインは、既定の接続先を無効にするためにコードに残る値。ここでは画面の表示、通信を試みるコード、サービスの利用可否を分けて記す。独自の接続先設定や外部リンクもあるため、全通信の停止を示すものではない。

<a id="cat-a"></a>

## A　初期設定・権限管理

| ID | 判断項目 | 画面表示 | バックグラウンド処理 | 外部通信 | 既存データ | 旧ID |
|---|---|---|---|---|---|---|
| A01 | [初回セットアップの案内](../apps/screenpipe-app-tauri/app/onboarding/page.test.tsx) | 権限、記録の説明、起動確認の3段階。ログイン、外部連携、パイプの手順はなし | 「記録を始める」を押すまで画面を記録しない。「今は始めない」でも設定を終えられる。終わると完了を保存し、ホームを開く | なし | セットアップの進捗、記録についての回答と日時 | 追加 |
| A02 | [初回のOS権限申請](../apps/screenpipe-app-tauri/components/onboarding/permissions-step.test.tsx) | 画面収録とアクセシビリティ。マイクは求めない | OS に許可を求めて状態を確認 | 端末内 | macOS の許可状態 | 追加 |
| A03 | [初回の記録エンジン起動確認](../apps/screenpipe-app-tauri/components/onboarding/engine-startup.tsx#L155) | 起動待ち・取得状況・再試行 | 記録に同意した後に記録を始め、応答を確認。始められなければ理由を表示 | 起動確認も最初の記録の要約も端末内。保存済みの AI 設定があっても送信しない | 最初の画面の記録 | 追加 |
| A04 | [取り消された権限の復旧](../apps/screenpipe-app-tauri/app/permission-recovery/page.test.tsx) | トレイから修復画面を開く | 画面・入力補助・キーチェーンを再確認。マイクの許可がなくても完了する | 端末内 | OS の許可状態、過去の記録は維持 | 追加 |
| A05 | [入力監視の追加許可](../apps/screenpipe-app-tauri/components/settings/input-monitoring-card.tsx#L19) | プライバシー設定の「macOS の追加の許可」から OS 設定へ誘導 | 許可状態を確認し再起動を案内 | 端末内 | 入力監視の許可。文字保存は B08 | 追加 |
| A06 | [ボイスメモ用の権限案内](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 呼び出さない | なし | OS の許可状態は変えない | 追加 |

<a id="cat-b"></a>

## B　作業データの取得

| ID | 判断項目 | 画面表示 | バックグラウンド処理 | 外部通信 | 既存データ | 旧ID |
|---|---|---|---|---|---|---|
| B01 | [記録の開始・一時停止・再開](../apps/screenpipe-app-tauri/src-tauri/src/tray.rs#L861) | トレイの記録操作 | 手動切替と指定時間後の再開 | 端末内 | 停止前の記録は残る | 01 |
| B02 | [曜日・時間帯による記録制御](../apps/screenpipe-app-tauri/components/settings/schedule-settings.tsx#L155) | プライバシー内のスケジュール | 対象時間外に画面の記録を一時停止 | 端末内 | 曜日ごとの時間帯 | 01・11 |
| B03 | [画面画像とウィンドウ情報の取得](../crates/screenpipe-engine/src/event_driven_capture.rs#L243) | 録画対象モニター。画質の選択は2026年12月25日に撤去 | 記録に同意した後だけ、切替や無操作を契機に取得。初期の対象は PC の性能で決まり、高性能なら全モニター、ほかは主モニターだけ。画質は保存値にかかわらずバランス | 端末内 | 画像、時刻、アプリ名、ウィンドウ名 | 01 |
| B04 | [会議中のHD録画](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1617) | 録画設定とトレイから撤去 | 保存値にかかわらず使わない | 端末内 | 録画済みの映像を保持 | 01 |
| B05 | [アクセシビリティによる文字取得](../crates/screenpipe-capture/src/paired_capture.rs#L169) | 初回の許可は A02 | アプリの要素から文字を取得。自アプリの除外は C07 | 端末内 | 画面テキスト。画像なしの記録もある | 02 |
| B06 | [画像からの文字認識（OCR）](../crates/screenpipe-capture/src/paired_capture.rs#L184) | 専用画面なし | 要素情報が不足する場合や一部のターミナルで画像を読む。言語の指定がなければ、日本語と英語として読む | 端末内 | OCR テキスト、検索索引 | 02 |
| B07 | [クリップボード内容の記録](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1590) | プライバシー設定から撤去 | 保存値にかかわらず、コピーした内容も操作も保存しない。コピーを合図にした画面取得は残る | なし | 以前に保存した文字列と操作履歴を保持 | 20 |
| B08 | [キー入力の記録](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1590) | プライバシー設定から撤去 | 保存値にかかわらず、文字もキーの操作も保存しない。入力を合図にした画面取得は残る | なし | 以前に保存した入力履歴を保持。画面由来の文字は B05・B06 | 21 |
| B09 | [マイク音声の録音](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1617) | 録画設定、ホーム、トレイから撤去 | 保存値にかかわらず録音しない | なし | 録音済みのファイルを保持 | 11 |
| B10 | [システム音声の録音](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1617) | 録画設定、ホーム、トレイから撤去 | 保存値にかかわらず録音しない | なし | 録音済みのファイルを保持 | 11 |
| B11 | [画面ロック中の録音継続](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1617) | プライバシー設定から撤去 | 画面のロック中は録音しない | なし | 録音済みの音声を保持 | 11 |
| B12 | [録音時の音楽除去](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L100) | 録画設定から撤去 | 録音しないため動かない | 端末内 | 録音済みの音声を保持 | 11 |
| B13 | [通常の文字起こし](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L100) | 録画設定から撤去 | 音声の処理を始めない。保存済みの音声も処理しない | なし | 文字起こし済みのテキストと辞書を保持 | 12 |
| B14 | [会議中のライブ文字起こし](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1617) | 録画設定から撤去 | 保存値にかかわらず始めない | なし | 保存済みの発言を保持 | 12 |
| B15 | [OpenAI互換の文字起こしAPI接続](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L100) | 録画設定から撤去 | 呼び出さない | 音声を送らない | 接続設定と認証情報を保持 | 12 |
| B16 | [旧クラウドの文字起こし接続](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1310) | 選択肢を撤去。保存済みなら使えない旨を表示 | 常に端末内のエンジンへ切り替える | アプリからは接続しない | 旧設定と文字起こしを保持 | 30 |
| B17 | [会議の手動開始・終了](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L100) | ホーム、トレイ、ショートカットから撤去 | 会議の API はアプリでは404を返す | なし | 保存済みの会議とメモを保持 | 13 |
| B18 | [会議の自動検出](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1617) | 録画設定から撤去 | 保存値にかかわらず検出しない | なし | 保存済みの会議とメモを保持 | 13 |
| B19 | [会議終了後の再文字起こし](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L100) | 会議の画面とともに撤去 | 呼び出さない | なし | 保存済みの音声と発言を保持 | 13 |
| B20 | [マイクのエコー抑制](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L100) | 録画設定から撤去 | 録音しないため動かない | なし | 録音済みの音声を保持 | 11 |
| B21 | [ブラウザーのURL取得](../apps/screenpipe-app-tauri/components/settings/browser-url-card.tsx#L19) | プライバシー設定の「macOS の追加の許可」で自動化の許可を案内 | 対応ブラウザーから表示中の URL を取得 | ブラウザーへの端末内照会 | 閲覧先と画面記録。除外は C04 | 追加 |
| B22 | [発話による本人の話者登録](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L103) | 録画設定から撤去 | 話者の識別を始めない | なし | 登録済みの話者を保持 | 14 |
| B23 | [マウスクリックの記録](../crates/screenpipe-engine/src/ui_recorder.rs#L147) | 入力監視の許可は A05 | 記録エンジンでクリックを検知。除外条件に従い記録 | 端末内 | 対象アプリとクリックイベント | 追加 |
| B24 | [アプリ切替・フォーカスの記録](../crates/screenpipe-engine/src/ui_recorder.rs#L153) | 個別の保存画面なし | 操作イベントを記録し画面取得の契機にも使う | 端末内 | 切替時刻、ウィンドウ情報 | 追加 |
| B25 | [端末内の文字起こしエンジン](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L103) | 録画設定から撤去 | モデルを読み込まない | モデルを取得しない | 取得済みのモデルと結果を保持 | 12 |
| B26 | [Deepgramへの直接接続](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L100) | 録画設定から撤去 | 呼び出さない | 音声を送らない | 保存済みのキーと結果を保持 | 12 |

<a id="cat-c"></a>

## C　データの保存・保護・削除

| ID | 判断項目 | 画面表示 | バックグラウンド処理 | 外部通信 | 既存データ | 旧ID |
|---|---|---|---|---|---|---|
| C01 | [ローカルでの記録保存](../apps/screenpipe-app-tauri/components/settings/storage-section.tsx#L71) | ストレージの保存先指定 | 記録 DB とメディアを書き込む | 端末内 | 旧フォルダの移行は別途確認 | 08 |
| C02 | [保存容量の集計](../apps/screenpipe-app-tauri/components/settings/disk-usage-section.tsx#L138) | ファイル種別ごとの使用量 | 保存領域を集計 | 端末内 | ローカルの記録と関連ファイル | 08 |
| C03 | [アプリ・ウィンドウの対象指定](../apps/screenpipe-app-tauri/components/settings/privacy-section.tsx#L783) | 対象と除外のリスト | ウィンドウ名とアプリ名で取得範囲を絞る | 端末内 | 既存の画像や文字は残る | 07 |
| C04 | [URLによる除外](../apps/screenpipe-app-tauri/components/settings/privacy-section.tsx#L855) | 無視する URL の設定 | URL が判明した場合に適用 | 端末内 | 既存の URL と記録は残る | 07 |
| C05 | [シークレットウィンドウの除外](../apps/screenpipe-app-tauri/components/settings/privacy-section.tsx#L589) | 無視する設定。初期オン | 非公開ウィンドウの判定を使う | 端末内 | 過去の記録には遡及しない | 07 |
| C06 | [保護コンテンツ表示時の一時停止](../apps/screenpipe-app-tauri/components/settings/privacy-section.tsx#L615) | DRM・リモートデスクトップの設定 | 対象を検出した場合に記録を一時停止 | 端末内 | 停止前の記録は残る | 07 |
| C07 | [自アプリの文字取得除外](../crates/screenpipe-config/src/app_identity.rs#L4) | 専用スイッチなし | アプリ名で B05 の対象を絞る。画像の扱いは別途確認 | 端末内 | 過去の履歴は削除しない | 追加 |
| C08 | [個人情報のマスキング](../apps/screenpipe-app-tauri/components/settings/privacy-section.tsx#L332) | オンとオフだけ。初期はオン（Basic）。スマートと対象種別の選択は2026年12月25日に撤去 | オンのとき、端末内で機微情報を除去。日本の電話番号とマイナンバー、全角の文字にも対応。検索時の指定も端末内で処理。画面の本文、部品ごとの文字、ウィンドウ名、URL、操作の履歴に効く。画像は伏せない。スマートを選んでいた設定は Basic として保存し直す。チャットの道具（E04）は、この設定がオフでも Basic の規則で伏せてから AI に渡す | なし。モデルは取得しない | 2026年12月23日より前の記録は書き換えていない | 07 |
| C09 | [設定と認証情報の暗号化](../apps/screenpipe-app-tauri/components/settings/privacy-section.tsx#L198) | キーチェーン利用設定 | OS の鍵で設定と認証情報、その控えを保護。初期はオフ | 端末内 | 保存済みの設定・認証情報。録画全体は対象外 | 07 |
| C10 | [ローカルAPIの認証](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1590) | プライバシー設定から、認証の切り替えとキーの表示を撤去 | 保存値にかかわらず、API の呼び出し時に認証を確認する。画面の画像も同じ。通知用の API（11735番）にも同じキーが要る | 端末内 | API のキーを保持 | 07 |
| C11 | [ローカルAPIのLAN公開](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1590) | プライバシー設定から撤去 | 保存値にかかわらず、この端末からの接続だけを受け付ける。LAN への告知もしない | LAN から接続できない | 設定値を保持 | 07 |
| C12 | [保存期間に応じた自動削除](../crates/screenpipe-engine/src/retention.rs#L58) | 削除対象・日数。初期オフ、設定値14日 | 期限を過ぎたメディアのみ、または全記録を定期削除。記録の行がない画像も消す | 端末内 | メディアのみなら検索用テキストが残る | 08 |
| C13 | [指定した時間範囲の手動削除](../apps/screenpipe-app-tauri/components/settings/retention-settings.tsx#L242) | 直近数分またはタイムラインの選択範囲 | 確認後に対象期間の削除を要求。画像と動画のファイルも消す。範囲の外の画面は残す | 端末内 | 画面、音声、文字起こしなど。復元不可 | 03・08 |
| C14 | [キャッシュの手動消去](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L191) | ストレージ設定から撤去 | 呼び出さない | なし | 一時ファイル、古いログ、復元用ファイルを保持 | 08 |
| C15 | [会議単位の削除](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L127) | 会議の画面とともに撤去 | 会議の API はアプリでは404を返す | 端末内 | 会議とライブ発言を保持 | 13 |
| C16 | [記録のクラウド同期](../apps/screenpipe-app-tauri/lib/__tests__/old-service-egress.test.ts#L45) | タブと検索語を撤去 | 起動時の開始処理を撤去。同期の API はアプリでは404を返す | アプリからは接続しない | 同期設定と鍵を保持。転送済み記録の有無は未確認 | 28 |
| C17 | [パイプ定義の端末間同期](../apps/screenpipe-app-tauri/lib/old-service-settings.ts#L54) | アカウント画面とともに撤去 | 画面と処理を削除 | アプリからは接続しない | パイプ定義と同期設定を保持 | 28 |
| C18 | [メモリーの端末間同期](../apps/screenpipe-app-tauri/lib/old-service-settings.ts#L54) | アカウント画面とともに撤去 | 画面と処理を削除 | アプリからは接続しない | 保存した事実・好みと同期設定を保持 | 28 |
| C19 | [接続情報の端末間同期](../apps/screenpipe-app-tauri/lib/old-service-settings.ts#L54) | アカウント画面とともに撤去 | 画面と処理を削除 | アプリからは接続しない | 認証情報を含む接続設定を保持 | 28 |
| C20 | [記録のクラウドアーカイブ](../apps/screenpipe-app-tauri/lib/__tests__/old-service-egress.test.ts#L45) | タブと検索語を撤去 | 起動時の開始処理を撤去。アーカイブの API はアプリでは404を返す | アプリからは接続しない | 保管設定を保持。外部にある複製の有無は未確認 | 29 |
| C21 | [会議メモの編集・保存](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L127) | ホームから撤去 | 会議の API はアプリでは404を返す | なし | 保存済みの会議とメモを保持 | 13 |
| C22 | [会議中の入力内容の自動追記](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1617) | 録画設定から撤去 | 保存値にかかわらず追記しない | なし | 追記済みのメモを保持 | 13 |
| C23 | [複数の会議の結合](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L127) | 会議の画面とともに撤去 | 会議の API はアプリでは404を返す | なし | 結合済みの会議を保持 | 13 |
| C24 | [話者の名前・統合管理](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L127) | 設定から撤去。旧 URL は表示設定を開く | 話者の API はアプリでは404を返す | なし | 話者の名前と発言との対応を保持 | 14 |
| C25 | [発言ごとの話者の付け直し](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L127) | 会議の画面とともに撤去 | 話者の API はアプリでは404を返す | なし | 発言と話者の対応を保持 | 14 |
| C26 | [メモリーの手動管理](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L82) | ホームから撤去 | メモリーの API はアプリでは404を返す | なし | 保存された事実、好み、タグを保持 | 15 |
| C27 | [チャット履歴の保存・整理](../apps/screenpipe-app-tauri/components/standalone-chat.tsx#L6625) | 履歴の名前変更・削除 | 会話を保存し変更を反映 | 履歴操作は端末内。タイトル生成は E06 | 保存した会話と名前 | 05 |
| C28 | [記録への手動タグ付け](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L191) | タイムラインから撤去 | タグの API はアプリでは404を返す | なし | 登録済みのタグと対応関係を保持 | 03 |
| C29 | [画面収録へのオーバーレイ表示](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L826) | 表示設定から撤去 | 保存値にかかわらず、画面収録に映さない | なし | 設定値を保持 | 10 |

<a id="cat-d"></a>

## D　検索・閲覧・再生

| ID | 判断項目 | 画面表示 | バックグラウンド処理 | 外部通信 | 既存データ | 旧ID |
|---|---|---|---|---|---|---|
| D01 | [タイムラインの閲覧](../apps/screenpipe-app-tauri/components/rewind/timeline.tsx#L158) | 日付・時刻で画面をたどる | 対象時刻の記録を取得。非表示でも B03 は独立 | 端末内 | 時刻付きの画面記録 | 03 |
| D02 | [タイムラインの連続再生](../apps/screenpipe-app-tauri/components/rewind/timeline/timeline-controls.tsx) | タイムラインから撤去 | 音声を読み出さない。画面は1枚ずつ移動して見る | なし | 保存済みの画像と音声を保持 | 03 |
| D03 | [画面テキストの検索](../apps/screenpipe-app-tauri/lib/hooks/use-keyword-search-store.tsx#L177) | 語句・期間・アプリを指定 | 当日を含む通常検索は直近約1分を除く。文の途中にある日本語の言葉は見つからない | 端末内 | 画面文字、URL、検索索引 | 04 |
| D04 | [入力イベントの検索](../apps/screenpipe-app-tauri/components/rewind/__tests__/search-modal.test.tsx) | 検索から撤去 | 入力イベントを照会しない | なし | 保存済みの入力イベントを保持 | 04 |
| D05 | [タグによる記録検索](../apps/screenpipe-app-tauri/components/rewind/__tests__/search-modal.test.tsx) | 検索から撤去。# で始まる語は文字として検索 | タグの API はアプリでは404を返す | なし | 登録済みのタグと対応関係を保持 | 04 |
| D06 | [話者の検索](../apps/screenpipe-app-tauri/components/rewind/__tests__/search-modal.test.tsx) | 検索から撤去。@ で始まる語は文字として検索 | 話者の API はアプリでは404を返す | なし | 話者と発言を保持 | 04・14 |
| D07 | [過去のチャットの検索・再表示](../apps/screenpipe-app-tauri/components/rewind/search-modal.tsx#L622) | ホームの履歴、検索のチャット欄 | 既存の会話を絞り込んで開く | 閲覧は端末内 | C27 で保存した会話 | 04・05 |
| D08 | [メモリーの検索・閲覧](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L82) | ホームから撤去。タイムライン上の印もなし | メモリーの API はアプリでは404を返す | なし | C26 と E12 が保存した項目を保持 | 15 |
| D09 | [会議一覧と発言の閲覧](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L127) | ホームから撤去 | 会議の API はアプリでは404を返す | なし | 保存済みの会議とメモを保持 | 13 |
| D10 | [会議の再生](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L127) | 会議の画面とともに撤去 | 呼び出さない | なし | 記録済みのメディアを保持 | 13 |
| D11 | [画面内の文字のコピー](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L191) | タイムラインから撤去。画像のコピーは残る | 画面内の文字を選択、コピーしない。macOS のテキスト認識表示も使わない | なし | フレームのテキストを保持 | 03 |
| D12 | [会議のテキスト出力](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L127) | 会議の画面とともに撤去 | 呼び出さない | なし | 保存済みの会議とメモを保持 | 13 |
| D13 | [会議の動画出力](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L127) | 会議の画面とともに撤去 | 書き出しの API はアプリでは404を返す | なし | 書き出し済みの動画を保持 | 13 |
| D14 | [会話のMarkdown出力](../apps/screenpipe-app-tauri/components/standalone-chat.tsx#L6251) | チャットのコピー・ファイル保存 | 会話を Markdown に変換 | 端末内 | クリップボードや保存先の複製 | 05 |
| D15 | [ファイルのプレビュー](../apps/screenpipe-app-tauri/components/markdown.tsx#L46) | 撤去。チャットと通知のリンクは Finder でファイルの場所を示す | ファイルの中身は開かない | なし | 元ファイルを保持 | 追加 |

<a id="cat-e"></a>

## E　AI分析・業務改善提案

| ID | 判断項目 | 画面表示 | バックグラウンド処理 | 外部通信 | 既存データ | 旧ID |
|---|---|---|---|---|---|---|
| E01 | [AIモデルのプリセット管理](../apps/screenpipe-app-tauri/components/settings/ai-presets.tsx#L337) | 提供元は OpenAI と Anthropic。API キーとモデルを設定 | 使用するプリセットを保存・選択 | API キーを入れると、選んだ会社からモデル一覧を取得 | モデル名、接続先、API キー | 06 |
| E02 | [外部AIサービスへの直接接続](../apps/screenpipe-app-tauri/components/settings/ai-presets.tsx#L843) | OpenAI・Anthropic の API キーを指定 | 本人の API キーで推論を要求。ChatGPT のログインは選べない。保存済みでも使わない | 選択した提供元へ質問や記録抜粋などを渡し得る | 接続設定、送信済み入力の管理は提供元次第 | 06 |
| E03 | [旧クラウドのAIモデル接続](../apps/screenpipe-app-tauri/lib/old-service-settings.ts#L54) | 選択肢を撤去。保存済みのプリセットは一覧に出ない | 旧プリセットを除いて既定のモデルを選ぶ | 画面からは接続しない。Pi を有効にした場合だけ、無効なホストへモデル一覧を照会する | 旧プリセットと認証状態を保持 | 30 |
| E04 | [チャットでの質問と回答生成](../apps/screenpipe-app-tauri/src-tauri/src/pi.rs#L979) | ホーム・専用チャットから送信。回答は文章、表、コード、リンクだけを表示し、HTML、画像、動画・音声、図は描画しない | Pi を使って実行。`AIDESKBOT_ENABLE_PI=1` で起動したときだけ動き、標準の起動では無効。AI の道具は記録の検索と概要の2つだけ。コマンドの実行、ファイルの読み書き、PC にあるスキルや作業指示の読み込みはしない | E02 の OpenAI か Anthropic へ、質問と、Basic の規則で伏せた記録を送る。送る前の確認画面はない。Pi の取得で npm に接続 | 質問と回答の保存は C27 | 05 |
| E05 | [会議のAI要約](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L127) | 会議の画面とともに撤去 | 呼び出さない | なし | 会議のメモと過去の会話を保持 | 13 |
| E06 | [チャットタイトルの自動生成](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L76) | 設定を撤去 | 自動では命名しない。最初の質問の一部を会話名にする | 送信しない | 保存済みの会話名を保持 | 05・10 |
| E07 | [ホームのチャット候補](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L76) | チャットの候補と再取得を撤去 | 定期更新を撤去。画面からも作らない | なし | 保存しない | 追加 |
| E08 | [旧クラウドでの候補生成](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L76) | 「高度な AI」の設定を撤去 | 旧クラウドで生成する分岐を撤去 | 接続しない | 保存済みの設定値を保持 | 30 |
| E09 | [候補・タグからの自アプリ履歴除外](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L76) | 専用スイッチなし | E07・E10 とともに削除 | 照会は端末内 | 保存済みの画面履歴は残る | 追加 |
| E10 | [活動に基づく自動タグ付け](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L76) | 記録上のタグとして参照 | 定期処理を撤去。新しい自動タグは付かない | なし | 付与済みのタグを保持 | 追加 |
| E11 | [Apple Intelligenceの日次要約](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L68) | 接続画面とタイムラインから撤去 | 配布用のビルドから機能を除く。回答後の質問候補も撤去 | なし | 保存済みの要約を保持 | 追加 |
| E12 | [メモリーの自動生成](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L82) | メモリー画面とともに撤去 | 書き込み用パイプの導入・有効化に依存 | パイプのモデルと連携先次第 | 作成済みのメモリーを保持 | 15 |
| E13 | [タイムラインからチャットへの引き渡し](../apps/screenpipe-app-tauri/components/rewind/timeline.tsx#L637) | 選択時間帯について質問 | 画面の記録の抜粋を渡す。渡す文字は Basic の規則で伏せる。自動では送信しない | E04 の送信時に選択範囲が対象 | 選択範囲の記録と会話 | 03・05 |
| E14 | [質問へのファイル・画像添付](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L88) | ファイル選択、画像とファイルの貼り付け、ドロップを撤去 | 文字の貼り付けは使える | 選んだファイルや画像は送信しない。検索結果やタイムラインから渡すのは記録の文字だけで、画面の画像は渡さない（2026年12月25日） | 過去の会話に付いた添付を保持 | 05 |
| E15 | [エージェントによる音声・動画・画像分析](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L94) | 設定を撤去 | 保存済みの設定があっても、エージェント向け手順に含めない | 送信しない | 設定を保持 | 追加 |
| E16 | [業務改善の根拠となる記録検索](../apps/screenpipe-app-tauri/lib/pipe-suggestions.ts#L151) | ホームの「業務改善の提案」を開くと検索 | 直近24時間から30分ごとに見本を取り、最大16件を選ぶ。個人情報を端末内で伏せてから切り詰める | 検索も伏せる処理も端末内。送信は E17 | 時刻、アプリ、ウィンドウ、URL のホストとパス、本文抜粋、見本に現れた区間の数 | 23 |
| E17 | [業務改善案の生成依頼](../apps/screenpipe-app-tauri/components/improvement-suggestions.tsx#L74) | 送る内容と送り先を確認し、ボタンで送る。受け取った回答を新しい順に並べ、案ごとに「やる・やらない」を選ぶ。回答ごとに削除でき、直後なら元に戻せる | 最大3案を日本語で依頼。0件・検索失敗・未設定では送らない。自動登録・実行はしない。回答を案ごとに分けて端末に保存する | 指示と根拠だけを OpenAI か Anthropic へ直接送る。Pi は使わない。開発用の起動で2つの環境変数を渡したときだけ、試験用に NVIDIA の無料 API へ送る | 回答と「やる・やらない」を、保存先の `suggestions/` に回答ごとのファイルで保存。自動削除と範囲の削除では消えない。OpenAI と Anthropic のモデルでは未確認 | 23 |
| E18 | [AI接続の診断](../apps/screenpipe-app-tauri/components/settings/ai-presets.tsx#L498) | AI 設定のテスト操作 | 接続先とモデルを確認し試験メッセージを送る | OpenAI か Anthropic へ試験メッセージを送る | 接続設定、認証情報、診断結果 | 06 |
| E19 | [Ollamaによる端末内AI処理](../apps/screenpipe-app-tauri/lib/old-service-settings.ts#L36) | 選択肢を撤去。保存済みのプリセットは一覧に出ない | 使わない。接続確認は F29 | 接続しない | プリセットを保持 | 06 |
| E20 | [カスタムURLでのAI接続](../apps/screenpipe-app-tauri/lib/old-service-settings.ts#L36) | 選択肢を撤去。保存済みのプリセットは一覧に出ない | 使わない | 接続しない | URL と認証情報を保持 | 06 |

<a id="cat-f"></a>

## F　自動化・外部連携

| ID | 判断項目 | 画面表示 | バックグラウンド処理 | 外部通信 | 既存データ | 旧ID |
|---|---|---|---|---|---|---|
| F01 | [パイプの定義・編集](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | ホームと設定から撤去 | パイプの API はアプリでは404を返す | なし | 定義を保持 | 16 |
| F02 | [パイプの手動実行](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | ホーム、タイムライン、チャットから撤去 | パイプの API はアプリでは404を返す | なし | 定義と出力結果を保持 | 16 |
| F03 | [時刻によるパイプの定期実行](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | パイプの画面とともに撤去 | 起動時に予定の実行を始めない。保存済みの予定も動かない | なし | 予定と実行履歴を保持 | 16 |
| F04 | [イベントによるパイプの自動実行](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | パイプの画面とともに撤去 | イベントを受けても実行しない | なし | トリガーと実行履歴を保持 | 16 |
| F05 | [パイプの実行履歴・ログ閲覧](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | パイプの画面とチャットの一覧から撤去 | パイプの API はアプリでは404を返す | なし | 実行ログと結果を保持 | 16 |
| F06 | [パイプストアでの検索・導入](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | ホームと初回起動から撤去 | パイプの API はアプリでは404を返す | なし | 導入済みの定義を保持 | 17 |
| F07 | [パイプの公開・公開解除](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | ストアの画面とともに撤去 | パイプの API はアプリでは404を返す | なし | ローカル版を保持 | 17 |
| F08 | [連携先の一覧と接続状態の確認](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 設定、ホーム、チャットから撤去。旧 URL は表示設定を開く | 接続の API はアプリでは404を返す | なし | 連携先ごとの設定と認証情報を保持 | 18 |
| F09 | [導入済みパイプの自動更新](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 一般設定から撤去 | 更新しない | なし | 導入済みの定義と設定値を保持 | 16・17 |
| F10 | [外部リンクからのパイプ導入](../apps/screenpipe-app-tauri/components/deeplink-handler.tsx) | 撤去 | リンクを開いても導入しない | なし | 導入済みのパイプを保持 | 17 |
| F11 | [macOSカレンダーの予定取り込み](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L103) | 接続の画面とともに撤去 | 起動時の取得を撤去 | なし | 取得済みの予定と権限を保持 | 19 |
| F12 | [Googleカレンダーの予定取り込み](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L103) | 接続の画面とともに撤去 | 起動時の取得を撤去 | なし | 取得済みの予定と認証情報を保持 | 19 |
| F13 | [ICSフィードの予定取り込み](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L103) | 接続の画面とともに撤去 | 起動時の定期取得を撤去 | なし | 購読 URL と取得済みの予定を保持 | 19 |
| F14 | [Gmail連携](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 接続の API はアプリでは404を返す | なし | 認証情報を保持。送信済みのメールは変えない | 18 |
| F15 | [Googleドキュメント連携](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 接続の API はアプリでは404を返す | なし | 認証情報を保持。外部の文書は変えない | 18 |
| F16 | [Googleスプレッドシート連携](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 接続の API はアプリでは404を返す | なし | 認証情報を保持。外部のシートは変えない | 18 |
| F17 | [個人ブラウザーとの連携](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面と承認ダイアログを撤去 | ブラウザーの API はアプリでは404を返す | なし | 連携の承認を保持 | 18 |
| F18 | [内蔵ブラウザーでの操作](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | チャットのサイドバーを撤去 | 起動時の準備を撤去 | なし | 専用ブラウザーの状態を保持 | 追加 |
| F19 | [任意のMCPサーバーの利用](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | MCP サーバーの API はアプリでは404を返す | なし | URL、コマンド、認証情報を保持 | 18 |
| F20 | [外部AIへのローカルMCP設定の提供](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 設定を作らない | なし | 他アプリに貼り付け済みの設定は残る。記録 API の認証は C10 | 18 |
| F21 | [DeskRefitへのスキル取り込み](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 取り込まない | なし | 取り込み済みの手順ファイルを保持 | 18 |
| F22 | [外部エージェント用スキルの提供](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 出力しない | なし | 保存済みの手順を保持 | 18 |
| F23 | [外部エージェントへの記録転送](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 呼び出さない | なし | 接続設定を保持。送信先にある複製の有無は未確認 | 18 |
| F24 | [OpenClawのゲートウェイ接続](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 呼び出さない | なし | エンドポイントと認証設定を保持 | 18 |
| F25 | [ChatGPTのセッション連携](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 呼び出さない | なし | 認証セッションを保持 | 18 |
| F26 | [WhatsApp連携](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 起動時の自動再接続を撤去 | なし | 接続セッションを保持 | 18 |
| F27 | [Obsidianとの連携](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 呼び出さない | なし | 保管庫の場所とノートを保持 | 18 |
| F28 | [KrispへのMCP接続](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 接続の API はアプリでは404を返す | なし | 接続情報を保持。外部の会議記録は変えない | 18 |
| F29 | [ローカルAIサーバーの接続確認](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 照会しない | なし | サーバーの接続設定を保持 | 18 |
| F30 | [その他のOAuth連携](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 認証を始めない。トークンの定期更新も撤去 | なし | 連携先ごとの認証情報を保持 | 18 |
| F31 | [その他のAPIキー連携](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 接続の API はアプリでは404を返す | なし | 登録済みの設定とキーを保持 | 18 |
| F32 | [PlaudへのMCP接続](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 接続の API はアプリでは404を返す | なし | 接続情報を保持。外部の記録は変えない | 18 |
| F33 | [リモート同期の定期実行](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) | 接続の画面とともに撤去 | 起動時に定期処理を用意しない | なし | 実行間隔の設定を保持。転送済みの複製は F23 | 18 |

<a id="cat-g"></a>

## G　アカウント・契約・組織管理

11項目のうち4項目を整理済み。残る7項目は個別に選択できる。

- **ホームと設定**　[ホーム下部](../apps/screenpipe-app-tauri/app/home/page.tsx#L783)に「設定」を残し、[設定一覧](../apps/screenpipe-app-tauri/app/settings/navigation.ts#L6)から「アカウント」を外した。「ヘルプ」は12月23日に外した。旧アカウント・チーム・紹介設定の URL は[表示設定](../apps/screenpipe-app-tauri/app/settings/page.tsx#L41)に戻る。ホームの旧リンクはホームを開く。
- **起動エラー時**　[初回起動](../apps/screenpipe-app-tauri/components/onboarding/engine-startup.tsx#L740)と[サーバー停止時](../apps/screenpipe-app-tauri/app/overlay/page.tsx#L256)から同じ外部予約先を外した。サーバー起動の操作は残した。ログ送信は12月23日に外した。[トレイ](../apps/screenpipe-app-tauri/src-tauri/src/tray.rs#L817)でも予約用のイベント処理を撤去した。
- **共有機能**　チームの所属・権限の照会と、管理者によるモデル設定の共有を外した。内部の処理も削除した。

| ID | 判断項目 | 画面表示 | バックグラウンド処理 | 外部通信 | 既存データ | 旧ID |
|---|---|---|---|---|---|---|
| G01 | [旧アカウントの認証・ログアウト](../apps/screenpipe-app-tauri/lib/old-service-settings.ts#L54) | ログインとアカウントの画面を撤去 | 保存済みのアカウントを画面にもエンジンにも渡さない | 接続しない。外部からのリンクでもログインしない | 保存済みのセッション、認証情報を保持 | 24 |
| G02 | [プラン表示・アップグレード案内](../apps/screenpipe-app-tauri/src-tauri/src/tray.rs#L544) | トレイ、アカウント、録音、AI 設定、チャット、接続、会議、パイプの画面から撤去 | 契約状態の定期照会を撤去 | 接続しない | 契約状態を保持 | 27 |
| G03 | [契約手続き・決済](../apps/screenpipe-app-tauri/lib/old-service-settings.ts#L54) | アカウント画面とともに撤去 | 画面と処理を削除 | 接続しない | 契約情報を保持。外部契約の解除は別手続き | 27 |
| G04 | [アプリの利用資格判定](../apps/screenpipe-app-tauri/app/providers.test.tsx#L53) | サインインとプランによる制限を撤去 | 画面と起動処理の両方から判定を撤去。資格を理由に記録を止めない | なし | 保存設定、契約情報、既存記録を保持 | 27 |
| G05 | [【整理済み】チーム招待・管理サイトへの案内](../apps/screenpipe-app-tauri/e2e/specs/settings-sections.spec.ts#L54) | ホームと設定から案内を撤去 | 管理サイトを開く処理を撤去 | この案内からの外部遷移なし | 所属・権限と既存のチーム情報を保持 | 25 |
| G06 | [【整理済み】チーム向け相談予約](../apps/screenpipe-app-tauri/app/overlay/page.tsx#L256) | チーム設定と起動エラー時の予約ボタンを撤去 | トレイの予約処理も撤去。ログ送信は H22 | 予約サイトへの遷移なし | 外部の予約情報に変更なし | 25 |
| G07 | [チームへのモデル設定共有](../apps/screenpipe-app-tauri/components/settings/ai-presets.tsx#L1419) | 共有操作を撤去 | 共有する処理を呼び出さない | 接続しない | 共有済みの AI 設定、チーム情報を保持 | 06 |
| G08 | [【整理済み】紹介特典・招待リンク](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L244) | ホーム・設定・アカウントの紹介欄を撤去 | 紹介コードの取得とリンク生成を撤去 | 紹介コードの照会なし | 発行済みコードと共有済みリンクに変更なし | 26 |
| G09 | [【整理済み】紹介メールの送信](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L244) | 紹介メールの宛先入力と送信ボタンを撤去 | 紹介メールの送信処理を撤去 | 紹介先のアドレスを送信しない | 過去の送信記録に変更なし | 26 |
| G10 | [組織ポリシーによる設定制限](../apps/screenpipe-app-tauri/lib/hooks/use-enterprise-policy.ts#L32) | 管理対象の非表示・設定ロック | フックは固定値を返すため制限は無効 | 取得処理は固定値で完結 | 組織用の設定項目 | 34 |
| G11 | [所属チーム・権限の取得](../apps/screenpipe-app-tauri/lib/old-service-settings.ts#L54) | 表示なし | 所属と権限を取得しない | 接続しない | 所属情報、役割、端末の共有用暗号化キーを保持 | 25 |

<a id="cat-h"></a>

## H　アプリ設定・運用・保守

| ID | 判断項目 | 画面表示 | バックグラウンド処理 | 外部通信 | 既存データ | 旧ID |
|---|---|---|---|---|---|---|
| H01 | [ホームと設定への移動](../apps/screenpipe-app-tauri/app/home/page.tsx#L71) | ホーム、設定8区分、トレイ | 廃止した設定への直リンクは「表示」に戻る | 端末内 | 表示中のセクション | 10 |
| H02 | [設定項目の検索](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L191) | 設定から撤去 | 索引を読み込まない | なし | 対象のデータなし | 10 |
| H03 | [アプリの自動起動](../apps/screenpipe-app-tauri/components/settings/general-settings.tsx#L164) | 一般設定の自動起動 | OS ログイン時の起動を設定 | 起動後の各機能に依存 | OS の起動項目 | 10 |
| H04 | [表示テーマと文字サイズ](../apps/screenpipe-app-tauri/components/settings/display-section.tsx#L18) | テーマ、フォント。半透明表示は2026年12月25日に撤去 | 表示設定を各画面へ反映 | 端末内 | 表示設定。保存済みの半透明の設定値は使わない | 10 |
| H05 | [ウィンドウの挙動](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L826) | 表示設定から撤去 | 初期値に固定。タイムラインは macOS では全画面、チャットは最前面、閉じるボタンは最小化（Windows） | なし | 設定値を保持 | 10 |
| H06 | [キーボードショートカット](../apps/screenpipe-app-tauri/components/settings/shortcut-section.tsx#L19) | 操作ごとのキー割り当て | 登録したキーで対応操作を実行 | キー登録は端末内 | 既存の割り当て | 10 |
| H07 | [ショートカットの起動時案内](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L191) | 起動時と設定画面から撤去 | 起動時に表示しない | なし | 設定値を保持 | 10 |
| H08 | [電源に応じた負荷調整](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1590) | 録画設定から撤去 | 保存値にかかわらず「自動」で動く | なし | 設定値を保持 | 10 |
| H09 | [記録エンジンの状態確認・再起動](../apps/screenpipe-app-tauri/app/overlay/page.tsx#L159) | トレイの状態、オーバーレイの復旧操作 | 稼働状態を確認し手動で起動を再試行 | 端末内の API | 既存記録、稼働状態 | 追加 |
| H10 | [AI利用状況の集計](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L191) | 設定から撤去。旧 URL は表示設定を開く | 集計しない | なし | 会話と実行履歴を保持 | 09 |
| H11 | [画面・音声の記録停滞通知](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L121) | 実験的な停滞通知。画面だけが対象 | 画面の記録が止まった兆候を通知。音声を理由には出さない | 端末内 | 通知設定と記録の稼働状態 | 22 |
| H12 | [モニター変更通知](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L191) | 通知設定から撤去 | モニターの接続と取り外しを通知しない。画面の記録は新しい構成で続ける | なし | 設定値を保持 | 22 |
| H13 | [会議のライブノート案内](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L103) | 通知設定から撤去 | 会議を検出しないため出ない | 端末内 | 通知設定を保持 | 22 |
| H14 | [会議音声の未取得通知](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L103) | 撤去 | 監視を始めない | 端末内 | 通知設定を保持 | 22 |
| H15 | [ライブ文字起こしの停滞通知](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L103) | 撤去 | 監視を始めない | 端末内 | 通知設定を保持 | 22 |
| H16 | [パイプ実行に伴う通知](../apps/screenpipe-app-tauri/src-tauri/src/notifications/routes.rs#L31) | 通知設定と通知パネルから撤去 | パイプからの通知と、種類のない通知を捨てる | なし | 通知設定とミュート一覧を保持 | 22 |
| H17 | [業務改善の提案通知](../apps/screenpipe-app-tauri/components/settings/notifications-settings.tsx#L90) | オン・オフと間隔 | 記録に同意した翌日以降、直近24時間のうち3つ以上の時間帯に記録があれば通知。設定が未保存なら24時間ごと。オフの設定は守る。選ぶとホームの提案を開く | 通知時点ではモデルに送信しない | 通知設定、前回表示時刻、記録に同意した日時 | 22・23 |
| H18 | [アプリの更新通知](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L265) | 通知設定から撤去（2026年12月25日） | 案内しない | なし | 保存済みの通知設定を保持 | 22・32 |
| H19 | [アプリの自動更新](../apps/screenpipe-app-tauri/src-tauri/src/updates.rs#L29) | 一般設定、アプリのメニュー、トレイ、Dock から撤去（2026年12月25日） | ネイティブの更新確認は無効 | 配布設定の取得先は空 | 保存済みの更新設定を保持 | 32 |
| H20 | [製品分析用テレメトリ](../apps/screenpipe-app-tauri/lib/analytics.ts#L2) | プライバシー設定から撤去 | 保存値にかかわらず、画面側も記録エンジン側もイベントを捨てる | 送信しない | 設定値を保持 | 31 |
| H21 | [ヘルプ・旧サポートへのリンク](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L191) | ホーム、初回起動、エラー画面から撤去。旧 URL はホームを開く | 呼び出さない | 開かない | 対象のデータなし | 33 |
| H22 | [手動のログ送信](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L191) | ヘルプ、初回起動、サーバー停止時、チャット、エラー画面から撤去 | 呼び出さない。初回起動の「ログ」は端末内のフォルダを開く | 送信しない | 端末内のログを保持 | 33 |
| H23 | [モデル取得先のミラー設定](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1590) | 録画設定から撤去 | 保存値にかかわらず、標準の取得先を使う | ミラーに接続しない | 設定値を保持 | 10 |
| H24 | [チャットの思考欄の表示](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L94) | 設定を撤去 | 思考の内容を常に表示しない | 表示設定でモデルへの要求は変わらない | 保存済みの会話と設定を保持 | 10 |
| H25 | [アプリの手動更新確認](../apps/screenpipe-app-tauri/components/settings/general-settings.tsx#L90) | 「更新を確認」を撤去し、版の番号だけを表示（2026年12月25日） | 確認しない | なし | 現在の版 | 32 |

## 処理を分けて判断するための詳細

### 記録から検索まで（B・C・D）

1. [標準起動](../apps/screenpipe-app-tauri/scripts/dev.sh#L8)では `SCREENPIPE_DATA_DIR` が保存先を指定する。画像・音声などのメディアと [SQLite の記録](../crates/screenpipe-engine/src/bin/screenpipe-engine.rs#L705)を分けて扱う。初期値は [API ポート 3430、認証オン、LAN 待受オフ](../crates/screenpipe-config/src/recording.rs#L576)。[ウィンドウ制御用ポート 11735](../apps/screenpipe-app-tauri/src-tauri/src/isolation.rs#L8) とは用途が異なる。
2. 画面から抽出した文字、アプリ名、ウィンドウ名、URL は[全文検索の索引](../crates/screenpipe-db/src/migrations/20260415000000_frames_fts_external_content.sql#L45)に入る。画面検索は `GET /search/keyword` に `group=false` を指定する。[API 側](../crates/screenpipe-engine/src/routes/search.rs#L643)には近い結果をまとめる別の分岐もある。
3. 日本語の文の途中にある言葉は、検索で見つからない。`unicode61` の索引が、空白や記号で区切られた文字の並びを1つの単語として扱うため。[OCR で読んだ行](../crates/screenpipe-screen/src/apple.rs#L212)の間は区切るので、行や欄の先頭にある言葉は見つかる。2026年12月23日の修正より前の記録は、行がつながったまま残り、一覧の画面の言葉も見つからないことが多い（[現行仕様](./DeskRefit_現行仕様.md)）。
4. [記録エンジンの設定](../crates/screenpipe-engine/src/recording_config.rs#L376)では操作を画面取得の契機にする設定と、キー入力・クリップボード内容を保存する設定を分けている。アプリは[設定の変換](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1237)で、保存値にかかわらず保存する設定をオフにする。[イベントの保存判定](../crates/screenpipe-engine/src/ui_recorder.rs#L606)では除外対象も確認する。
5. 指定範囲の削除 C13 には[タイムラインで選択した範囲の削除](../apps/screenpipe-app-tauri/components/rewind/timeline/timeline-selection-toolbar.tsx#L38)と、ストレージ設定からの直近の記録の削除がある。保存期間による定期削除 C12、会議行の削除 C15 とは対象が異なる。

<a id="stop-audio"></a>

### 録音と会議の停止（B04・B09〜B20・B22・B25・B26、C15・C21〜C25、D06・D09・D10・D12・D13、E05、F11〜F13）

1. **画面**　ホーム、設定、トレイ、ショートカット、検索、タイムラインから、録音・会議・話者の操作と表示を外した。
2. **起動時の処理**　マイクの許可の監視、文字起こしモデルの取得、会議の監視、話者の識別、カレンダーの取り込みを始めない。
3. **エンジンに渡す設定**　[設定の変換](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1230)で、保存値にかかわらず録音と会議の検出をオフにする。録音が無効な間は、エンジンが[録音機器の開始を断る](../crates/screenpipe-audio/src/audio_manager/manager.rs#L1620)。
4. **ローカル API**　アプリ内のエンジンは、音声・会議・話者・書き出しの[経路に404を返す](../apps/screenpipe-app-tauri/src-tauri/src/server_core.rs#L30)。認証より前で断る。単独で起動するエンジンは対象外。
5. **既存データ**　録音、文字起こし、会議、メモ、話者、キーは消していない。保存期間による自動削除 C12 と範囲の削除 C13 は、以前のメディアにも働く。
6. **残る部品**　使わなくなった画面のファイルとアプリの命令は、2026年12月23日に削除した。エンジンの部品と DB の表は残る。

### 提案の通知から回答まで（H17 → E16 → E17）

| 段階 | 実装と判定条件 |
|---|---|
| 通知を予約 | [起動時](../apps/screenpipe-app-tauri/src-tauri/src/main.rs#L1138)は10秒待ってから[自動開始](../apps/screenpipe-app-tauri/src-tauri/src/pipe_suggestions_scheduler.rs#L209)する。[設定が未保存なら既定のオン](../apps/screenpipe-app-tauri/src-tauri/src/pipe_suggestions_scheduler.rs#L202)として扱い、オフの設定が保存されていれば始めない。 |
| 通知を表示 | [スケジューラー](../apps/screenpipe-app-tauri/src-tauri/src/pipe_suggestions_scheduler.rs#L168)は5分ごとに確かめる。記録に同意した日の翌日以降で、選んだ間隔（既定は24時間）が過ぎ、直近24時間のうち3つ以上の時間帯に記録があれば通知する。この段階では記録の中身を読まず、送信もしない。 |
| 画面を開く | macOS の通知のボタンは[アプリ本体の処理](../apps/screenpipe-app-tauri/src-tauri/src/commands.rs#L100)が受け取る。このボタンと[通知履歴](../apps/screenpipe-app-tauri/components/notification-bell.tsx#L325)は、[ホームの「業務改善の提案」](../apps/screenpipe-app-tauri/app/home/page.tsx#L459)を開く。ホームの項目からも開ける。 |
| 記録を取得 | [直近24時間を2時間ごとに区切り](../apps/screenpipe-app-tauri/lib/pipe-suggestions.ts#L151)、30分ごとに `GET /search` を `content_type=ocr`、`limit=3` で呼ぶ。区間ごとに、ほかの区間にも現れたウィンドウ、見本の多いウィンドウの順に優先し、最大12のウィンドウを選ぶ。選んだウィンドウの別の文字を最大4件加える。写した値が両方のウィンドウに見えるようにするため。見本に現れた区間の数も付けるが、作業の時間や回数は表さない。音声、キー入力、メモリーは含まない。 |
| 個人情報を伏せる | アプリ名、ウィンドウ名、URL、本文を[端末内の規則](../apps/screenpipe-app-tauri/lib/pipe-suggestions.ts#L139)で伏せ、その後で本文を切り詰める。URL はホストとパスだけを残す。人名、住所、社名、金額は伏せられない。処理に失敗したら送信できない。 |
| 送る前に確認 | [画面](../apps/screenpipe-app-tauri/components/improvement-suggestions.tsx#L74)に送り先、モデル、送る文字の全文を表示する。ボタンを押すまで送らない。 |
| 送信 | [指示と根拠だけ](../apps/screenpipe-app-tauri/lib/suggestion-request.ts#L139)を `api.openai.com` か `api.anthropic.com` へ直接送る。プリセットに保存した URL と独自の指示は使わない。OpenAI には保存しない指定を付ける。 |
| 試験用の送り先 | 開発用の起動（`next dev`）で、環境変数 `AIDESKBOT_TRIAL_NVIDIA_MODEL` と `NVIDIA_API_KEY` の両方があるときだけ、[`integrate.api.nvidia.com`](../apps/screenpipe-app-tauri/lib/suggestion-request.ts#L66) へ送る。保存したプリセットからは選べない。NVIDIA の利用条件が機密情報と個人データを禁じているので、架空のデータを映した記録にだけ使い、送る前の画面に注意を出す。配布用のビルドでは働かない。 |
| 結果ごとの表示 | 記録0件、検索失敗、伏せ字の失敗、AI の未設定では、理由を表示して送信ボタンを出さない。認証エラー、利用上限、提供元のエラー、接続エラー、空の回答、中止も区別して日本語で表示する。 |
| 回答 | [指示](../apps/screenpipe-app-tauri/lib/pipe-suggestions.ts#L178)では最大3件、根拠、未確認事項を求める。モデルが従う保証はない。各案を「案1」「案2」「案3」とだけ書いた行で始めるよう求め、[その行を目印に案ごとに分ける](../apps/screenpipe-app-tauri/lib/saved-suggestions.ts#L38)。目印がなければ全体を1件とする。回答は文字のまま表示し、画像やリンクを読み込まない。 |
| 保存 | 受け取った回答を、[保存先の `suggestions/` に、回答ごとの JSON ファイル](../apps/screenpipe-app-tauri/lib/saved-suggestions.ts#L102)で置く。中身は、受け取った日時、提供元とモデル、案ごとの文章と「やる・やらない」。送った根拠は入れない。書き込みは1件ずつ順に行い、別名で書いてから置き換える。画面を開くと新しい順に読み、読めないファイルは件数だけ表示する。保存に失敗した回答には、その旨を表示する。 |
| 選択と削除 | 案ごとに「やる」「やらない」を選ぶと、その場で保存する。もう一度押すと未選択に戻る。「削除」は確認なしでファイルを消し、直後に「元に戻す」を表示する。自動削除と範囲の削除は、このファイルを消さない。 |

模擬の通信による[送信内容のテスト](../apps/screenpipe-app-tauri/lib/__tests__/suggestion-request.test.ts)、[保存のテスト](../apps/screenpipe-app-tauri/lib/__tests__/saved-suggestions.test.ts)、[画面のテスト](../apps/screenpipe-app-tauri/components/improvement-suggestions.test.tsx)で確認した。合成データと NVIDIA の API のモデルで、回答と、案ごとに分かれるところまで確かめた。保存は、ファイルの読み書きを模擬して確かめただけで、実機では動かしていない。OpenAI と Anthropic のモデルでは未確認。

### DeskRefit 自身の記録を除外する範囲（C07・C29・E09）

macOS・Windows・Linux の[アクセシビリティによる文字取得](../crates/screenpipe-a11y/src/tree/mod.rs#L534)と、[検索結果](../crates/screenpipe-engine/src/routes/search.rs#L484)は、[共通のアプリ名一覧](../crates/screenpipe-config/src/app_identity.rs#L4)で DeskRefit 自身を判定する。どちらも開発版や旧版に該当するアプリ名を除外する。業務改善の根拠もこの検索結果から選ぶ。判定に使うのはアプリ名で、ブラウザーで開いた「DeskRefit の仕様書」のようなページはタイトルだけでは除外しない。

保存済みの履歴は削除しない。音声の文字起こしにはこの画面の除外条件は適用しない。チャット候補と自動タグ（E07・E10）を止めたため、それらに使っていた E09 の処理は呼ばれない。

画面画像には別の制御がある。macOS の[前面ウィンドウの選別](../crates/screenpipe-screen/src/capture_screenshot_by_window.rs#L608)や、[除外判定時にその回の記録を見送る処理](../crates/screenpipe-engine/src/event_driven_capture.rs#L1913)を確認した。画像に映り込む範囲は [ScreenCaptureKit に渡す除外対象](../crates/screenpipe-screen/src/capture_screenshot_by_window.rs#L920)、[保存済みのウィンドウ設定](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L994)、[オーバーレイの共有設定](../apps/screenpipe-app-tauri/src-tauri/src/window/show.rs#L1165)にも依存する。自アプリの画像が全経路で除外されるかは実機で未確認。

### 起動時のアカウント判定（G01・G04・G10）

利用資格による記録の停止は、画面と[起動処理](../apps/screenpipe-app-tauri/src-tauri/src/main.rs#L1153)の両方にあった。どちらも外したため、アカウントがなくても記録は止まらない。保存済みのアカウントは[画面に渡す前](../apps/screenpipe-app-tauri/lib/old-service-settings.ts#L54)と[エンジンに渡す前](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1219)に取り除く。[共通処理のテスト](../apps/screenpipe-app-tauri/app/providers.test.tsx#L53)は、開発用の省略が効かない条件で停止が呼ばれないことを確認する。署名した配布版での動作は未確認。

### 記録した文字と画像の送信（A03・C08）

検索 API の `filter_pii` は、[端末内の規則](../crates/screenpipe-engine/src/routes/search.rs#L795)で文字を伏せる。以前は伏せる前の文字を外部のサーバーへ送っていた。文字と画面画像の定期マスキングも端末内だけで動く。初回の起動確認は、保存済みの AI 設定があっても[端末内で組み立てた要約](../apps/screenpipe-app-tauri/components/onboarding/engine-startup.tsx#L351)だけを表示する。

<a id="stop-pipes"></a>

### パイプと外部接続の停止（A06、D15、F01〜F33、H16、G02）

1. **画面**　ホーム、設定、チャット、タイムライン、初回起動、通知から、パイプと接続の操作と表示を外した。過去のチャットは開ける。入力監視 A05 とブラウザーの URL 取得 B21 の案内は、プライバシー設定に移した。
2. **起動時の処理**　パイプの定期実行、認証トークンの更新、内蔵ブラウザーの準備、[WhatsApp への自動再接続](../crates/screenpipe-engine/src/server.rs#L897)を始めない。
3. **ローカル API**　アプリ内のエンジンは、パイプ・接続・MCP・ブラウザー・同期・アーカイブ・メモリーの[経路に404を返す](../apps/screenpipe-app-tauri/src-tauri/src/server_core.rs#L30)。認証より前で断る。単独で起動するエンジンは対象外。
4. **外部からの操作**　パイプを導入するリンクを受け付けない。外部サービスの認証を始める命令は、削除したので呼び出せない。種類のない通知の要求は表示しない。
5. **既存データ**　パイプの定義と実行結果、接続の設定、認証情報は消していない。容量はストレージ設定の「その他」に含まれる。
6. **残る部品**　使わなくなった画面のファイルとアプリの命令は、2026年12月23日に削除した。画面からシェルの命令を実行できる許可も外した。エンジンの部品と DB の表は残る。

外部のアカウントに与えた許可は、このアプリを止めても取り消されない。不要な場合は、各サービスの管理画面で取り消す。

### 固定した設定（B07・B08、C10・C11・C29、H05・H08・H20・H23）

以前の設定が残っていても、次の値で動く。設定の画面はない。設定値そのものは消していない。

| 設定 | 固定した値 | 決める場所 |
|---|---|---|
| コピーした内容、キー入力の保存 | 保存しない。どちらも画面取得の合図には使う | [エンジンに渡す設定](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1237) |
| ローカル API の認証 | 常に確認する。画面の画像と、通知用の API（11735番）も同じキーで確認する。キーを取得できない場合は要求を断る | [エンジンに渡す設定](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1240) |
| LAN への公開 | しない | [エンジンに渡す設定](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1241) |
| 負荷の調整 | 自動 | [エンジンに渡す設定](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1243) |
| モデルの取得先、製品分析 | 標準の取得先。分析は送らない | [エンジンに渡す設定](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1244) |
| ウィンドウの表示 | 画面収録に映さない。チャットは最前面。タイムラインは macOS では全画面 | [ウィンドウの固定値](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L829) |

<a id="old-ids"></a>

## 旧34項目の対応表

この表は旧IDからの逆引き用。複数の旧項目に含まれた操作は、同じ新IDを参照する。例えば画面と音声に共通の記録時間帯は B02 の一度だけ判断する。

| 旧ID | 旧項目 | 対応する新ID | 実装・検証箇所 |
|---|---|---|---|
| 01 | 画面記録 | B01、B02、B03、B04 | [取得契機](../crates/screenpipe-engine/src/event_driven_capture.rs#L243)・[対象判定](../crates/screenpipe-engine/src/event_driven_capture.rs#L2038) |
| 02 | 画面の文字抽出・OCR | B05、B06 | [抽出](../crates/screenpipe-capture/src/paired_capture.rs#L122)・[DB 登録](../crates/screenpipe-capture/src/paired_capture.rs#L324) |
| 03 | タイムライン | C13、C28、D01、D02、D11、E13 | [表示](../apps/screenpipe-app-tauri/components/rewind/timeline.tsx#L158)・[非表示時](../apps/screenpipe-app-tauri/app/home/page.tsx#L142) |
| 04 | 検索 | D03、D04、D05、D06、D07 | [検索要求](../apps/screenpipe-app-tauri/lib/hooks/use-keyword-search-store.tsx#L177)・[検索処理](../crates/screenpipe-engine/src/routes/search.rs#L638) |
| 05 | AI チャット | C27、D07、D14、E04、E06、E13、E14 | [送信](../apps/screenpipe-app-tauri/components/standalone-chat.tsx#L5325)・[起動条件](../apps/screenpipe-app-tauri/src-tauri/src/pi.rs#L1334) |
| 06 | AI モデル設定 | E01、E02、E18、E19、E20、G07 | [プリセット](../apps/screenpipe-app-tauri/components/settings/ai-presets.tsx#L1419) |
| 07 | プライバシー | C03、C04、C05、C06、C08、C09、C10、C11 | [除外と初期値](../crates/screenpipe-config/src/recording.rs#L555)・[マスキング](../apps/screenpipe-app-tauri/components/settings/privacy-section.tsx#L390) |
| 08 | ストレージ | C01、C02、C12、C13、C14 | [画面](../apps/screenpipe-app-tauri/components/settings/storage-section.tsx#L111)・[保持処理](../crates/screenpipe-engine/src/retention.rs#L58)・[削除のテスト](../crates/screenpipe-engine/src/retention.rs#L502) |
| 09 | 利用状況 | H10 | [停止のテスト](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L191) |
| 10 | 基本設定 | C29、E06、H01、H02、H03、H04、H05、H06、H07、H08、H23、H24 | [遷移](../apps/screenpipe-app-tauri/app/settings/page.tsx#L41)・[ホーム](../apps/screenpipe-app-tauri/app/home/page.tsx#L71) |
| 11 | 音声録音 | B02、B09、B10、B11、B12、B20 | [録音設定](../crates/screenpipe-config/src/recording.rs#L518)・[画面側の初期値](../apps/screenpipe-app-tauri/lib/hooks/use-settings.tsx#L423) |
| 12 | 文字起こし | B13、B14、B15、B25、B26 | [初期値](../crates/screenpipe-config/src/recording.rs#L521) |
| 13 | 会議メモ | B17、B18、B19、C15、C21、C22、C23、D09、D10、D12、D13、E05 | [停止のテスト](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L100)・[会議状態](../crates/screenpipe-engine/src/routes/meetings.rs#L116)・メモ |
| 14 | 話者の管理 | B22、C24、C25、D06 | [話者 API](../crates/screenpipe-engine/src/server.rs#L638)・発言 |
| 15 | メモリー | C26、D08、E12 | [メモリー API](../crates/screenpipe-engine/src/server.rs#L662) |
| 16 | パイプ | F01、F02、F03、F04、F05、F09 | [停止のテスト](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) |
| 17 | パイプストア | F06、F07、F09、F10 | [停止のテスト](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) |
| 18 | 外部連携 | F08、F14、F15、F16、F17、F19、F20、F21、F22、F23、F24、F25、F26、F27、F28、F29、F30、F31、F32、F33 | [停止のテスト](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L141) |
| 19 | カレンダー | F11、F12、F13 | 選択肢・Google 連携 |
| 20 | クリップボード記録 | B07 | [固定した値](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1238)・[記録条件](../crates/screenpipe-engine/src/recording_config.rs#L383) |
| 21 | キー入力記録 | B08 | [固定した値](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1237)・[記録条件](../crates/screenpipe-engine/src/recording_config.rs#L385) |
| 22 | 通知 | H11、H12、H13、H14、H15、H16、H17、H18 | [通知設定](../apps/screenpipe-app-tauri/components/settings/notifications-settings.tsx#L20)・[頻度](../apps/screenpipe-app-tauri/components/settings/notifications-settings.tsx#L96) |
| 23 | 業務改善の提案 | E16、E17、H17 | [通知](../apps/screenpipe-app-tauri/app/notification-panel/page.tsx#L162)・[検索と指示](../apps/screenpipe-app-tauri/lib/pipe-suggestions.ts#L151)・[送信](../apps/screenpipe-app-tauri/lib/suggestion-request.ts#L139) |
| 24 | 旧アカウント | G01 | [保存値の遮断](../apps/screenpipe-app-tauri/lib/old-service-settings.ts#L54)・[取得処理](../apps/screenpipe-app-tauri/lib/hooks/use-settings.tsx#L868)・[設定一覧](../apps/screenpipe-app-tauri/app/settings/navigation.ts#L6) |
| 25 | チーム招待 | G05、G06、G11 | [ホーム](../apps/screenpipe-app-tauri/app/home/page.tsx#L777)・[初回起動](../apps/screenpipe-app-tauri/components/onboarding/engine-startup.tsx#L740)・[サーバー停止時](../apps/screenpipe-app-tauri/app/overlay/page.tsx#L256)・[トレイの処理](../apps/screenpipe-app-tauri/src-tauri/src/tray.rs#L817) |
| 26 | 紹介特典 | G08、G09 | [設定一覧](../apps/screenpipe-app-tauri/app/settings/navigation.ts#L6)・[画面に戻っていないことのテスト](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L244) |
| 27 | プラン・決済 | G02、G03、G04 | [トレイ](../apps/screenpipe-app-tauri/src-tauri/src/tray.rs#L544)・[起動判定のテスト](../apps/screenpipe-app-tauri/app/providers.test.tsx#L53) |
| 28 | クラウド同期 | C16、C17、C18、C19 | [呼び出しがないことのテスト](../apps/screenpipe-app-tauri/lib/__tests__/old-service-egress.test.ts#L45) |
| 29 | クラウドアーカイブ | C20 | [呼び出しがないことのテスト](../apps/screenpipe-app-tauri/lib/__tests__/old-service-egress.test.ts#L45) |
| 30 | Screenpipe Cloud | B16、E03、E08 | [AI](../apps/screenpipe-app-tauri/lib/old-service-settings.ts#L36)・[音声](../apps/screenpipe-app-tauri/src-tauri/src/store.rs#L1310) |
| 31 | テレメトリ | H20 | [フロントエンド](../apps/screenpipe-app-tauri/lib/analytics.ts#L1)・[エンジン](../crates/screenpipe-engine/src/analytics.rs#L1) |
| 32 | アプリの自動更新 | H18、H19、H25 | [一般設定](../apps/screenpipe-app-tauri/components/settings/general-settings.tsx#L179)・[無効化](../apps/screenpipe-app-tauri/src-tauri/src/updates.rs#L234)・[配布設定](../apps/screenpipe-app-tauri/src-tauri/tauri.prod.conf.json#L53) |
| 33 | ヘルプ・旧サポート | H21、H22 | [停止のテスト](../apps/screenpipe-app-tauri/lib/__tests__/stopped-features.test.ts#L191) |
| 34 | Enterprise ライセンス | G10 | [固定値](../apps/screenpipe-app-tauri/lib/hooks/use-enterprise-policy.ts#L32)・[設定側](../apps/screenpipe-app-tauri/app/settings/page.tsx#L69) |

<a id="entry-points"></a>

## 入口からの照合

[設定の表示分岐](../apps/screenpipe-app-tauri/app/settings/page.tsx#L79)の8区分と、[アプリのページ](../apps/screenpipe-app-tauri/app/page.tsx#L7)11件を照合した。以下は入口ごとの主な参照先。画面の数は判断項目数に加算しない。[ホーム内の各タブ](../apps/screenpipe-app-tauri/app/home/page.tsx#L453)、[トレイ](../apps/screenpipe-app-tauri/src-tauri/src/tray.rs#L584)も同じ ID を使う。

| 種別 | 入口 | 主な判断項目 |
|---|---|---|
| 設定 | `general` | A01、E06、H03・H19・H25 |
| 設定 | `display` | D01、H04 |
| 設定 | `ai` | E01・E02・E18〜E20 |
| 設定 | `recording` | B03 |
| 設定 | `shortcuts` | H06 |
| 設定 | `privacy` | A05、B02・B21、C03〜C06・C08・C09 |
| 設定 | `storage` | C01・C02・C12・C13 |
| 設定 | `notifications` | H11・H17・H18 |
| 画面 | `/` | [遷移中の空ページ](../apps/screenpipe-app-tauri/app/page.tsx#L35)。固有の機能はない |
| 画面 | `/home` | H01、D01・D07、E04・E17 |
| 画面 | `/onboarding` | A01〜A03 |
| 画面 | `/permission-recovery` | A04 |
| 画面 | `/settings` | H01 と上記の8区分 |
| 画面 | `/chat` | C27、D14、E04・E13 |
| 画面 | `/search` | D03・D07 |
| 画面 | `/overlay` | D01、H09 |
| 画面 | `/notification-panel` | H17 |
| 画面 | `/shortcut-reminder` | H07。どこからも開かない |
| 画面 | `/viewer` | D15。どこからも開かない |

### 接続先の照合

接続の画面は12月23日に撤去した。以下は撤去前の一覧で、設定と認証情報が残る接続先を調べるために残す。

固定の接続一覧にある26種類を下表で一度ずつ照合した。実際の表示は OS や接続状態などで変わる。同じ機能でも提供元によって方針が異なる場合は、提供元名と希望を判断メモに記入する。

| 種別 | コード上の接続名 | 判断対象 |
|---|---|---|
| 接続 | `input-monitoring`・`voice-memos` | A05・A06 で各権限の案内 |
| 接続 | `browser-url` | B21 でブラウザーの URL 取得 |
| 接続 | `apple-intelligence` | E11 とともに撤去 |
| 接続 | `apple-calendar`・`google-calendar`・`ics-calendar` | F11・F12・F13 で予定の取り込み |
| 接続 | `gmail`・`google-docs` | F14・F15 で各サービスの読み書き |
| 接続 | `custom-mcp`・`skills` | F19・F21 で外部サーバーとスキルの取り込み |
| 接続 | `warp`・`anythingllm`・`msty` | F20 で外部 AI への MCP 設定の提供 |
| 接続 | `openclaw`・`hermes` | F20・F22・F23・F33 が共通。F24 は OpenClaw 専用 |
| 接続 | `chatgpt`・`whatsapp`・`obsidian` | F25・F26・F27 でセッションや保管庫への接続 |
| 接続 | `krisp`・`plaud` | F28・F32 で外部会議サービスに接続 |
| 接続 | `ollama`・`lmstudio` | F29 でローカル AI の接続確認。モデルの利用（E19・E20）は撤去 |
| 接続 | `notion`・`linear`・`perplexity` | F08 に一覧表示。API で対応する連携があれば F30・F31 で認証 |

実行時に追加される接続先は、専用の設定があるものを優先し、Google スプレッドシートを F16、個人ブラウザーを F17 に置いた。内蔵ブラウザー F18 は一覧に出ない。その他の接続先は OAuth 対応なら F30、それ以外は F31 に分類する。

## 調査方法と確認範囲

2026年12月20日調査。対象はローカルの `main`、コミット `bf7bcc56e3db2b97878800dbb70c519d3a25a316` を基にした macOS 開発版。同日の名称整理、自アプリの除外修正、勧誘・予約・紹介機能の整理を含む。[現行仕様と実機確認記録](./DeskRefit_現行仕様.md)も参照。

**2026年12月22日の追補**　段階1の改修に合わせて、対象の行と「起動時のアカウント判定」「記録した文字と画像の送信」を書き直し、変更したファイルへの行リンクを直した。確認方法は自動テストと呼び出し元の検索。アプリの起動、E2E、配布版のビルドは行っていない。以下の調査方法とテスト件数は12月20日時点のもの。

**2026年12月23日の追補**　段階2の改修（業務改善の提案の画面、伏せ字の追加、提供元を OpenAI と Anthropic に限定、止めた機能）に合わせて、対象の行とリンクを直した。その後、使われなくなったコードを削除した。リンク先のファイルを削除した行は、止めたことを確かめるテストへのリンクに替えた。AI への通信はすべて模擬で確認し、実モデルの回答、アプリの起動、E2E、配布版のビルドは確認していない。

**2026年12月23日の追補2**　段階3の改修（録音と会議の停止）に合わせて、対象の行と「録音と会議の停止」を書き直した。確認方法は自動テストで、アプリの起動、実際の録音、E2E は行っていない。

**2026年12月23日の追補3**　段階4の改修（パイプと外部接続の停止）に合わせて、対象の行と「パイプと外部接続の停止」を書き直した。確認方法は自動テストで、アプリの起動、実際の外部サービス、E2E は行っていない。

**2026年12月23日の追補4**　段階5の改修（残りの画面の撤去と設定値の固定）に合わせて、対象の行と「固定した設定」を書き直した。あわせて、全リンクの行番号を変更後のファイルに合わせた。確認方法は自動テストで、アプリの起動と E2E は行っていない。

**2026年12月23日の追補5**　止めた機能の画面、アプリの命令、テストを削除した。これらを指していたリンクは、当時の記録として文字だけを残した。

- **分類の範囲**　旧34項目と主要な画面・設定から確認した整理候補、画面を隠しても残る関連処理を対象とした。分類は主な目的で一意に決める。画面の場所や利用される機能は参照情報として扱う。個々の設定値、外部サービスが動的に返す全接続先、開発用 CLI、未公開 API、配布版固有の経路は個別に数えていない。
- **一覧の検証**　旧IDの対応・新IDと名称の重複・設定とページの対応・固定接続名・コード参照を検査した。会議削除の連動は、一時的なメモリー上の SQLite に会議2件と発言を用意し、実装の削除 SQL とテーブル定義を用いて、外部キーが有効な場合と無効な場合を確認した。実データは使用していない。
- **判定の限界**　画面に選択肢があること、コードに呼び出しがあること、実機で完了したことを区別した。記載した通信は各機能が直接扱う範囲で、端末全体の通信監査は行っていない。
- **REA で確認した宣言**　`inspect_plist` で [Info.plist](../apps/screenpipe-app-tauri/src-tauri/Info.plist#L5) の画面収録、マイク、システム音声、カレンダー、リマインダーの用途説明と、[entitlements.plist](../apps/screenpipe-app-tauri/src-tauri/entitlements.plist#L5) の音声入力、ユーザー選択ファイル、カレンダー、Apple Events などの指定を確認した。ソースにある宣言からは、署名済みアプリに付与された権限や端末での許可状態は判定できない。
- **静的解析**　ホーム、設定一覧・検索・表示、アカウント、チーム取得、初回起動、オーバーレイ、通知パネル、提案処理、チャット連携、分析イベント処理の12ファイルを TypeScript から一時的に JavaScript へ変換し、REA の `analyze_javascript_application` で12件とも構文解析した。対象外の依存関係や動的呼び出しは解析結果だけで確定できないため、表のリンク先の TypeScript、Rust、SQL、設定ファイルを直接照合した。
- **自動テスト**　一時的なホームとデータディレクトリを使い、型チェックと下記の計804件が通過した。テスト内で置き換えた通信やネイティブ処理は実サービスの動作を保証しない。
- **画面の確認**　通信とネイティブ処理をテスト用に置き換え、1280×800 と 840×640 のブラウザーで確認した。ホームの折りたたみ、設定検索、ログイン前後、旧設定 URL、起動失敗時の操作を確認した。
- **今回未確認**　実際の画面・音声収録、実モデルの回答、クラウド同期、決済、外部サービスの稼働、署名・配布ビルド、Windows・Linux の実機挙動。macOS 配布ビルドには [ffmpeg の検証済み取得元が未確定](../apps/screenpipe-app-tauri/scripts/pre_build.js#L705)という別の制約がある。

| 実行環境 | 対象テストと主な確認箇所 | 通過 |
|---|---|---|
| Vitest | フロントエンド54ファイル。招待の抑止とモデル共有（12月23日に削除）、設定検索、[提案](../apps/screenpipe-app-tauri/lib/__tests__/pipe-suggestions.test.ts)、[チャットの送信先判定](../apps/screenpipe-app-tauri/lib/chat-utils.test.ts)、[会話履歴の抽出](../apps/screenpipe-app-tauri/lib/__tests__/chat-utils.test.ts)、利用資格（12月23日に削除）、起動画面（12月23日に削除）、会議の文脈、予定取得ほか | 614 件 |
| Bun | フロントエンド15ファイル。会議状態、音声の重複除去ほか | 185 件 |
| Rust | [トレイ](../apps/screenpipe-app-tauri/src-tauri/src/tray.rs#L817)のツールチップ表示 | 5 件 |
