# システムアーキテクチャ・技術互換性調査 (Architecture)

正本参照: [MASTER_SPEC.md](MASTER_SPEC.md) §5〜6, §11 / [BUILD_PROMPTS.md](BUILD_PROMPTS.md) §3, §9  
公式仕様調査日: **2026-12-06**

---

## 1. 全体構成（静的主体 + 必要最小限の動的処理）

```text
運営者 / Antigravity
  └─ 作業ブランチ → PR → GitHub Actions (validate / check / test / build)
       └─ 非公開 Preview (Workers Preview + Cloudflare Access + noindex)
            └─ 人間レビュー・承認 → main
                 └─ 同一品質ゲートで本番 Build & Deploy (Wrangler / GitHub Actions)
                      └─ Cloudflare Workers + Static Assets
                           ├─ 静的HTML / CSS / JS / 検索JSON (Assets, 無料・無制限)
                           ├─ 動的広告枠 (Astro Server Islands / Worker)
                           ├─ 期限付き・撤回想定画像ゲート (Worker → R2 MEDIA_PRIVATE)
                           ├─ 通常公開画像 (R2 MEDIA_PUBLIC + カスタムドメイン)
                           └─ UGC / アンケート / 配信停止リスト (Cloudflare D1)
```

- **原則**: 記事・ブランド・商品・一覧・主要展示会情報は**静的HTML（プリレンダリング）**として配信し、すべてのページを SSR 化しない。
- **Pages 禁止**: Cloudflare Pages 設定・Pages Deploy Hook は作成しない。また Cloudflare Workers Builds（Git連携の自動ビルド）と GitHub Actions の**二重デプロイを禁止**し、GitHub Actions を唯一の通常本番デプロイ経路とする。

---

## 2. 公式仕様・互換性調査結果および Phase 1-A 実動確定値（2026-12-06 確認）

Phase 1-A で実機インストール・ビルド・ローカル `workerd`（`wrangler dev`）起動検証を完了し、`package-lock.json` で厳密固定した。

| 技術要素 | 確定バージョン（`package.json` 固定） | 実動検証で確認した重要仕様 | 公式確認先 |
|---|---|---|---|
| **Node.js** | **24.x LTS**（`.nvmrc`: `24`、`engines`: `>=24.0.0 <25.0.0`、検証環境 `v24.7.0`） | Astro 7 偶数 LTS 正式対応（2028-04-30 EOL） | https://nodejs.org/en/about/previous-releases |
| **Astro** | `astro` `7.4.14` | `output: 'static'` + `trailingSlash: 'always'` + `session: false`（不要な KV 自動作成を防止）。内部 Zod は Zod 4（`astro/zod`） | https://docs.astro.build/ |
| **Cloudflare Adapter** | `@astrojs/cloudflare` `14.4.10` | `imageService: 'passthrough'`（R2事前最適化のため有料 IMAGES バインディング自動作成を回避）、`prerenderEnvironment: 'node'`（静的生成をNodeで完結させ、SSR/Server Islandsを `workerd` で実行） | https://docs.astro.build/en/guides/integrations-guide/cloudflare/ |
| **MDX / Sitemap / Check** | `@astrojs/mdx` `8.1.6` / `@astrojs/sitemap` `3.7.7` / `@astrojs/check` `0.9.12` | `preview` / `local` 時は `sitemap` 出力を無効化。`@astrojs/check` 要件に合わせ `typescript` `^6.0.0` を選定 | https://docs.astro.build/ |
| **Tailwind CSS** | `tailwindcss` `4.3.5` + `@tailwindcss/vite` `4.3.5` | `src/styles/tokens.css` を正本とし `global.css` の `@theme inline` から参照（二重定義なし） | https://tailwindcss.com/docs/installation/framework-guides/astro |
| **Wrangler** | `wrangler` `4.171.0` | `wrangler.jsonc` に Workers Static Assets (`assets.binding: "ASSETS"`, `not_found_handling: "404-page"`) と `env.preview` を分離定義（Pages設定なし） | https://developers.cloudflare.com/workers/static-assets/ |
| **開発・検証ツール** | `sharp` `0.35.6`, `tsx` `4.23.15`, `vitest` `5.1.2`, `@playwright/test` `1.65.2` | 単体テストは `vitest.config.ts` で `tests/unit/` 限定、E2E は `playwright.config.ts` でローカル `wrangler dev` に対して実行 | — |

