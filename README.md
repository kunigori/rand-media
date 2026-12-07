# rand. (`rand-media`)

ランドセル専門WEBメディア **「rand.」**（親子で見つける、6年間の相棒。）のリポジトリです。

> **現在のステータス**: Phase 1-F（実運用リハーサル・復旧演習・公開安全性監査・公開可否判定レポート）完了・PRレビュー待ち。技術・検証基盤は全受入テスト（T01〜T15）合格済み。本番デプロイは実コンテンツ投入・外部環境整備および運営者の明示承認後に実施します。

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
| **Phase 0** | 設計確定・リポジトリ準備・公式技術互換性調査・仕様表と決定ログ整備 | 完了 (`main`) |
| **Phase 1-A** | 最小サイト（Astro 7 + Workers Static Assets）と CI/CD・非公開 preview 基盤 | 完了 (`main` マージ・Access付preview確認済み) |
| **Phase 1-B** | コンテンツ・画像権利（R2）・D1/UGC データ基盤と厳格バリデーション | 完了 (`main` マージ済み) |
| **Phase 1-C** | Editorial Pop デザインシステム・主要レイアウト・非公開デザインプレビュー | 完了 (`main` マージ済み) |
| **Phase 1-D** | 全 P0 URL・年度切替・静的検索・展示会・回遊・SEO 実装 | 完了 (`main` マージ済み) |
| **Phase 1-E** | 広告4枠・Server Islands 期間制御・GA4計測・媒体資料/運営ページ | 完了 (`main` マージ済み) |
| **Phase 1-F** | 実運用試験・復旧演習・公開可否判定（人間承認後に本番公開） | 検証完了・公開判定レポート作成済み（本番公開は人間承認待ち） |

---

## 利用可能なコマンド一覧（Phase 1-A〜1-B 実装済み）

| コマンド | 目的 | 状態 |
|---|---|---|
| `npm ci` | 依存関係の厳密インストール（`package-lock.json` 固定） | 実装・検証済み |
| `npm run dev` | ローカル開発サーバー起動 | 実装済み |
| `npm run check` | `astro check` および TypeScript (`strict`) 型検査 | 実装・検証済み |
| `npm run validate:content` | 全8コレクション Zod・参照整合・PR・画像権利・MDX AST 検証 | 実装・検証済み |
| `npm run test:unit` | Vitest 単体テスト（日時境界・権利・年度・広告・D1/UGC・異常系） | 実装・検証済み |
| `npm run build` | Astro + Cloudflare Workers Static Assets ビルド | 実装・検証済み |
| `npm run verify:build` | ビルド成果物・非公開混入検証 | 実装・検証済み |
| `npm run audit:release` | 公開安全性監査（秘密鍵/PII/fixture/sitemap/非本番gtag混入検査・サイズ計測） | 実装・検証済み |
| `npm run release` | `validate:content` → `check` → `test:unit` → `build` → `verify:build` → `audit:release` 一括品質ゲート | 実装・検証済み |
| `npm run preview` | ローカル Cloudflare Workers (`wrangler dev`) プレビュー起動 | 実装・検証済み |
| `npm run test:e2e` | Playwright ブラウザ・Workers API・405・配信ゲート検証 | 実装・検証済み |
| `npm run check:links` | ビルド成果物の内部リンク検査（`-- --check-external` で外部再試行・403/429要確認分類） | 実装・検証済み |
| `npm run upload:media` | ローカル画像変換（EXIF除去・WebP・拡大禁止）・`pending` 登録・承認後 R2 公開/撤回計画 CLI | 実装・検証済み |
| `npm run import:reviews` | 非公開 CSV のマスター照合・PII検査・D1 取込（既定 dry-run） | 実装・検証済み |
| `npm run export:public-reviews` | 承認済み・匿名化済み口コミスナップショット生成（Git管理外） | 実装・検証済み |

### 画像・UGC CLI の実行例（既定 dry-run）

```bash
# 1. 画像変換・media_rights 初期登録（dry-run が既定、ローカル書出は --apply-local、初期状態は必ず pending）
npm run upload:media -- \
  --input local-media/raw/sample.jpg \
  --asset-id sample-bag-01 \
  --source-type official \
  --alt "ランドセル写真" \
  --rights-holder-ref holder-01 \
  --consent-evidence-ref ev-2026-0001 \
  --scope web,sns \
  --apply-local

# 2. 人間が media_rights/{asset_id}.yaml を approved に承認後、R2 公開計画確認（実送信は --execute-remote）
npm run upload:media -- --publish --asset-id sample-bag-01 --env preview

# 3. 権利撤回時の削除・delivery_blocks・パージ計画確認
npm run upload:media -- --revoke --asset-id sample-bag-01

# 4. 非公開口コミ CSV の検証（dry-run。approved 行を含める場合のみ人間確認の上 --allow-approved）
npm run import:reviews -- --input private-ugc/reviews.csv --content-dir src/content
```

---

## リポジトリ運用上の原則

- UGC 原本・同意証憑・契約金額・個人情報（PII）・秘密鍵・`.env` / `.dev.vars` は Git にコミットしない。
- テスト用 fixture は本番コレクション（`src/content/`）から分離し、公開ビルドに含めない。
- 変更は作業ブランチ → PR → 自動検証・非公開 preview → 人間承認 → `main` の流れを徹底する。
