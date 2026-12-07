# コンテンツスキーマ・データ契約・URL仕様 (Content Schema)

正本参照: [MASTER_SPEC.md](MASTER_SPEC.md) §4, §7〜9 / [BUILD_PROMPTS.md](BUILD_PROMPTS.md) §4

---

## 1. 共通データ型・メタデータ規約

| 項目 | 規約 |
|---|---|
| **ID (`*_id`)** | 不変文字列。推奨形式 `^[a-z0-9]+(?:-[a-z0-9]+)*$`。コレクション内で一意 |
| **Slug (`slug`)** | URL用英小文字・数字・ハイフン。コレクション内で一意（`items` は `brand_id` 内で一意）。変更時は `redirects.yaml` へ 301 登録 |
| **入学年度 (`admission_year`)** | 4桁整数（例: `2028`）。既定値は `editorial/site.yaml` の `current_admission_year` |
| **金額・重量・寸法** | 税込円整数 (`price_tax_in >= 0`、**未公表は `null`、0円にしない**)、重量 `weight_gram` (g整数)、内寸 `width_mm / height_mm / depth_mm` (mm整数) |
| **URL** | 公開リンク先は原則 `https://`（`javascript:`, `data:`, `vbscript:` 等禁止） |
| **日時・日付** | 日時はタイムゾーン付き ISO 8601（例: `2026-12-06T09:00:00+09:00`）。比較は UTC instant、表示は JST。日付のみ（`YYYY-MM-DD`）を時刻に捏造しない |
| **公開状態 (`publication_status`)** | `draft` \| `review` \| `published` \| `archived`。公開ビルド対象は `published` のみ（`archived` は非公開。終売して公開維持する商品は `published` のまま `version.status` を変更） |
| **出典・確認メタデータ** | `source_url`（または非公開資料参照 ID `source_ref`）、`source_type` (`official_website\|manufacturer_material\|interview\|survey\|other`)、`sources[]`（複数出典時）、`verified_at`、`verified_by`（人間の内部ID）、`updated_at`、`next_review_at`。**下書きでは欠落許容、公開時は必須。AIによる捏造禁止** |

---

## 2. Git コンテンツコレクション仕様表（8コレクション）

列凡例: **必須(全)** = 全ステータスで必須 / **公開必須** = `publication_status: published` 時にバリデーション必須 / **任意** = `null` または省略可

### 2.1 `brands` (`src/content/brands/{slug}.yaml`)

| フィールド | 型 | 要件 | 制約・補足 |
|---|---|---|---|
| `brand_id`, `slug`, `name` | `string` | 必須(全) | `brand_id`・`slug` は全体で一意・不変 |
| `publication_status` | enum | 必須(全) | `draft\|review\|published\|archived` |
| `brand_type` | enum | 公開必須 | `kobo\|maker\|apparel\|other` |
| `official_url` | `string (https)` | 公開必須 | メーカー公式サイト |
| `catalog_url` | `string (https) \| null` | 任意 | カタログ請求URL |
| `story` | `string \| null` | 任意 | ブランド背景（事実ベース） |
| `price_min`, `price_max` | `integer \| null` | 任意 | 税込円目安（`price_min <= price_max`） |
| `warranty_info` | `string \| null` | 任意 | 6年間修理保証等の概要 |
| `eyecatch_asset_id` | `string \| null` | 任意 | `media_rights.asset_id` 参照（未許諾時は正規代替） |
| `is_partner` | `boolean` | 任意(既定`false`) | 広告契約有無の内部派生フラグ。**通常一覧順位に使用禁止** |
| 出典・確認メタ | object | 公開必須 | `source_url`/`source_ref`, `source_type`, `verified_at`, `verified_by`, `updated_at`, `next_review_at` |

### 2.2 `items` (`src/content/items/{brand_slug}-{item_slug}.yaml`)

