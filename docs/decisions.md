# 決定ログ・矛盾点・未確定項目一覧 (Decision Log)

最終更新: 2026-12-06（Phase 0 設計確定）

本書は、正本4点（`MASTER_SPEC.md`, `DESIGN_SYSTEM.md`, `BUILD_PROMPTS.md`, `OPERATIONS_PLAYBOOK.md`）および承認済みプロトタイプ（`docs/references/randoseru_design_preview.html`）と現行技術仕様を照合した結果、発見された矛盾・差分・設計判断（ADR）・未確定項目を記録します。

> **ルール**: ステータスが `承認待ち` の項目は、運営者の明示承認後に確定（`承認済み`）へ更新する。

---

## 1. 決定ログ（ADR）

### ADR-001: Node.js 実行バージョンの選定（Node 24 LTS 採用）

- **ステータス**: `承認済み`（2026-12-06 運営者承認）
- **背景**: `MASTER_SPEC.md` §5 は「Nodeは22系の対応パッチを固定（非対応なら公式対応LTSへ変更提案）」と記載。
- **調査事実（2026-12-06）**:
  - Node.js 22 (Jod) は Maintenance LTS であり **2027年4月30日に EOL** を迎える（メディア創刊・2028年度ラン活繁忙期と重なる）。
  - Node.js 24 (Krypton) は Maintenance LTS（**2028年4月30日 EOL**）であり、Astro 7（最低要件 Node `>=22.22.0` の偶数 LTS）に正式対応。ローカル開発環境にも `v24.7.0` が導入済み。
- **提案**: Node 22 系ではなく **Node.js 24 LTS** を採用し、Phase 1-A で `.nvmrc`（例: `24` またはパッチ固定）と `package.json#engines`（`>=24.0.0 <25.0.0` 等）および GitHub Actions の `node-version` を統一する。
- **影響**: 創刊数ヶ月後の Node EOL 対応作業を回避でき、ローカル環境と CI 環境を一致させられる。

### ADR-002: Astro 7 + `@astrojs/cloudflare` v14 + Tailwind CSS v4 の採用

- **ステータス**: `承認済み`（2026-12-06 運営者承認）
- **調査事実（2026-12-06）**:
  - `astro` 最新安定版は `7.x`（確認時 `7.4.14`）、対応する `@astrojs/cloudflare` は `14.x`（`14.4.10`）、`@astrojs/mdx` `8.1.6`、`@astrojs/sitemap` `3.7.7`、`wrangler` `4.x`。
  - Astro 5 以降 `output: 'hybrid'` は廃止され、既定の **`output: 'static'`** で静的HTML主体を維持しつつ、広告枠（Server Islands `server:defer`）や配信ゲート（`export const prerender = false`）のみ動的実行が可能。
  - Tailwind CSS v4（`tailwindcss` + `@tailwindcss/vite` `4.3.5`）が公式推奨方式（旧 `@astrojs/tailwind` は非推奨）。CSS内の `@theme` から `tokens.css` の CSS 変数を参照することでトークン二重定義を防げる。
  - Astro 6 以降、内部 Zod は **Zod 4** ベースであり、スキーマ定義は `astro/zod` からインポートするのが公式推奨。
  - `@astrojs/cloudflare` v13+ では開発・ビルドが `workerd` ベースになるため、ビルド時プリレンダリングで Node API（`fs` / `sharp` 等）が必要な場合は `prerenderEnvironment: 'node'` 等の動作を Phase 1-A で実機検証する。
- **提案**: 上記公式現行バージョン群を採用し、Phase 1-A 初期化時に `package-lock.json` で厳密固定する。

### ADR-003: GitHub private repo（Free 継続）におけるブランチ保護・本番デプロイ承認の代替設計

- **ステータス**: `承認済み`（2026-12-06 運営者承認：GitHub Free 継続・代替設計採用）
- **背景**: `MASTER_SPEC.md` §5・§11 および `BUILD_PROMPTS.md` §3 は、GitHub private repo での `main` ブランチ保護・required status checks・Actions 環境/デプロイ承認を想定している。
- **調査事実（2026-12-06）**:
  - **GitHub Free（private repo）**: ブランチ保護ルール、Rulesets、Actions Environments（環境シークレット・デプロイ保護ルール）は**すべて利用不可**。
  - **GitHub Pro（個人）/ Team（組織）の private repo**: ブランチ保護・Rulesets・Environments（環境シークレット・デプロイブランチ制限）は利用可能。ただし **Required Reviewers（承認ゲート）等の Deployment Protection Rules は private repo では GitHub Enterprise が必要**（Pro/Team でも不可）。
