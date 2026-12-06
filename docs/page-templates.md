# ページテンプレート・デザインコンポーネント仕様 (Page Templates)

正本参照: [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) §3〜7, §9〜10 / [MASTER_SPEC.md](MASTER_SPEC.md) §4

---

## 1. レイアウト・ブレークポイント・余白基準

| 項目 | 仕様 |
|---|---|
| **基準幅・検証幅** | SP 基準 `390px`（最小 `320px` 対応）、PC 基準 `1440px`（`1920px+` でも中央 max 幅）。検証幅: `320 / 375 / 390 / 430 / 768 / 1024 / 1440 / 1920px` |
| **ブレークポイント** | タブレット `768px`（2〜3列）、PC `1024px`（3〜4列） |
| **コンテナ / 本文幅** | 最大コンテナ `1200px`、記事本文最大 `720px`（PC は中央配置、必要に応じ本文幅を侵食しない補助カラム） |
| **グリッド** | SP 4列（記事・商品カードは2列、左右ガター `16px`・横 gap `12px`・縦 gap `24px`）。PC 12列（記事3〜4列、商品4列、左右ガター `32px+`・横 gap `24px`・縦 gap `32px`） |
| **セクション余白** | セクション間 `48px` (SP) / `72px` (PC)。余白スケール `4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96px` |
| **トークン一元管理** | `src/styles/tokens.css` を唯一の正本とし、`global.css` / `typography.css` および Tailwind v4 `@theme` から参照。個別 CSS の乱用禁止 |

---

## 2. 5大レイアウト仕様 (`src/layouts/`)

| レイアウト | 用途・対象ページ | 構成要点 |
|---|---|---|
| **`BaseLayout.astro`** | トップ、各種一覧、ブランド詳細、展示会、検索、固定ページ | Skip link → Header (60px) → Nav (44px) → `<main>` → Footer。下部固定ナビなし。canonical/OGP/構造化データ/GA4ヘルパー組込 |
| **`ArticleLayout.astro`** | 通常記事（`/guide/[slug]/`, `/news/[slug]/` 等） | パンくず → カテゴリ/PR → H1 → 公開/更新/著者 → アイキャッチ → リード → 目次（長文時）→ 本文（720px中央、段落間24px、H2前40px・上2px罫線）→ `article_mid`（長文章間のみ）→ まとめ/関連商品/展示会 → 出典・確認日・SNSシェア → `article_end` → 関連記事 |
| **`FeatureLayout.astro`** | 大型特集（`/feature/[slug]/`） | 企画固有色面（列挙 `theme.palette` のみ、自由CSS禁止）→ 4:5表紙＋大コピー → 導入 → INDEX → 章見出し（番号＋欧文＋日本語）→ `FullBleedPhoto` / `PhotoCollage` / `InterviewQuote` / `ProfileCard` / `ItemCard` → 次章/CTA/クレジット |
| **`SponsoredLayout.astro`** | タイアップ記事（`is_pr: true`） | **最上部ファーストビュー（写真・コピーより前）に「PR / 提供：ブランド名」** → 4:5表紙 → 導入 → 章構成 → 固定年度 `ItemCard` → 一次CTA（公式、`rel="sponsored"`）＋二次CTA（カタログ/展示会）→ `Sponsored by`・撮影/編集/確認日 → 関連記事（**別スポンサー広告枠を除外**） |
| **`ProductLayout.astro`** | 商品詳細（`/item/[brand_slug]/[item_slug]/`） | パンくず → ブランド/商品名/対象年度切替（`?year=YYYY`、全情報と画像を一貫更新）→ 1:1メイン＋ギャラリー → 価格（不明は未公表）/重量/素材/販売状態 → カラー選択 → 公式/カタログCTA → 特徴/編集コメント → 詳細仕様表 → 承認済み口コミ/スナップ → 関連展示会・商品・記事 |

---

## 3. デザインコンポーネント仕様表 (`src/components/`)

### 3.1 ナビゲーション・共通UI

| コンポーネント | 配置 | 主な Props / 契約 | 必須要件・UI状態 |
|---|---|---|---|
| `Header` / `Navigation` / `Footer` | `navigation/` | `currentPath`, `topics`, `navItems`（`editorial/navigation.yaml` 駆動） | SP 60px（検索左・中央 `rand.` ロゴ・メニュー右）、44px 横スクロールナビ（特集/ランドセル/ブランド/展示会/口コミ）、上スクロール再表示。メニュー開閉は Esc・フォーカストラップ・スクロール復帰対応 |
| `Button` / `Link` | `ui/` | `variant: primary\|secondary\|ghost`, `href?`, `disabled?`, `loading?` | Primary 黒 `#252521`＋白文字、Secondary 1px 罫線。最小 44×44px タップ領域。本文リンクは下線付与 |
| `Badge` / `PRBadge` | `ui/` | `category`, `label`, `sponsorName?` | カテゴリ色面＋文字（色だけに依存しない）。`PRBadge` は背景色にかかわらず枠線＋文字で 4.5:1 以上視認 |
| `Photo` | `common/` | `assetId`, `ratio`, `sizes`, `alt?`, `focalPoint?`, `priority?`, `fit?: cover\|contain` | `media_rights` 解決・権利ゲート URL 生成・`width`/`height`/`srcset` 一元化。未許諾/期限切れ時は安全な代替表示 |