| フィールド | 型 | 要件 | 制約・補足 |
|---|---|---|---|
| `item_id`, `brand_id`, `slug`, `name` | `string` | 必須(全) | `brand_id` は `brands` に実在。`(brand_id, slug)` 一意 |
| `publication_status` | enum | 必須(全) | `draft\|review\|published\|archived` |
| `successor_item_id` | `string \| null` | 任意 | 終売時の後継モデル導線（存在確認済み時のみ） |
| `versions[]` | array | 必須(全) / 公開時1件以上 | `admission_year` はモデル内で一意 |
| `versions[].admission_year` | `integer` | 必須(全) | 4桁入学年（例: `2028`） |
| `versions[].status` | enum | 必須(全) | `upcoming\|available\|sold_out\|discontinued\|unknown` |
| `versions[].price_tax_in` | `integer \| null` | 任意 | 税込円（未公表 `null`、0円禁止） |
| `versions[].weight_gram` | `integer \| null` | 任意 | 重量g（未公表 `null`） |
| `versions[].material` | `string \| null` | 任意 | 制御語彙または公式表記（例: 牛革、人工皮革、コードバン） |
| `versions[].inner_size` | `{width_mm, height_mm, depth_mm} \| null` | 任意 | mm整数 |
| `versions[].type` | `string \| null` | 任意 | 制御語彙（例: `full-cover`, `half-cover`, `rucksack-hybrid` 等） |
| `versions[].warranty_info`, `release_date` | `string \| null` | 任意 | 保証差分・発売時期（日付またはテキスト） |
| `versions[].official_url` | `string (https) \| null` | 任意 | 年度別公式商品ページ |
| `versions[].source_url` / `verified_at` / `verified_by` | string / ISO | 公開必須 | 年度ごとに一次出典と人間確認日を記録 |
| `versions[].variants[]` | array | 必須(空配列可) | `variant_id`（version内一意）、`color_category`（制御語彙）、`color_name`、`asset_id`（任意）、`price_tax_in`、`weight_gram`、`status`、`price_undisclosed?`、`weight_undisclosed?` |

#### 年度・Variant 解決ルール（ADR-004 準拠）
1. **継承と未公表の区別**: `variant` の `price_tax_in` / `weight_gram` / `status` が `null` または省略なら親 `version` の値を継承する（親も `null` なら未公表）。親が公表済みで特定色のみ未公表の場合は `price_undisclosed: true` / `weight_undisclosed: true` を明示する。
2. **年度固定**: 記事内 `ItemCard` で `year`（および `variantId`）を指定した場合、該当年度が存在しなければ最新年度へ黙ってフォールバックせず、検証エラーまたは明示的欠落表示とする。取材・PR・口コミは年度固定必須、一般ガイドは明示的に現行年度を選択。
3. **過去年度保護**: 新年度追加時は `versions[]` に要素を追加し、過年度の仕様・価格・廃番フラグを上書きしない。

### 2.3 `events` (`src/content/events/{event_id}.yaml`)

| フィールド | 型 | 要件 | 制約・補足 |
|---|---|---|---|
| `event_id`, `title` | `string` | 必須(全) | `event_id` 一意・不変 |
| `publication_status` | enum | 必須(全) | `published` のみ公開 |
| `admission_year` | `integer \| null` | 任意 | 対象入学年度（例: `2028`） |
| `prefecture_code`, `prefecture_slug` | `string` | 公開必須 | `editorial/prefectures.yaml` 制御語彙と一致（JIS X 0401 `01`〜`47`） |
| `venue_name`, `address` | `string` / `string \| null` | `venue_name` 公開必須 | 会場名・住所 |
| `start_date`, `end_date` | `YYYY-MM-DD` | 公開必須 | 単日イベントは `start_date === end_date`、`start_date <= end_date` |
| `start_at`, `end_at` | ISO 8601 (`+09:00`) \| `null` | 任意 | 公式記載がある場合のみ。**時刻不明時は `null`（18:00等を捏造しない）** |
| `status` | enum | 公開必須 | `scheduled\|postponed\|cancelled\|completed` |
| `reservation_required` | `boolean \| null` | 任意 | 不明時は `null` |
| `reservation_url`, `official_url` | `string (https) \| null` | 任意（公開時いずれか推奨） | 外部予約・公式案内先 |
| `brand_ids[]` | `string[]` | 公開必須（1件以上） | `brands.brand_id` 実在参照 |
| `sessions[]` | array \| null | 任意 | 複数日・時間帯が異なる場合の詳細枠 |
| 出典・確認メタ | object | 公開必須 | `source_url`/`source_ref`, `verified_at`, `verified_by` |

#### イベント時刻・状態判定境界ルール
- **内部一覧除外境界 (`effective_end_at`)**:
  - `end_at !== null` の場合: `end_at`（UTC instant）
  - `end_at === null` の場合: `end_date` の**翌日 `00:00:00+09:00` (JST)**（＝当日は終日開催予定扱い、翌日に自動終了）