- **確定方針（GitHub Free 代替設計）**:
  1. **単一の本番デプロイ経路（手動承認ゲート代替）**: 本番デプロイ（`deploy.yml`）は **`workflow_dispatch`（人間手動実行）のみ** を原則とし、`push` / `pull_request` トリガーでの自動本番デプロイを行わない。実行時に共通品質ゲート（`_quality-gate.yml`）を必ず通過させる。
  2. **定時再ビルドの安全制御**: `scheduled-rebuild.yml`（日次 00:05 JST）も同一の共通品質ゲートを通過した `main` コミットのみ対象とし、`concurrency` 制御で並行実行・巻き戻りを防ぐ（本番公開前は `ENABLE_SCHEDULED_DEPLOY` リポジトリ変数等で無効化可能にする）。
  3. **シークレット分離（PR に本番トークン非付与）**: PR チェック用 `ci.yml` には本番用 Cloudflare API トークン（`CLOUDFLARE_API_TOKEN_PROD`）を一切渡さない。Preview デプロイも別トークン（`CLOUDFLARE_API_TOKEN_PREVIEW`）かつ人間トリガーまたは明示許可時のみ実行する。
  4. **運用ルールでの保護**: `AGENTS.md` により `main` への直接プッシュ・マージ・本番デプロイを厳禁とする。将来チーム拡大・売上発生後に GitHub Pro/Team へ移行する場合は `main` ブランチ保護と Environments を追加する。

### ADR-004: 商品 `variant` の `null`（継承）と「色別未公表」の区別設計

- **ステータス**: `承認済み`（2026-12-06 運営者承認）
- **背景**: `MASTER_SPEC.md` §7 に「色別の異なる値はvariantに上書き（null＝モデル値に従う場合と未公表を区別する設計を実装時に文書化）」とあり、同節の YAML 例ではモデル値を引き継ぐ項目に `price_tax_in: null`, `weight_gram: null`, `status: null` が記載されている。
- **提案**:
  - 既存の YAML 例との互換性を保つため、`variant` 内の `price_tax_in` / `weight_gram` / `status` が **`null` または省略** の場合は「親 `version` の値を継承する」（親も `null` なら未公表）と定義する。
  - 例外的に「モデル基準値は公表済みだが、特定色（限定色等）のみ価格または重量が未公表」というケースを表現するため、任意の明示フラグ `price_undisclosed?: boolean` / `weight_undisclosed?: boolean`（既定 `false`）を設ける。`true` の場合は親値があっても「未公表」と表示し、検索条件（価格帯・重量）から除外する。
- **影響**: 正本 YAML サンプルを壊さず、かつモデル値継承と色固有の未公表を曖昧さなく区別できる。

### ADR-005: 承認済みHTMLプロトタイプと `DESIGN_SYSTEM.md` の差分整理

