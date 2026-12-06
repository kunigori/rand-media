# rand. (`rand-media`)

ランドセル専門WEBメディア **「rand.」**（親子で見つける、6年間の相棒。）のリポジトリです。

> **現在のステータス**: Phase 0（設計確定・リポジトリ準備）完了待ち。アプリケーション実装および本番デプロイは Phase 1 以降で段階的に実施します。

---

## コンセプトと基本方針

- **メディア名・ロゴ**: `rand.`（小文字＋ピリオド、`Archivo 800 30px/1 letter-spacing: -.06em`）
- **デザイン**: Editorial Pop（バターイエロー `#F5DA79` 基調＋カテゴリ色、白基調、SPファースト、PCレスポンシブ＋記事中央、上部ヘッダーのみ）
- **運営体制**: 1人＋Antigravity（Git-First、初期 CMS・会員・独自管理画面なし）
- **収益モデル**: メーカー直接の純広告・編集型ネイティブ広告・年間契約（ASP依存なし、編集と広告の分離）
- **技術構成**: Astro + TypeScript (`strict`) + Tailwind CSS v4 (`@tailwindcss/vite`) + MDX + Content Collections/Zod + Cloudflare Workers Static Assets（Pages 不採用）+ R2（private/public 分離）+ D1（UGC・アンケート・配信停止リスト）

---

## ドキュメント構成（正本と補足）

本プロジェクトの仕様は `docs/` 配下に集約されています。全体の索引は [docs/README.md](docs/README.md) を参照してください。

### 承認済み正本（変更には人間承認が必須）

| ファイル | 管轄領域 |
|---|---|
| [docs/MASTER_SPEC.md](docs/MASTER_SPEC.md) | 事業方針・収益・URL・技術構成・データ契約・権利・SEO/分析 |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | ロゴ・タイポグラフィ・カラー・レイアウト・UIコンポーネント・ページテンプレート・広告枠 |
| [docs/BUILD_PROMPTS.md](docs/BUILD_PROMPTS.md) | 開発フェーズ（Phase 0〜1-F）・共通指示・受入テスト（T01〜T15） |
| [docs/OPERATIONS_PLAYBOOK.md](docs/OPERATIONS_PLAYBOOK.md) | 日常運営・編集基準・運用プロンプト（T01〜T14）・障害/停止/復旧手順 |
| [docs/references/randoseru_design_preview.html](docs/references/randoseru_design_preview.html) | 承認済みデザインプロトタイプ（視覚基準） |

### AIエージェント向けルール

- [AGENTS.md](AGENTS.md) — 開発・編集・画像・インフラ・分析・UGC管理モード別の変更範囲と禁止事項

---

## 開発フェーズ計画

| フェーズ | 内容 | 状態 |
|---|---|---|
| **Phase 0** | 設計確定・リポジトリ準備・公式技術互換性調査・仕様表と決定ログ整備 | 実施中（承認待ち） |
| **Phase 1-A** | 最小サイト（Astro + Workers Static Assets）と CI/CD・非公開 preview 基盤 | 未着手 |
| **Phase 1-B** | コンテンツ・画像権利（R2）・D1/UGC データ基盤と厳格バリデーション | 未着手 |
| **Phase 1-C** | Editorial Pop デザインシステム・主要レイアウト・非公開デザインプレビュー | 未着手 |
| **Phase 1-D** | 全 P0 URL・年度切替・静的検索・展示会・回遊・SEO 実装 | 未着手 |
| **Phase 1-E** | 広告4枠・Server Islands 期間制御・GA4計測・媒体資料/運営ページ | 未着手 |
| **Phase 1-F** | 実運用試験・復旧演習・公開可否判定（人間承認後に本番公開） | 未着手 |

---

## 想定コマンド一覧（Phase 1 以降で順次実装）

> 現時点（Phase 0）では `package.json` 未作成のため実行不可です。Phase 1-A〜1-B で順次整備します。

| コマンド | 目的 | 導入フェーズ |
|---|---|---|
| `npm ci` | 依存関係の厳密インストール（lockfile 固定） | Phase 1-A |
| `npm run dev` | ローカル開発サーバー起動 | Phase 1-A |
| `npm run check` | `astro check` および TypeScript 型検査 | Phase 1-A |
| `npm run build` | 本番向けビルド（必須検証ゲート接続） | Phase 1-A |
| `npm run validate:content` | コンテンツ・参照・年度・PR・画像権利・MDX AST 検証 | Phase 1-B |
| `npm run test:unit` | 日時境界・権利判定・広告判定・スキーマ単体テスト | Phase 1-B |
| `npm run test:e2e` | Playwright による画面幅・UI・検索・年度・広告・SEO 検証 | Phase 1-A / 1-C〜1-E |
| `npm run check:links` | 内部・外部リンク検査 | Phase 1-B |
| `npm run upload:media` | ローカル画像変換・dry-run・R2 登録/公開 CLI | Phase 1-B |
| `npm run import:reviews` | 人間承認済み口コミ CSV の D1 取込（dry-run 対応） | Phase 1-B |
| `npm run export:public-reviews` | 承認済み・匿名化済み口コミスナップショット生成 | Phase 1-B |

---

## リポジトリ運用上の原則

- UGC 原本・同意証憑・契約金額・個人情報（PII）・秘密鍵・`.env` / `.dev.vars` は Git にコミットしない。
- テスト用 fixture は本番コレクション（`src/content/`）から分離し、公開ビルドに含めない。
- 変更は作業ブランチ → PR → 自動検証・非公開 preview → 人間承認 → `main` の流れを徹底する。