- **表示状態判定**:
  - `status === 'cancelled'` → 「中止」（一覧・詳細で明示、即時再公開対象）
  - `status === 'postponed'` → 「延期」
  - `status === 'scheduled'` かつ `now < effective_start_at` → **開催予定（未来）** ※一覧に含める
  - `status === 'scheduled'` かつ `effective_start_at <= now < effective_end_at` → **開催中**
  - `status === 'completed'` または `now >= effective_end_at` → **終了**（開催予定一覧から除外、詳細は過去情報として維持）

### 2.4 `articles` (`src/content/articles/{slug}.mdx`)

| フィールド | 型 | 要件 | 制約・補足 |
|---|---|---|---|
| `article_id`, `slug`, `title`, `description` | `string` | `article_id`/`slug` 必須(全)、他は公開必須 | `article_id`・`slug` 一意 |
| `publication_status` | enum | 必須(全) | `published` のみ公開 |
| `category` | enum | 公開必須 | `feature\|guide\|news\|voice\|snap` |
| `layout` | enum | 公開必須 | `article\|feature\|sponsored` |
| `eyecatch_asset_id` | `string \| null` | 任意（公開推奨） | `media_rights.asset_id` 参照（`scope: web` 必須） |
| `is_pr` | `boolean` | 必須(全) | `true` の場合 `layout: sponsored` 推奨、`sponsor_brand_id` 必須、`campaign_id` 必須 |
| `sponsor_brand_id`, `campaign_id` | `string \| null` | `is_pr: true` 時に公開必須 | `brands` / `campaigns` に実在し、スポンサー整合 |
| `post_campaign_policy` | enum \| null | `is_pr: true` 時に公開必須 | `keep_with_pr_label \| unpublish_on_end`（契約終了時の記事扱い） |
| `author_id` | `string` | 公開必須 | `editorial/authors.yaml` に実在 |
| `published_at`, `updated_at` | ISO 8601 | `published_at` 公開必須 | `updated_at >= published_at` |
| `admission_year` | `integer \| null` | 任意 | 対象入学年度 |
| `related_brand_ids[]`, `related_item_ids[]`, `tags[]` | `string[]` | 任意 | 実在ID・制御語彙を検証 |
| `theme` | object \| null | `layout: feature` 時任意 | 列挙型のみ許可（`palette`, `hero_style`, `heading_style`）。自由CSS禁止 |
| 出典・確認メタ | object | 公開必須 | `sources[]` / `verified_at` / `verified_by` |

### 2.5 `media_rights` (`src/content/media_rights/{asset_id}.yaml`)

| フィールド | 型 | 要件 | 制約・補足 |
|---|---|---|---|
| `asset_id` | `string` | 必須(全) | 一意・不変 |
| `r2_key` | `string` | 必須(全) | `MEDIA_PRIVATE` 内の原本キー |
| `public_variants[]` | array | 必須(空可) | 生成済み派生サイズ（`width`, `format`, `key`, `delivery_mode: public_r2\|gated_worker`） |
| `alt` | `string` | 公開必須 | 装飾画像のみ `""`（空文字）明示を許可 |
| `width`, `height` | `integer` | 公開必須 | 原本または基準寸法（CLS 防止用） |
| `focal_point` | `{x: 0..1, y: 0..1}` | 任意(既定 `{0.5, 0.5}`) | cover トリミング基準点 |
| `source_type` | enum | 必須(全) | `official\|ugc\|original` |
| `permission_status` | enum | 必須(全) | `pending\|approved\|expired\|revoked`（**初期値必ず `pending`**） |
| `allowed_scope[]` | enum[] | 必須(全) | `web`, `sns`, `ad`, `secondary_use` |
| `rights_holder_ref`, `consent_evidence_ref` | `string` | 公開必須 | **不透明な参照IDのみ**（契約書本文・個人名・証憑ファイル自体は Git 外保管） |
| `guardian_consent_required`, `guardian_consent_confirmed` | `boolean` | 必須(全) | `required === true` なら `confirmed === true` でないと公開不可 |
| `crop_allowed`, `edit_allowed` | `boolean` | 必須(全) | メーカー提供写真は原則 `crop_allowed: false` |
| `starts_at`, `expires_at`, `revoked_at` | ISO 8601 \| `null` | 任意 | 期限付き/撤回想定素材は必ず `delivery_mode: gated_worker` を使用 |

### 2.6 `campaigns` & `ad_placements`（契約と掲載枠の分離）