- **ステータス**: `承認済み`（2026-12-06 運営者承認、フッター字間は Phase 1-C で実比較確認）
- **発見した差分**:
  1. **トップ `top_primary` 広告枠の比率**: プロトタイプ HTML では `.ad .photo.wide`（`16:9`）が描画されているが、`DESIGN_SYSTEM.md` §8 では `300×250 / native` と定義されている。
     - **方針**: 正本（`DESIGN_SYSTEM.md` §8）を優先し、`300×250` またはネイティブ枠（4:3/16:9）を固定高さで実装する。
  2. **トップ `FIND YOUR BAG.` の「重量」導線**: プロトタイプ HTML は4タイル（カラー／価格／ブランド／展示会）だが、`DESIGN_SYSTEM.md` §7.1 は「色、価格、ブランド、展示会＋重量へのアクセス」と記載。
     - **方針**: プロトタイプの4列グリッドの視覚バランスを維持しつつ、直下または同セクション内に「重量・素材・詳細条件から探す（検索ページ直行）」導線、もしくは軽量モデル絞り込みリンクを配置する（Phase 1-C のデザインプレビューで確認）。
  3. **トップページの省略セクション**: プロトタイプ HTML では `EDITOR'S PICK.` / `BRAND.` / `VOICE.` / `FOLLOW US.` が省略されているが、`DESIGN_SYSTEM.md` §7.1 に順序が明記されている。
     - **方針**: `DESIGN_SYSTEM.md` §7.1 の順序を正本とし、`editorial/homepage.yaml` で編成可能にする。実データ未充足の `VOICE.` 等は非表示または自社案内（募集等）とし、架空データで埋めない。
  4. **フッター文字組**: プロトタイプ HTML の `.sitefoot b` は `font: 800 26px var(--display)`（`letter-spacing` 未指定）、`DESIGN_SYSTEM.md` §2 は「フッターはArchivo 800 26px相当（プロトタイプの字組を保持）」。ヘッダーと同じ `letter-spacing: -.06em` を統一適用するか、プロトタイプ通り `0` とするか Phase 1-C で実表示確認して確定する（推奨: ロゴの一貫性のため `-.06em` で比較提示）。

### ADR-006: `docs/operations-playbook.md` を作成しない判断（macOS 大文字小文字非区別対策）

- **ステータス**: `確定`（安全上の必須措置）
- **背景**: `MASTER_SPEC.md` §6 のディレクトリ構成に `docs/OPERATIONS_PLAYBOOK.md` と `docs/operations-playbook.md` が併記されている。
- **問題**: 開発環境は macOS（デフォルト APFS: case-insensitive）であり、`docs/operations-playbook.md` を作成すると承認済み正本 `docs/OPERATIONS_PLAYBOOK.md` を上書き破壊する。また `BUILD_PROMPTS.md` Phase 0 指示リストにも小文字版は含まれていない。
- **決定**: `docs/operations-playbook.md` は作成せず、`docs/OPERATIONS_PLAYBOOK.md` を唯一の運営手順書として参照する。

### ADR-007: Workers Static Assets における緊急停止（`delivery_blocks`）の配信方式

- **ステータス**: `承認待ち`（Phase 1-A/1-B で実動検証）
- **背景**: `MASTER_SPEC.md` §5・§8・§9 は「記事・図鑑・一覧は静的HTML」「ロールバックでも解除されない `delivery_blocks` による即時公開停止」「期限付き・撤回想定画像は専用 Worker ゲート配信」を求めている。
- **技術論点**: Cloudflare Workers Static Assets は既定で Asset-First（静的ファイルが存在すれば Worker を起動せず配信）のため、静的ページの一時停止を Worker 側で即時判定するには以下の選択肢がある。
  - **方針案**:
    1. **広告枠（4枠）**: Server Islands（`server:defer`）または Worker API 経由で常に `now`・`status`・権利・`delivery_blocks` を判定（静的HTMLに焼き込まない）。
    2. **期限付き・撤回想定画像（UGC/期限付きメーカー画像）**: R2 `MEDIA_PRIVATE` から専用 Worker ルート（例 `/media/[asset_id]/[variant]`）経由で配信（Asset ではなく Worker 直処理、fail closed）。
    3. **静的ページの緊急停止**: 通常時は静的配信の速度・コスト（無制限無料）を維持し、緊急停止が必要な URL は ①`delivery_blocks` 登録＋緊急時の `run_worker_first` 対象化または Cloudflare Cache Purge + 修正ビルド再デプロイ、あるいは ②記事/口コミ詳細など撤回リスクのある一部パスのみ軽量チェックを行う設計を比較し、Phase 1-A/1-B で Workers リクエスト数上限（Free: 10万req/日）とトレードオフを検証して確定する。

### ADR-008: `current_admission_year` の年次切替ルール（毎年2月に1年進める）