### 2.1 Phase 1-A 実動確認済みのビルド成果物・Entrypoint・Binding

| 項目 | 実測値（`npm run build` 後） | 補足 |
|---|---|---|
| **静的アセット出力先** | `dist/client/`（`index.html`, `404.html`, `robots.txt`, `_headers`, `_astro/*`, 本番時 `sitemap-*.xml`） | 生成された `dist/server/wrangler.json` の `assets.directory` は `"../client"` |
| **Workers サーバー出力 / Entrypoint** | `dist/server/entry.mjs`（ソース指定 `main: "@astrojs/cloudflare/entrypoints/server"`） | Vite/Rolldown により `no_bundle: true` で事前バンドル |
| **リダイレクト設定** | `.wrangler/deploy/config.json` → `../../dist/server/wrangler.json` | `CLOUDFLARE_ENV=preview` 付きビルド時は `targetEnvironment: "preview"` / `name: "rand-media-preview"` へ解決され、`npx wrangler deploy` がそのまま preview Worker を配備 |
| **確定バインディング** | `ASSETS`（Workers Static Assets）のみ有効。`kv_namespaces: []`、不要な `IMAGES` バインディングなし | D1 (`DB`)・R2 (`MEDIA_PRIVATE` / `MEDIA_PUBLIC`) は Phase 1-B 以降に人間承認のうえ追加 |
| **環境変数注入の注意点** | `@astrojs/cloudflare` v14 は `wrangler.jsonc` の `vars` を `import.meta.env` へ注入する | 仮ドメインが本番/preview ビルドを上書きしないよう、`wrangler.jsonc` へ `PUBLIC_SITE_URL` を固定せず、CI/ビルド時環境変数＋`import.meta.env.SITE` から解決する構成を検証済み |

---

## 3. ホスティング・データ基盤・料金と上限（2026-12-06 確認）

| サービス | Free プラン上限 | 有料プラン目安 | 本プロジェクトでの用途・設計注意点 | 公式確認先 |
|---|---|---|---|---|
| **Workers Static Assets** | 静的リクエスト**無料・無制限**。最大 20,000 ファイル/版、25 MiB/ファイル | Workers Paid (\$5/月) で 100,000 ファイル/版 | 記事・図鑑・検索JSON・CSS/JS の配信。初期〜中期（数千ファイル）は Free 範囲内 | https://developers.cloudflare.com/workers/static-assets/ |
| **Cloudflare Workers** | 100,000 リクエスト/日、CPU 10ms/実行、メモリ 128MB | Workers Paid \$5/月（1,000万 req/月、3,000万 CPU ms/月含む） | 広告 Server Islands、期限付き画像配信ゲート、緊急停止処理。PV拡大や広告枠リクエスト増加時は \$5/月 Paid へ移行想定 | https://developers.cloudflare.com/workers/platform/pricing/ |
| **Cloudflare D1** | 500万行読取/日、10万行書込/日、5GB（1DB最大500MB）、最大10DB | Paid プラン内（250億行読取/月、5,000万行書込/月、5GB含む） | `reviews`、`surveys`、`delivery_blocks`（preview / prod で別DB） | https://developers.cloudflare.com/d1/platform/pricing/ |
| **Cloudflare R2** | ストレージ 10GB/月、Class A（書込）100万回/月、Class B（読取）1,000万回/月、**転送料（Egress）常時無料** | 超過分: \$0.015/GB-月、Class A \$4.50/100万、Class B \$0.36/100万 | `MEDIA_PRIVATE`（原本・未許諾・期限付き）、`MEDIA_PUBLIC`（承認済み無期限通常派生のみ、カスタムドメイン＋エッジキャッシュ活用） | https://developers.cloudflare.com/r2/pricing/ |
| **Cloudflare Zero Trust (Access)** | **50 ユーザー（シート）まで無料**（超過時自動課金なし・新規ログイン遮断） | \$7/ユーザー/月 | 非公開 preview 環境（`preview.<PRODUCTION_DOMAIN>`）のアクセス制御。1人＋少数関係者（メーカー確認等）なら Free 範囲内。不要シートは定期削除 | https://developers.cloudflare.com/cloudflare-one/policies/access/ |