**`campaigns`** (`src/content/campaigns/{campaign_id}.yaml`):
- 必須(全): `campaign_id`, `sponsor_brand_id`（`brands`実在）, `title`, `status` (`draft|approved|paused|ended`), `start_at` (ISO), `end_at` (ISO, `start_at < end_at`), `related_article_ids[]`。
- **禁止**: 契約金額・請求情報・契約書原本を含めない。

**`ad_placements`** (`src/content/ad_placements/{placement_id}.yaml`):
- 必須(全): `placement_id`, `campaign_id`（`campaigns`実在）, `slot_name` (`top_primary|article_mid|article_end|event_featured` 等列挙), `target_url` (`https`), `start_at`, `end_at`（親 campaign 期間内かつ `start_at < end_at`、期限不明は公開不可）, `format` (`banner|native`), `status` (`draft|active|paused|ended`), `priority` (数値)。
- 条件付必須: `creative_asset_id`（画像使用時、**`allowed_scope` に `ad` 必須**）、`article_id`（`format: native` で自社PR記事へ誘導時）、`utm_campaign`。

#### 広告配信判定ルール（Server Islands / Worker 側で毎回評価）
以下を**すべて**満たす場合のみ配信（1つでも欠ければ fail closed → 固定高さ fallback 表示）：
1. `campaign.status === 'approved'` かつ `placement.status === 'active'`
2. `campaign.start_at <= now < campaign.end_at` かつ `placement.start_at <= now < placement.end_at`
3. 紐づく `creative_asset_id` の権利が `approved`・`scope: ad`・期間内・未撤回
4. `D1.delivery_blocks` に `campaign_id` / `placement_id` / `creative_asset_id` のいずれも含まれない
5. タイアップ記事内では、記事の `sponsor_brand_id` と異なる競合スポンサー枠を表示しない

### 2.7 `editorial` (`src/content/editorial/*.yaml`)

| ファイル | 内容 |
|---|---|
| `site.yaml` | `current_admission_year`（初期 `2028`）、サイト基本メタ、公開設定 |
| `homepage.yaml` | トップ編成（`topics`, `hero_features[1..3]`, `editors_pick`, `featured_items`, `featured_brands`, `seasonal_theme`, 各セクション表示切替） |
| `navigation.yaml` | 上部ナビ5項目（特集／ランドセル／ブランド／展示会／口コミ）、フッター導線 |
| `seasonal_features.yaml` | 季節テーマ許可リスト（春pink / 夏green / 秋sand / 冬blue） |
| `authors.yaml` | 執筆者・編集部プロフィール（`author_id`, 表示名、肩書き、紹介文。架空プロフィール禁止） |
| `redirects.yaml` | 旧URL → 新URL の 301 リダイレクトマップ |
| `vocabularies.yaml` | 色カテゴリ（`color_slug`）、都道府県（`prefecture_code`/`slug`）、素材・タイプ・タグの制御語彙 |

---

## 3. Cloudflare D1 スキーマと Git 参照整合（3テーブル）

UGC原本・同意書・PII は Git に保存しない。番号付き migration (`db/migrations/0001_init.sql` 等) で管理。

| テーブル | 主なカラム・制約 | 公開条件・整合性 |
|---|---|---|
| **`reviews`** | `review_id` PK, `brand_id` NOT NULL, `item_id` NULL可, `admission_year` INT, `model_year` INT, `rating_overall` INT NULL可 (`CHECK 1..5`), `pros`, `cons`, `deciding_factor`, `reviewer_attribute`（匿名・最小限）, `review_type`, `usage_months`, `is_incentivized` INT(0/1), `photo_asset_ids` TEXT(JSON配列), `approval_status` (`CHECK IN ('pending','approved','rejected','withdrawn')` DEFAULT `'pending'`), `consent_at`, `consent_version`, `approved_at`, `withdrawn_at`, `created_at`, `updated_at` | 取込スクリプト（`import-reviews.ts`）で `brand_id`/`item_id`/`model_year` を Git 公開マスターと照合。公開抽出は `approval_status='approved' AND consent_at IS NOT NULL AND approved_at IS NOT NULL AND withdrawn_at IS NULL` のみ。Index: `(brand_id, approval_status)`, `(item_id, approval_status)` |
| **`surveys`** | `survey_id` PK, `survey_version`, `admission_year` INT, `budget_range`, `selected_brand_id`, `considered_brand_ids` TEXT(JSON), `color_category`, `sns_used` TEXT(JSON), `exhibition_visits`, `satisfaction` INT NULL可 (`CHECK 1..5`), `consent_at`, `consent_version`, `created_at`, `withdrawn_at` | 集計・白書用。個人特定可能な自由記述を保存しない。Index: `(admission_year)` |
| **`delivery_blocks`** | `resource_type` (`'asset'\|'campaign'\|'placement'\|'article'\|'review'\|'page'`), `resource_id`（複合PK）, `blocked_at` NOT NULL, `reason_code` NOT NULL（PIIなし） | **ロールバックで解除されない独立した公開停止テーブル**。Worker/配信ゲートが参照 |

