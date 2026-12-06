# コンプライアンス・SEO・GA4計測・品質基準 (Compliance & SEO)

正本参照: [MASTER_SPEC.md](MASTER_SPEC.md) §9〜11 / [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) §9 / [OPERATIONS_PLAYBOOK.md](OPERATIONS_PLAYBOOK.md) §3

---

## 1. SEO・構造化データ仕様

| 項目 | 実装仕様 | 禁止事項 |
|---|---|---|
| **HTML出力** | 全主要ページを静的HTMLとして配信（初回HTMLに本文・商品仕様・イベント情報を含む） | クライアント描画のみへの依存 |
| **メタタグ** | 固有 `<title>`, `<meta name="description">`, 自己参照 `canonical`（商品年度 `?year=` は恒久URLを canonical）, OGP（`og:title`, `og:description`, `og:image`, `og:type`）, `max-image-preview:large` | 仮URL・シードデータの残存、未許諾OGP画像 |
| **インデックス制御** | `/search/` は `noindex, follow`。`/_preview/` は本番除外かつ preview 環境で Cloudflare Access + `noindex`。空カテゴリページを量産しない | `robots.txt` による一律クロール遮断 |
| **サイトマップ** | `@astrojs/sitemap` で**公開対象ページのみ**出力（`noindex`・404・preview・draft を除外） | 検索結果・下書き・fixture の混入 |
| **リダイレクト / 404** | URL変更は `editorial/redirects.yaml` で 301 管理。未公開・存在しない ID は 404。終売商品・終了イベントの意義ある過去ページは維持 | 過去URLの無計画な削除・ソフト404 |
| **構造化データ (JSON-LD)** | ページ実体と Google 最新要件に一致するもののみ実装: `BreadcrumbList`（全下層）、`Article`（記事・特集・ニュース、著者/公開日/更新日）、`Product`（実価格・仕様がある場合、Offer の不適切な記述禁止）、`Event`（実在展示会、中止時は `EventCancelled` 等） | 架空の評価（`AggregateRating`）・架空価格・未実施イベントの記述、AIO目的の FAQ 量産 |
| **E-E-A-T / 透明性** | 記事・商品・展示会に著者/編集部、一次出典、人間確認日（`verified_at`）、更新日を表示 | AIによる確認日の自動捏造 |

---

## 2. GA4 計測イベント仕様表 (`src/lib/analytics.ts`)

一元ヘルパーで型付き送信する。**PII（氏名・メール・住所・自由記述・トークン・クエリ内の個人情報）は一切送信しない**。`preview` / `local` / `test` 環境および同意拒否時は送信しない。

| イベント名 | 発火条件 | 主なパラメータ（型付き・必要最小限） | 重複防止・注意点 |
|---|---|---|---|
| `view_brand` | ブランド詳細ページ表示 | `brand_id` | 1ページ表示につき1回 |
| `view_item` | 商品詳細ページ表示・年度切替後表示 | `brand_id`, `item_id`, `admission_year` | 同一 `(item_id, admission_year)` につき1回 |
| `view_event` | 展示会詳細ページ表示 | `event_id`, `prefecture_code`, `admission_year` | 1ページ表示につき1回 |
| `select_item` | 一覧・記事内カードから商品を選択 | `brand_id`, `item_id`, `admission_year`, `list_name` | 実クリック時 |
| `filter_item` | 検索・一覧で実際に絞り込み条件を適用 | `admission_year`, `filter_keys`（色/価格帯/重量/素材等のキー名のみ） | 条件変更適用時（自由入力テキスト送信禁止） |
| `view_sponsored` | PR/タイアップ記事表示 | `article_id`, `sponsor_brand_id`, `campaign_id` | 1ページ表示につき1回 |
| `view_ad` | 広告枠の **50%以上が連続1秒以上** 画面内に視認された時 | `campaign_id`, `placement_id`, `slot_name`, `sponsor_brand_id` | 1ページ表示あたり `(placement_id, creative_asset_id)` で1回。**初期独自定義（業界認証指標ではない）** |
| `click_ad` | 広告枠の実クリック | `campaign_id`, `placement_id`, `slot_name`, `sponsor_brand_id` | 広告クリック集計の正本。`view_ad` 成立前クリックとの対象差を記録 |
| `click_outbound` | 公式/カタログ/展示会予約等の外部リンク実クリック | `outbound_type` (`official\|catalog\|event_reservation\|other`), `brand_id`, `item_id?`, `event_id?`, `campaign_id?` | 旧 `click_official` 等と二重集計しない。**クリックは購入・予約完了(CV)と別** |
| `article_scroll` | 記事本文 25 / 50 / 75 / 90% 到達 | `article_id`, `category`, `scroll_depth` (`25\|50\|75\|90`) | 各しきい値につき1回（読了代理指標） |
| `click_line` | LINE 登録導線の実クリック | `placement_location` | 実登録数とは別指標 |
| `add_favorite` / `compare_item` / `submit_review` | Phase 2 以降の実操作・成功時 | （P1/P2 設計時に確定） | P0 では実装しない |