- **ステータス**: `承認済み`（2026-12-08 運営者決定）
- **背景**: ランドセルのアウトレット販売時期および各社新年度カタログの発表時期（例年2月前後）を考慮すると、カタログ未公開の年度を既定年度にすると図鑑・検索が0件になる。
- **決定**: `src/content/editorial/site.yaml` の `current_admission_year` は**毎年2月に1年進める**運用とし、2026年12月時点では `2027` を既定とする。新年度モデル発表後は T05 手順に従い過年度仕様を保持したまま新年度 `versions[]` を追加し、2月に既定年度を切り替える。

### ADR-009: `src/content.config.ts` における `articles` MDX カスタム loader 採用

- **ステータス**: `承認済み`（2026-12-08 運営者承認）
- **背景**: 正本 `MASTER_SPEC.md` が記事 frontmatter に `layout: article | feature | sponsored` を定義しているが、Astro 7 の `@astrojs/mdx` + `glob()` loader は frontmatter の `layout` を予約語（Astro レイアウトファイル import パス）として解釈し、`import Layout from "article"` の解決失敗でビルドエラーとなる。
- **決定**: 正本仕様（`layout` フィールド）を維持したまま、`src/content.config.ts` の `articles` コレクションに YAML frontmatter＋本文を直接読み込み `articleFrontmatterSchema` で厳格検証するカスタム loader（`rand-mdx-articles`）を採用する。記事本文の描画は既存の安全な AST レンダラ（`parseMdxToBlocks` + `MdxBody.astro`）を引き続き使用する。

---

## 2. 未確定事項・人間確認待ち一覧

| ID | 領域 | 未確定事項 | プレースホルダ | 確認期限の目安 |
|---|---|---|---|---|
| OPEN-01 | リポジトリ | **完了**（2026-12-06: `kunigori/rand-media` private 作成・GitHub Free 継続・PR #1 作成済み） | `kunigori/rand-media` | 完了 |
| OPEN-02 | ドメイン | 本番ドメイン・preview サブドメイン・R2 公開メディア用カスタムドメイン | `https://<PRODUCTION_DOMAIN>` / `https://preview.<PRODUCTION_DOMAIN>` / `https://media.<PRODUCTION_DOMAIN>` | Phase 1-A〜1-F（本番公開前） |
| OPEN-03 | 商標・法務 | 「rand.」の商標調査（第41類/第35類等）、ドメイン取得可否 | — | 本番公開前（早期推奨） |
| OPEN-04 | Cloudflare | アカウント構成、Workers プラン（Free / Paid \$5）、D1 ID、R2 バケット名、Access 設定 | `<CF_ACCOUNT_ID>`, `<D1_PROD_ID>`, `<D1_PREVIEW_ID>`, `rand-media-private`, `rand-media-public` | Phase 1-A 着手前 |
| OPEN-05 | 計測・SEO | GA4 測定 ID（本番のみ）、Google Search Console 所有権、Cookie/同意バナーおよび電気通信事業法（外部送信規律）対応方針 | `<PUBLIC_GA4_MEASUREMENT_ID>` | Phase 1-E / 本番公開前 |
| OPEN-06 | 外部フォーム | 口コミ/アンケート募集フォーム、問い合わせ・権利撤回窓口フォーム（外部サービス選定と URL） | `<CONTACT_FORM_URL>`, `<REVIEW_FORM_URL>`, `<WITHDRAWAL_CONTACT>` | Phase 1-E / 本番公開前 |
| OPEN-07 | 公式SNS | Instagram / Threads / LINE 公式アカウントのハンドル・URL | `<INSTAGRAM_URL>`, `<THREADS_URL>`, `<LINE_URL>` | Phase 1-E / 本番公開前 |
| OPEN-08 | 運営者情報 | `/about/` `/privacy/` `/advertising/` に記載する運営主体名・連絡先・所在地表記方針 | `<OPERATOR_NAME>`, `<OPERATOR_CONTACT>` | Phase 1-E / 本番公開前 |
| OPEN-09 | フォント配信 | Archivo / Noto Sans JP のセルフホスト（`@fontsource` またはサブセット woff2）vs Google Fonts の選定（ライセンスは双方 SIL OFL 1.1 確認済み） | — | Phase 1-C 着手前 |
| OPEN-10 | 初期コンテンツ | 公開時の最低実データ数（目標15ブランド・50モデル等に対する実許諾取得状況） | — | Phase 1-F（公開判定前） |
