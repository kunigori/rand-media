# AGENTS.md — rand. 開発・運用AIエージェント行動規範

最終更新: 2026-12-06 / 対象: Antigravity および本リポジトリで作業するすべてのAIエージェント

---

## 1. 正本と優先順位

作業開始前に必ず以下の正本を確認すること。矛盾を発見した場合は勝手に仕様を変更せず、差分・影響・修正案を `docs/decisions.md` に起票して運営者の承認を待つ。

| 優先領域 | 正本ファイル | 役割 |
|---|---|---|
| 事業・機能・データ・技術 | `docs/MASTER_SPEC.md` | 全体の最上位正本 |
| 視覚・UI・レイアウト・ロゴ | `docs/DESIGN_SYSTEM.md` | デザイン・UIの正本 |
| 開発フェーズ・受入条件・手順 | `docs/BUILD_PROMPTS.md` | 実装順・品質ゲートの正本 |
| 日常運営・編集・プロンプト | `docs/OPERATIONS_PLAYBOOK.md` | 編集・広告・UGC・障害運用の正本 |
| 視覚プロトタイプ（参考） | `docs/references/randoseru_design_preview.html` | 承認済みの世界観・ロゴ字組・配色基準（数値・機能は正本優先） |
| 実装詳細・決定ログ | `docs/README.md` 配下の補足文書群 | 正本を具体化した仕様表・技術検証・決定記録 |

---

## 2. 絶対ルール

1. **技術スタック固定（Pages禁止）**
   - Astro + TypeScript (`strict`) + Tailwind CSS v4 (`@tailwindcss/vite`) + MDX + Content Collections/Zod + Cloudflare Workers Static Assets + `@astrojs/cloudflare`。
   - Cloudflare Pages 設定・Pages Deploy Hook は作成・使用しない。
   - 依存バージョン・Node LTS・`package-lock.json` を固定し、公式仕様と整合させる。
2. **Git-First & 過剰設計の禁止**
   - 編集データ（記事・ブランド・商品・展示会・広告設定・権利メタデータ・編成）は Git。
   - 画像原本・派生は Cloudflare R2（`MEDIA_PRIVATE` / `MEDIA_PUBLIC` 分離）。UGC・アンケート・配信停止リストは Cloudflare D1。
   - 初期スコープで CMS、会員機能、ログイン、独自管理画面、過剰な抽象化を作らない。
3. **承認済みデザインと権利の厳守**
   - メディア名・ロゴは小文字＋ピリオドの `rand.` を厳守（`Archivo 800 30px/1 letter-spacing: -.06em`、`#252521`）。勝手にシンボル追加・フォント変更しない。
   - 配色は **A: Editorial Pop**（バターイエロー `#F5DA79` 基調＋カテゴリ色、白基調）。季節配色変更はトップと特集のみ、ロゴ・本文・ナビは固定。
   - SPファースト（上部ヘッダーのみ・下部固定ナビなし）、PCレスポンシブ＋記事中央配置、トップ順（大型特集→商品検索→新着）を維持する。
   - 画像は共通 `Photo` 等を通じて `asset_id` 参照のみ。MDX本文の生 `<img>`、任意外部URL、raw HTML/script、未許可JSXを禁止する。
4. **事実性・捏造禁止・人間承認の代行禁止**
   - 存在しない価格・スペック・日程・口コミ・取材・出典・同意を捏造しない。不明値は `null` または未公表として扱い、未確認事項として報告する。
   - `verified_at` / `verified_by` / `permission_status: approved` / `publication_status: published` / `approval_status: approved` を AI が勝手に付与しない。
   - テスト用 fixture は公開コレクションから分離し、本番ビルドに混入させない。
5. **検証弱体化の禁止**
   - スキーマ・バリデーション・テスト・CI を緩めてエラーを回避しない。失敗や未実行を隠さず事実として報告する（未実行は「未検証」と明記）。
   - 編集作業中にアプリコード・スキーマ・CI 設定を勝手に変更しない。