- **有効行動ユーザー数（主要メディアKPI）**: 期間中に `view_item`・`filter_item`・`click_outbound` のいずれかを行った計測可能ユーザーを重複排除。同意拒否・広告ブロッカー等による欠測の限界をレポートに明記。

---

## 3. 法務・コンプライアンス・権利チェックリスト

本番公開前および規約・法令変更時に人間が公式一次情報を確認し、判断記録を残す。

| 領域 | 確認・遵守事項 | 主な参照先 |
|---|---|---|
| **景品表示法（ステマ規制）** | 広告主から対価・指示を受ける記事・枠・SNS投稿に一般消費者が明瞭に判別できる「PR / 提供：ブランド名」「広告」表記を冒頭・一覧・カード・SNS冒頭に表示。外部広告リンクへ `rel="sponsored noopener"` 付与 | https://www.caa.go.jp/ |
| **個人情報保護・子ども写真** | 口コミ/スナップは保護者の明示同意・利用範囲・撤回窓口を提示。不要な個人情報を収集しない。子ども写真の名札・学校名・住所・生活圏写り込みを目視確認＋EXIF削除。UGC原本は Git 外保管 | 個人情報保護委員会ガイドライン |
| **電気通信事業法（外部送信規律）** | GA4 等の外部送信先、送信情報、利用目的を `/privacy/` に明示（該当要件を人間が確認し、必要に応じ同意バナー/オプトアウトを実装） | 総務省ガイドライン |
| **商標・ドメイン** | メディア名 `rand.` の商標調査（第41類・第35類等）およびドメイン権利を本番公開前に確認 | J-PlatPat |
| **フォントライセンス** | `Archivo`（Omnibus-Type）および `Noto Sans JP`（Google）はいずれも **SIL Open Font License (OFL) 1.1** を 2026-12-06 確認済み（商用Web・ロゴ利用可、フォント単体販売不可、同梱・セルフホスト時はライセンス文・著作権表示を保持） | https://fonts.google.com/ |
| **著作権・引用・メーカー素材** | メーカー公式サイトからの無断転載・無断画像流用を禁止。許諾範囲（`allowed_scope`）と期限を `media_rights` で管理。参考媒体（HugMug / 美的等）の独自グラフィック・写真・UI複製禁止 | — |

---

## 4. アクセシビリティ・パフォーマンス目標

| 領域 | 目標・確認基準 |
|---|---|
| **WCAG 2.2 AA** | 本文コントラスト 4.5:1 以上、非テキストUI 3:1 以上、タップ領域原則 44×44px、skip link、論理的な見出し階層（H1→H2→H3）、キーボード全操作・Esc閉・フォーカス復帰、装飾画像以外の適切な `alt`、`prefers-reduced-motion` 対応、320px 幅およびブラウザ文字拡大で横スクロールなし |
| **Core Web Vitals** | 実ユーザー 75 パーセンタイル目標: **LCP ≤ 2.5秒**、**INP ≤ 200ms**、**CLS ≤ 0.1**。初期ラボ計測（Lighthouse / Playwright）は実利用指標と区別して記録 |
| **画像最適化** | `width`/`height`/`aspect-ratio` 必須、LCP画像は `lazy` 禁止（`fetchpriority="high"`）、下部画像 `loading="lazy"`、WebP レスポンシブ `srcset`/`sizes`、広告枠は固定高さで CLS を発生させない |