---

## 4. GitHub Private Repo ブランチ保護・CI/CD 設計（2026-12-06 確認）

### 4.1 GitHub プラン別機能制限の調査結果

| 機能（private repo 対象） | GitHub Free | GitHub Pro (個人) / Team | GitHub Enterprise |
|---|---|---|---|
| ブランチ保護ルール / Rulesets | **不可**（強制されない） | **可** | 可 |
| Actions Environments / 環境シークレット / ブランチ制限 | **不可** | **可** | 可 |
| Deployment Protection Rules（Required Reviewers 等） | **不可** | **不可** | **可** |

公式確認先: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches / https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-deployments/managing-environments-for-deployment

### 4.2 採用する CI/CD・承認ゲート設計（詳細: [decisions.md](decisions.md) ADR-003）

- **共通品質ゲート（Reusable Workflow）**: PR / `main` / 手動デプロイ / 定時再ビルドのすべてで同一の品質ゲートを実行する（`npm ci` → `validate:content` → `check` → `test:unit` → `build` → 公開成果物混入検査）。
- **ワークフロー構成（`.github/workflows/` — Phase 1-A 整備済み）**:
  - `_quality-gate.yml`: 共通品質ゲート Reusable Workflow（`npm ci` → `npm run release`、シークレット非付与）。
  - `ci.yml`: PR・非 `main` push 時に `_quality-gate.yml`＋Playwright E2E（ローカル `wrangler dev`）を実行。**本番シークレットを一切渡さない**。
  - `deploy-preview.yml`: `workflow_dispatch` で `CLOUDFLARE_ENV=preview` ビルド→`CLOUDFLARE_API_TOKEN_PREVIEW` のみで非公開 preview 配備（GA4 常時無効）。
  - `deploy.yml`: **本番デプロイ専用（`workflow_dispatch` のみ + `main` ブランチ検証 + `DEPLOY` 確認入力）**。`_quality-gate.yml` 通過後に `CLOUDFLARE_API_TOKEN_PROD` で配備し smoke test を実行。`concurrency: production-deploy` で巻き戻り防止。
  - `scheduled-rebuild.yml`: 日次 `5 15 * * *`（00:05 JST）。リポジトリ変数 `ENABLE_SCHEDULED_DEPLOY == 'true'` 時のみ同一品質ゲート通過後に配備（本番公開前は安全に無効）。`deploy.yml` と同一 `concurrency` グループを共有。
  - `check-links.yml`: 週次 `0 0 * * 1`（月曜 09:00 JST）。`npm run check:links` を実行（外部リンク検査は Phase 1-B で拡張）。
- **GitHub プラン方針（2026-12-06 確定: GitHub Free 継続）**:
  - private repo でブランチ保護・Actions Environments が利用不可のため、①本番デプロイ（`deploy.yml`）は **`workflow_dispatch`（人間手動実行）専用**とし自動デプロイしない、②定時再ビルド（`scheduled-rebuild.yml`）は `ENABLE_SCHEDULED_DEPLOY == 'true'` 時のみ同一品質ゲート通過後に実行、③PR チェック用 `ci.yml` には本番トークン（`CLOUDFLARE_API_TOKEN_PROD`）を一切渡さない、④`AGENTS.md` で `main` 直接操作を厳禁とする。

---

## 5. 静的 / 動的の責務分離と配信ゲート