### 3.2 カード・データ表示コンポーネント

| コンポーネント | 配置 | 主な Props / 契約 | 必須要件 |
|---|---|---|---|
| `FeatureCard` | `cards/` | `article`, `size: hero\|standard` | 4:5（トップ）/ 4:3（他）、大見出し、色面、issue/年度、カード全体1リンク（入れ子リンク禁止） |
| `ArticleCard` | `cards/` | `article` | 4:3、タイトル 14/16px bold（3〜4行目安、リンク名に全文）、カテゴリタグ（写真重要部を覆わない）、日付 `YYYY.MM.DD`、PR明示、SP2列 |
| `SnapCard` / `SnapGallery` | `cards/` | `items`, `layout: grid\|scroll` | 3:4、許諾済み画像のみ、体験談への導線、手動横スクロール対応（前後ボタン・キーボード操作） |
| `CompactCard` | `cards/` | `article` | 1:1 サムネ約 96px＋カテゴリ/日付/タイトル。関連記事・NEWS 向け |
| `ItemCard` / `ItemGrid` | `cards/` | `itemId`, `year?`, `variantId?`, `variant: grid\|inline` | 1:1 `contain`＋`#F2F2EF`、ブランド・商品名・税込価格（不明は未公表）・重量・素材・年度・販売状態。色選択とカード詳細リンクは別操作（swatch 操作時は 44px 領域、未確定色の架空 swatch 禁止）。`inline` は 100px サムネで取材/PRは年度固定 |
| `BrandCard` / `EventCard` / `ReviewCard` | `cards/` | `brandId` / `eventId` / `reviewId` | ID 参照で公開条件・状態（未来/開催中/終了/中止・承認済み匿名化）を厳守して描画 |
| `ComparisonTable` | `mdx/` | `rows`, `year`, `units` | 年度・単位を明示、横スクロール可能、適切な `<thead>`/`<th scope>` |
| `CTA` | `ui/` | `brandId`, `type: official\|catalog\|event_reservation`, `campaignId?`, `isSponsored?` | 外部遷移 `target="_blank" rel="noopener"`（広告時 `sponsored` 追加）＋`click_outbound` / `click_ad` 計測接続 |
| `RelatedArticles` / `TableOfContents` | `common/` | `currentArticleId`, `tags`/`brandIds`/`itemIds` / `headings` | 現在記事を除外・公開のみ。目次は sticky header offset とフォーカス移動対応 |

### 3.3 特集・広告コンポーネント

| コンポーネント | 配置 | 主な Props / 契約 |
|---|---|---|
| `FeatureHero` / `FeatureIndex` / `ChapterHeading` | `editorial/` | 特集表紙（4:5）、目次、章番号＋欧文＋日本語補助見出し |
| `FullBleedPhoto` / `PhotoCollage` | `editorial/` | 画面幅写真・2〜4枚コラージュ（すべて `Photo` 経由） |
| `InterviewQuote` / `ProfileCard` / `FeatureCTA` | `editorial/` | 取材原文引用、実在・匿名化プロフィール（架空禁止）、次章/図鑑導線 |
| `AdSlot` | `advertising/` / `dynamic/` | `slotName`, `contextSponsorBrandId?`（Server Island `server:defer` 実行、固定高さ・fallback 内蔵） |

### 3.4 共通 UI 状態定義

すべてのインタラクティブ部品・一覧・検索・カードで以下の 8 状態を定義し、`/_preview/design-system/` で一覧確認する：
`default` / `hover` / `focus`（`outline: 3px solid #224B77; outline-offset: 3px` 等 AA 確認済み） / `active` / `disabled` / `loading` / `error`（回復手段提示） / `empty`（0件時の条件解除・案内提示）。

---

## 4. トップページ編成仕様 (`editorial/homepage.yaml`)

ソースコードを変更せず YAML 編集のみで編成を更新する。基本順（**大型特集 → 商品検索 → 新着**）は固定。

1. `TOPICS` 帯（1行お知らせ）
2. `FEATURE`（大型特集：4:5表紙＋コピー、手動切替 1〜3 件）
3. `FIND YOUR BAG.`（カラー / 価格 / ブランド / 展示会 ＋ 重量・詳細検索へのアクセス）
4. `NEW.`（新着記事 2列）
5. `top_primary` 広告枠（未契約時は同寸法の自社企画 fallback）
6. `RANDOSERU SNAP.`（Dusty Pink 色面）
7. `EDITOR'S PICK.`
8. `ITEM.`（注目商品）
9. `BRAND.`（編成可）
10. `EVENT.`（Mist Blue 色面）
11. `VOICE.`（Lavender 色面。※実データ未充足時は非表示または募集案内）
12. `FOLLOW US.` → フッター