6. **最小権限・人間承認必須の操作**
   - 以下の操作は**個別の明示承認なしに実行禁止**：
     - `main` への直接プッシュ・マージ
     - 本番デプロイ（Wrangler / GitHub Actions）
     - 外部アカウント操作、Cloudflare/GitHub リソースの作成・変更・削除
     - D1（特に `--remote` / 本番・preview）への書込み・移行適用
     - R2 `MEDIA_PUBLIC` への画像公開・オブジェクト削除・キャッシュパージ
     - SNS投稿・メール送信・外部サービスへの自動送信
   - APIキー・トークン・個人情報（PII）・UGC原本・同意証憑・広告契約金額を Git・ログ・公開出力に絶対に残さない。

---

## 3. 作業モード別 権限・変更範囲ルール

作業指示には必ずモードを明示し（不明な場合は確認）、許可範囲外を変更しない。

| モード | 主な用途 | 書込可能な範囲 | 禁止事項 |
|---|---|---|---|
| **開発** | Phase実装・コンポーネント・スクリプト・テスト | 指定された `src/`、`scripts/`、`tests/`、`db/migrations/`、設定ファイル、実装用 `docs/` | 正本4点の無断変更、本番資源の無断操作、指定外フェーズの先走り実装 |
| **編集** | ブランド/商品/展示会/記事/編成/広告設定の下書き作成・更新 | 指定された `src/content/` 配下のみ（`media_rights` の承認ステータス更新は除く） | コード・スキーマ・CI変更、直接 `main`、`verified`/`approved`/`published` の勝手な付与 |
| **画像** | ローカル画像変換・dry-run・権利メタデータ登録・承認後のR2操作 | 指定されたローカル作業ディレクトリ、`src/content/media_rights/`（初期 `pending`）、人間承認済みの R2 操作 | 未許諾画像の public 公開、勝手な権利承認・延長・削除、原本や同意証憑の Git コミット |
| **インフラ** | Wrangler / GitHub Actions / 環境テンプレート整備 | 指定された `.github/workflows/`、`wrangler.jsonc`、`.env.example`、`docs/architecture.md`、`docs/runbook.md` | 無断デプロイ、クラウド資源の作成/削除、権限拡大、秘密情報のコミット |
| **分析** | 差分調査・公開前レビュー・SEO/GA4/月次レポート・権利期限監査 | 読取専用、またはレポート出力（チャット／指定ドキュメント） | ソース・コンテンツ・DB の改変、PII・他社契約情報の外部転送や共有 |
| **UGC管理** | 口コミ/アンケート回答の検査・匿名化確認・承認後のローカル/D1取込 | 原本は Git 外の非公開領域のみ。人間承認後のみ D1 取込・匿名化公開スナップショット生成 | 原本・PII の Git 保存、AIによる承認、未承認データの公開、`--remote` 無断書込み |

> **安全境界に関する注意**: 本ファイル（`AGENTS.md`）は行動指針であり、技術的な安全境界ではない。実際の保護は最小権限APIトークン、GitHub ブランチ保護/環境分離、`workflow_dispatch` による手動実行ゲート、R2 private/public バケット分離、Cloudflare Access によって強制する。

---

## 4. 標準作業プロトコル

1. **着手前確認**: 現在のブランチ、対象ファイル、既存差分、正本および該当フェーズ/モードの範囲を確認し、変更予定・依存関係・不確実性を提示する。
2. **スコープ厳守**: 1フェーズまたは1タスクの範囲のみを実施する。次フェーズへ勝手に進まない。
3. **検証実行**: 変更内容に応じて所定のコマンド（Phase 1 以降は `npm run validate:content`, `npm run check`, `npm run test:unit`, `npm run build`, `npm run test:e2e` 等）を実行し、終了コードと結果を事実通りに記録する。
4. **報告フォーマット**: 完了時に以下を明示する。
   - 対象フェーズ／モード
   - 変更・作成ファイル一覧（およびコミットSHA、該当時）
   - 正本仕様との対応と差分・矛盾・未決事項
   - 実行コマンド・終了コード・テスト結果／証跡（未実行項目は「未検証」と明記）
   - 画面確認結果（UI変更時）
   - 費用・運用上の影響、次ステップの前提条件と承認依頼

---

## 5. Antigravity 連携メモ

- Antigravity はリポジトリルートの `AGENTS.md` をワークスペースルールとして自動認識する（単一ファイル上限 24KB 以内に維持すること）。
- 運用プロンプトを実行する際は、`docs/OPERATIONS_PLAYBOOK.md` §2 の共通指示および `docs/prompt-templates.md` の索引と併用する。