| 機能領域 | 配信方式 | 理由・制約 |
|---|---|---|
| トップ・記事・特集・図鑑・ブランド・イベント・固定ページ | **静的HTML**（Workers Static Assets） | 高速（LCP）・SEO・静的配信無料。検索インデックス JSON もビルド時生成（公開データのみ） |
| 広告4枠（`top_primary`, `article_mid`, `article_end`, `event_featured`） | **Server Islands (`server:defer`) / Worker** | 静的HTMLへの期限切れ広告焼き込みを禁止。毎回 `now`・`status`・権利・`delivery_blocks` を判定。キャッシュ期限は切替時刻を超えない。未契約・停止時は固定高さ自社企画 fallback で CLS 防止 |
| 期限付き・撤回想定画像（UGC・期間限定メーカー画像） | **専用 Worker 配信ゲート**（`/media/...` → R2 `MEDIA_PRIVATE`） | fail closed。アクセス時に権利状態・期限・`delivery_blocks` を確認。撤回時に即時停止可能（厳密な場合は `Cache-Control: no-store` または短TTL＋パージ） |
| 通常公開画像（無期限許諾の編集・商品派生画像） | **R2 `MEDIA_PUBLIC`** + カスタムドメイン | 高速配信・Worker リクエスト消費削減。原本は必ず `MEDIA_PRIVATE` に隔離 |
| 緊急ページ公開停止（`delivery_blocks`） | **D1 `delivery_blocks`** + Worker 判定 / パージ | ロールバックしても停止状態が解除されない独立ストア。静的ページの一時ブロック方式は ADR-007 に従い Phase 1-A/1-B で実測検証 |

---

## 6. 環境分離と未決プレースホルダ一覧

本番・preview・local の資源・ID・権限・計測を完全に分離する。秘密情報は Git に置かず、`.env.example` には変数名のみ記載する。

| 識別子・変数 | 種別 | プレースホルダ（Phase 0 時点） | 備考 |
|---|---|---|---|
| リポジトリ / Worker 仮識別子 | 公開設定 | `rand-media`（preview: `rand-media-preview`） | 空き状況確認後に確定可 |
| `PUBLIC_SITE_URL` | 公開設定 | `https://<PRODUCTION_DOMAIN>` | preview は `https://preview.<PRODUCTION_DOMAIN>` |
| `PUBLIC_R2_BASE_URL` | 公開設定 | `https://media.<PRODUCTION_DOMAIN>` | `MEDIA_PUBLIC` のみ公開 |
| `PUBLIC_GA4_MEASUREMENT_ID` | 公開設定 | `<PUBLIC_GA4_MEASUREMENT_ID>` | preview / local / test では空または無効化 |
| D1 Binding (`DB`) | Wrangler設定 | prod: `<D1_PROD_ID>` / preview: `<D1_PREVIEW_ID>` | ローカルは Wrangler local emulator |
| R2 Bindings | Wrangler設定 | `MEDIA_PRIVATE` (`rand-media-private`), `MEDIA_PUBLIC` (`rand-media-public`) | preview は `-preview` 分離。必要な Worker のみ付与 |
| `CLOUDFLARE_API_TOKEN` | GitHub Secret | `<CF_API_TOKEN_PREVIEW>` / `<CF_API_TOKEN_PROD>` | 最小権限で preview / prod 別発行 |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub Secret | `<CF_ACCOUNT_ID>` | — |

---

## 7. 実装フェーズ順序（Phase 0〜1-F）

1. **Phase 0（現在）**: 設計確定・ドキュメント/仕様表整備・`AGENTS.md`・公式互換性確認・決定ログ提示 → **人間承認**
2. **Phase 1-A**: Astro 7 + Cloudflare Workers Static Assets + Tailwind v4 初期化、最小静的/動的ルート実動確認、CI/CD 骨格、非公開 preview 構築 → **人間承認**
3. **Phase 1-B**: Content Collections/Zod、横断バリデーション（MDX AST 含む）、画像 CLI (`upload-r2.ts`)、D1 migrations・CSV 取込/匿名化出力、配信ゲート、fixture と単体テスト → **人間承認**
4. **Phase 1-C**: `tokens.css` / `global.css` / `typography.css`、共通UI・カード・5レイアウト、トップ編成 YAML、非公開デザインプレビュー（`/_preview/design-system/`）、Playwright 画面検証 → **人間承認**
5. **Phase 1-D**: 全 P0 URL、年度切替、静的 JSON 検索、展示会判定、関連回遊、SEO（canonical/OGP/構造化データ/sitemap/404/301）→ **人間承認**
6. **Phase 1-E**: P0 広告4枠・Server Islands 期間制御、型付き GA4 計測 (`analytics.ts`)、媒体資料・運営固定ページ → **人間承認**
7. **Phase 1-F**: 実資料による実運用試験（T15）、全受入テスト（T01〜T15）、復旧演習、公開可否レポート → **人間承認後に本番公開 & smoke test**