---

## 4. URL・ルーティング仕様表（P0 対象）

末尾スラッシュ統一（`trailingSlash: 'always'`）。空カテゴリ・未公開・fixture は出力・インデックス禁止。

| パス | テンプレート | インデックス | 初期公開条件 |
|---|---|---|---|
| `/` | `BaseLayout` | index | 必須 |
| `/feature/`, `/feature/[slug]/` | `BaseLayout` / `FeatureLayout` / `SponsoredLayout` | index | 必須 |
| `/guide/`, `/guide/[slug]/` | `BaseLayout` / `ArticleLayout` | index | 必須 |
| `/news/`, `/news/[slug]/` | `BaseLayout` / `ArticleLayout` / `SponsoredLayout` | index | 公開データあり時 |
| `/brand/`, `/brand/[brand_slug]/` | `BaseLayout` | index | 必須 |
| `/item/`, `/item/[brand_slug]/[item_slug]/` | `BaseLayout` / `ProductLayout` | index（恒久URLをcanonical、`?year=YYYY`切替） | 必須 |
| `/color/[color_slug]/` | `BaseLayout` | index | 主要色・公開商品あり時のみ |
| `/event/`, `/event/[prefecture_slug]/`, `/event/detail/[event_id]/` | `BaseLayout` | index | 対象地域・公開イベントあり時 |
| `/voice/` | `BaseLayout` | index | 承認済み公開データあり時 |
| `/year/[year]/` | `BaseLayout` | index | 初期 `2028` 必須 |
| `/search/` | `BaseLayout` | **`noindex, follow`** | 必須 |
| `/advertising/`, `/about/`, `/editorial-policy/`, `/privacy/`, `/contact/` | `BaseLayout` | index | 必須 |
| `/_preview/design-system/` 等 | — | **本番ビルド除外**＋preview は Cloudflare Access＋`noindex` | 開発・検証用のみ |
| `/award/`, `/research/` | — | — | 将来（実データ充足後） |

---

## 5. MDX 許可コンポーネント契約と CI バリデーション

- **実装ファイル（Phase 1-B 完了）**:
  - スキーマ定義: `src/lib/schemas.ts`（Zod 4）、Astro 接続: `src/content.config.ts`
  - 横断バリデータ & MDX AST 検証: `src/lib/validator.ts` / `scripts/validate-content.ts`
  - 日時・権利・年度/広告・D1 共通関数: `src/lib/date.ts`, `src/lib/media.ts`, `src/lib/content.ts`, `src/lib/d1.ts`
  - 期限付き/UGC 画像配信ゲート: `src/pages/media/[assetId]/[variant].ts`（URL形式 `/media/{assetId}/{width}-{format}/`、`trailingSlash: 'always'` 整合、fail closed）
  - Phase 1 無効化済み投稿 API スタブ: `src/pages/api/reviews.ts`（HTTP 405）
  - D1 マイグレーション: `db/migrations/0001_init.sql`
- **MDX AST 検証（`unified` + `remark-parse` + `remark-mdx` + `remark-frontmatter`）**:
  - **許可コンポーネントのみ使用可**: `Photo`, `ItemCard`, `BrandCard`, `EventCard`, `SnapGallery`, `ComparisonTable`, `CTA`, `FeatureHero`, `FeatureIndex`, `ChapterHeading`, `FullBleedPhoto`, `PhotoCollage`, `InterviewQuote`, `ProfileCard`, `FeatureCTA`。
  - **禁止**: 生 `<img>`、Markdown 画像 `![]()`、`<script>`、`<iframe>`、raw HTML、`import`/`export`、動的式による `assetId` / `itemId` 生成（リテラル参照のみ許可）。
- **公開ゲート判定**:
  - **新規・変更された公開コンテンツ**での未許諾・期限切れ・scope 不一致・参照切れ・必須項目欠落は **CI エラー（マージ・デプロイ阻止）**。
  - **既公開コンテンツの自然期限切れ**は、配信側ゲートによる強制非表示・代替表示＋警告通知とし、無関係な緊急修正や停止を妨げない。
