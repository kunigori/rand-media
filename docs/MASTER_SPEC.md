# rand. — MASTER_SPEC

確定版 v1.0 / 2026-12-03 / 事業・機能・技術の正本（実装前）

## 0. 読み方と決定事項

本書、[DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)、[BUILD_PROMPTS.md](BUILD_PROMPTS.md)、[OPERATIONS_PLAYBOOK.md](OPERATIONS_PLAYBOOK.md) を正本とする。事業・技術は本書、視覚・UIはDESIGN_SYSTEM、実装順・受入条件はBUILD_PROMPTS、日常運営はOPERATIONS_PLAYBOOKを優先する。旧提案やHTMLプロトタイプは参考資料であり、矛盾する場合は正本を優先。相互に矛盾を発見したら勝手に仕様変更せず、差分・影響・修正案を運営者に提示する。構築時点で公式仕様と依存関係を確認し、検証結果を記録する。本書の仕様は合意済みだが、価格・KPI・工数・スケジュールは仮説であり、実装・商標・法務・市場検証済みではない。

| 項目 | 確定方針 |
|---|---|
| メディア名・ロゴ | `rand.`（小文字＋ピリオド）。承認済みHTMLの文字組みを採用。詳細はDESIGN_SYSTEM |
| ビジョン | 親子で見つける、6年間の相棒。ランドセル選びから入学までを楽しむ |
| 参考 | HugMugのスマホ版を主軸、美的の商品DB・編集企画を補助参考。独自ブランドとして制作 |
| デザイン | Editorial Pop、バターイエロー＋カテゴリ色、白基調。季節変更はトップ・特集のみ |
| PC/SP | SPファースト、PCレスポンシブ＋記事中央、上部ナビのみ |
| トップ | 大型特集→商品検索→新着 |
| 収益 | メーカー直接の純広告・編集型ネイティブ広告・年間契約。ASP依存なし |
| 運営 | 1人＋Antigravity。Git-First、初期CMS・会員・独自管理画面なし |
| 配信 | Astro + Cloudflare Workers Static Assets（Pages不採用）、必要箇所のみ動的処理 |
| 保存 | Git＝編集データ、R2＝画像（公開/非公開分離）、D1＝UGC・アンケート |

仮の技術識別子を `rand-media` に統一する（リポジトリ、Worker等。実際の空き状況・既存リソース確認後に変更可）。ドメイン未確定。仮URL・ID・測定ID・シードデータを本番に残さない。名称・ロゴはデザインとして確定したが、商標・ドメイン・フォントライセンスは公開前に確認する。

## 1. 事業方針

記事を作るだけでなく、ブランド・商品・展示会・口コミ・読者接点を年度を越えて蓄積する。世界観と専門性を両立し、購入検討者とメーカーをつなぐ。読者はラン活中の保護者・子ども・祖父母、入学後の購入者。最初の主対象は2028年4月入学。毎年ユーザーが入れ替わるため、購入後の体験を翌年度の情報資産へ循環させる。

認知（Instagram/Threads/Discover）→情報収集（SEO・特集・ガイド）→比較（図鑑・口コミ）→行動（カタログ・展示会・公式サイト）→購入/入学（スナップ・アンケート）→次年度のコンテンツ資産。比較情報を否定せず、価格競争に偏らない。将来は入学準備→小学生ファミリー領域へ拡張するが、初年度は専門性を守る。

| 柱 | 目的・内容 |
|---|---|
| FEATURE | 親子の暮らし、通学コーデ、収納、取材特集、タイアップ |
| BRAND | ブランドの背景、保証、代表商品、店舗、公式・カタログリンク |
| ITEM | 年度別の価格・重量・素材・色・サイズ・販売状況 |
| VOICE / SNAP | 許諾済み体験談、購入理由、使用感、写真 |
| EVENT | 全国展示会、日程、都道府県、予約、参加ブランド |
| GUIDE | 選び方、時期、予算、素材、準備 |
| NEWS | 新作・新色・発売・受付情報（量産しない） |

集客優先：SEO・Instagram、次にThreads・LINE・メーカー紹介、Discoverは補助（保証なし）、Pinterestは検証、動画は将来。工数配分の目安：図鑑25%、ガイド20%、特集20%、口コミ15%、展示会15%、ニュース5%。読者組織（仮称ラン活フレンズ、初年度30〜50組）、ラン活白書（調査方法・回答属性・母数・偏り明示）、ランドセルアワード（回答数が不十分なら調査結果のみ）を段階導入。協賛と評価・受賞は分離する。

## 2. 収益・KPI

| 広告商品 | 仮価格・税別 |
|---|---:|
| PR NEWS | 3〜5万円 |
| ブランドPR | 5〜10万円 |
| タイアップ（記事＋SNS） | 15〜25万円 |
| プレミアム（取材＋特集＋SNS） | 30〜50万円 |
| 展示会PR | 5〜15万円 |
| トップ枠 | 月5〜15万円 |
| 年間ブランドパートナー | 年30〜100万円 |
| 独自調査 | 10〜30万円 |
| 二次利用 | 別途見積・権利確認 |

年60万円プラン例：ブランドPR年間掲載、新商品PR年2回、タイアップ年1回、SNS、展示会PR、レポート。仮試算：8社×60万円＋単発12本×25万円＋その他10件×5万円＝830万円/年（約69.2万円/月、利益ではない、重複計上禁止）。基本情報は無料掲載、広告で通常掲載順位・評価を変えない。AdSense等は初期不採用。広告予算・発注時期・制作原価・保証条件を営業ヒアリングで検証する。

KGI：広告売上・営業利益。新規契約数、成約率、単価、継続率。主要メディアKPI：購入検討につながる有効行動ユーザー数（初期定義：期間中に商品詳細閲覧・絞り込み適用・公式/カタログ/展示会リンククリックのいずれかを行った計測可能なユーザーを重複排除。計測不能者・同意拒否等の限界を明示。将来保存/比較を追加）。クリックは購入・予約完了と別。

| 指標 | 3ヶ月 | 6ヶ月 | 12ヶ月 |
|---|---:|---:|---:|
| 月間PV | 10,000 | 50,000 | 150,000 |
| 月間UU相当 | 4,000 | 20,000 | 60,000 |
| Instagram | 500 | 2,000 | 5,000 |
| LINE | 100 | 500 | 2,000 |
| 累計口コミ・回答 | 50 | 200 | 500 |
| ブランド | 15 | 25 | 40 |
| 商品モデル | 50 | 200 | 500 |
| 月間公式送客 | 200 | 1,000 | 3,000 |
| 累計有料広告主 | 1 | 3 | 8 |

すべて検証目標であり実績・予測でない。同じラン活時期で前年比較。開設前にメーカー接点を作る。2026年12月〜2027年1月MVP（15ブランド、50モデル、ガイド10本、特集5本、体験談20件目安・実許諾数に従う、主要都市イベント、媒体資料）。2〜4月集客・LINE・広告営業、5〜8月広告収益化、9〜11月白書・次年度営業。開発/SNS/営業は並行。日程は目安、架空データで件数達成しない。

## 3. スコープと優先度

- P0（公開必須）：主要ページ、共通UI・デザイントークン、MDX/YAMLスキーマ、商品年度・検索、展示会、関連記事、PR/画像権利/出典検証、R2分離、Git/CI/プレビュー、広告4枠・掲載期間制御・計測、媒体資料・運営/編集/問い合わせ/プライバシー、SEO・アクセシビリティ・復旧手順。D1は受け皿・移行と承認済み公開データの取り込み。フォームは外部サービスから開始。
- P1（公開後）：お気に入り（LocalStorage）、比較、LINE連携、口コミ投稿/審査UIの必要性検証、レポート自動化、年度更新補助、公式情報差分検知。
- P2（需要確認後）：会員・ログイン、読者コミュニティ、メーカー管理画面、CMS、診断・投票、広告配信基盤、ネイティブアプリ。初期に作らない。CMSはKeystatic/Pages CMS等を候補とするが無改修導入を保証しない。

## 4. URL・情報設計

| パス | 内容 | 初期 |
|---|---|---|
| `/` | トップ編成 | 必須 |
| `/feature/`, `/feature/[slug]/` | 特集 | 必須 |
| `/guide/`, `/guide/[slug]/` | ガイド | 必須 |
| `/news/`, `/news/[slug]/` | ニュース | データがある場合 |
| `/brand/`, `/brand/[brand_slug]/` | ブランド | 必須 |
| `/item/`, `/item/[brand_slug]/[item_slug]/` | 商品一覧/恒久商品URL | 必須 |
| `/color/[color_slug]/` | 需要・内容のある色別一覧 | 必須（主要色のみ） |
| `/event/`, `/event/[prefecture_slug]/`, `/event/detail/[event_id]/` | 展示会 | 必須（対象地域から） |
| `/voice/` | 口コミ・スナップ一覧、許諾済みのみ | データがある場合 |
| `/year/[year]/` | 入学年度特集（初期2028） | 必須 |
| `/search/` | 複合絞り込み、noindex,follow | 必須 |
| `/advertising/`, `/about/`, `/editorial-policy/`, `/privacy/`, `/contact/` | 運営・広告 | 必須 |
| `/award/`, `/research/` | アワード・調査 | 将来、実データ後 |

末尾スラッシュに統一。URL変更は301マップで管理。年度別商品表示は恒久商品URL内で年度切替（例 `?year=2028`、初期は恒久URLをcanonical、年度別独立ページは独自価値の確認後）。既定年度を編集設定 `current_admission_year` で明示、単純最大年にしない。ブランド/商品IDとslugは不変、終売しても有用な過去情報・後継導線を維持。空カテゴリを量産しない。未公開・存在しないIDは404（公開済みの意義ある過去ページは維持）。

検索は年度・色・価格帯・重量・ブランド・素材・タイプを対象。展示会は地域・開催予定を対象。初期は静的JSONインデックス＋クライアント絞り込み（Pagefind等は必要時）。絞り込み値をURLに保持し、リセット、件数、0件案内を用意。色・価格・重量が未公表なら該当条件に含めない。公開済みデータだけをインデックス化。結果の通常順は編集指定または安定した中立順、有料枠は別枠明示。

## 5. 技術構成・デプロイ

Astro（構築時の安定版・実動確認した版に固定）+ TypeScript strict + Tailwind（対応版を確認、tokens.cssを正本）+ MDX + Content Collections/Zod + Sitemap。Cloudflare Workers Static Assets + Astro Cloudflare adapter。Wrangler、sharp、tsx、Playwright。Nodeは22系の対応パッチを固定（非対応なら公式対応LTSへ変更提案）、npm lockfileをコミット。Pages設定・Pages Deploy Hookを使わない。Cloud Run/MySQL/Redisは不要。GitHub private repo、GitHub Actionsを唯一の通常本番デプロイ経路とする（Workers Buildsとの二重デプロイを避ける）。

```
運営者/Antigravity → branch → PR → validate/test/build → 非公開preview → 人間承認/main
 → 同一品質ゲートで本番build/deploy → Workers + Static Assets → 閲覧者
   Git: 公開用編集データ / R2: private & public / D1: UGCと同意・運用状態
```

- 記事・図鑑・一覧・主要展示会情報は静的HTML。広告枠のみ必要に応じServer Islands/Worker。正確な期限が必要な画像は配信側ゲート。すべてのページをSSR化しない。
- 展示会：`end_at > now` かつ公開中を開催予定として表示。未来のイベントも表示（開催中と区別）。終了時刻不明は `end_at: null` と日付のみ表示、終了日の翌日0時JSTを内部一覧除外境界とする（18時等を捏造しない）。イベント中止・延期は即時再公開。日次ビルド＋クライアント補助、検索用HTMLに主要情報を含める。
- 日次再ビルド目安00:05 JST（UTC 15:05）、遅延・失敗を想定。広告の時刻保証や権利撤回をこれだけに依存しない。週次リンク検査（月曜09:00 JST）。CI失敗を通知、外部403/429や一時障害は再試行・要確認扱い。
- Wrangler設定は選択したAstro/adapterの公式方式で生成・検証。Static Assetsの出力・entrypoint・bindingをビルド成果物で確認。`compatibility_date` は動作確認日で固定、`nodejs_compat` は必要時。D1 `DB`、R2 `MEDIA_PRIVATE` / `MEDIA_PUBLIC`（実際に必要なWorkerのみに付与）。`PUBLIC_SITE_URL`, `PUBLIC_R2_BASE_URL`, `PUBLIC_GA4_MEASUREMENT_ID` は公開設定、秘密はGitに置かない。preview/prodの資源・ID・権限を分離。
- デプロイはmainのレビュー済みコミットからのみ、手動・定時も同じvalidate/check/test/buildを通す。並行実行を制御し古い成果物による巻き戻りを防ぐ。previewには実UGC/PII・本番書込権限を与えない。公開前のpreviewはアクセス制限（noindexだけでは非公開にならない）。
- バックアップ：Gitリモートと定期エクスポート、D1の利用可能な復元/エクスポート、R2の必要な原本・権利記録を別保管。復旧演習と手順。ロールバック時も広告期限・撤回状態を巻き戻さない。

## 6. リポジトリ構成

```
AGENTS.md
README.md
docs/                     # 正本4点＋実装用の索引・補足（矛盾を作らない）
  README.md
  MASTER_SPEC.md
  DESIGN_SYSTEM.md
  BUILD_PROMPTS.md
  OPERATIONS_PLAYBOOK.md
  design-references.md
  content-schema.md
  architecture.md
  compliance-and-seo.md
  editorial-policy.md
  advertising-policy.md
  photo-guidelines.md
  page-templates.md
  advertising-design.md
  operations-playbook.md  # 正本へのリンクで可（重複禁止）
  prompt-templates.md
  product-vision.md
  decisions.md
  runbook.md
  references/randoseru_design_preview.html
.github/workflows/{ci,deploy,scheduled-rebuild,check-links}.yml
scripts/{validate-content,upload-r2,check-links,import-reviews,export-public-reviews}.ts
db/migrations/            # D1の番号付き移行（schema.sqlは必要時生成・参照用）
src/content.config.ts
src/content/{articles,brands,items,events,campaigns,ad_placements,media_rights,editorial}/
src/components/{common,ui,cards,mdx,editorial,advertising,navigation,dynamic}/
src/styles/{tokens,global,typography}.css
src/layouts/{BaseLayout,ArticleLayout,FeatureLayout,SponsoredLayout,ProductLayout}.astro
src/lib/{analytics,date,d1,media,content}.ts
src/pages/                # URL表に従う。_previewは本番除外/認証
 tests/{unit,e2e,fixtures}/
astro.config.mjs / tsconfig.json / wrangler設定 / package.json / package-lock.json / .env.example
```

編集用データと未公開情報はprivate repoでも別管理。UGC原本・同意証憑・契約金額・個人情報をGitに入れない。プレビュー/テストfixtureは本番コレクションに入れない。公開用の生成データはビルド中に生成しコミットしない。

## 7. データ契約（Zod + 横断バリデーション）

IDは不変の文字列（英小文字・数字・ハイフン推奨）、slugも一意（商品はブランド内）。年は入学年の整数。金額は税込円整数、重量g、サイズmm。URLはhttp(s)のうち公開先は原則https、危険なscheme不可。日時はタイムゾーン付きISO 8601、比較はUTC instantに正規化、表示JST。日付のみの情報を時刻に捏造しない。未知値はnull/未設定、公開必須項目だけ厳格に。`publication_status: draft|review|published|archived`（archivedは公開しない、公開保持した終売等はpublishedのまま状態を変更）。`source_url` または非公開資料の参照ID、`source_type: official_website|manufacturer_material|interview|survey|other`、`verified_at`, `verified_by`（人間の承認者の内部ID）、`updated_at`, `next_review_at` を基本メタデータとする。複数出典は `sources[]`（フィールドの対象を記載可）。下書きは欠落を許容、公開ゲートは拒否。AIが人間の確認日を捏造しない。

| コレクション | 主なフィールド（*は公開必須。条件付きの必須は下記） |
|---|---|
| brands | `brand_id*`, `slug*`, `name*`, `brand_type: kobo|maker|apparel|other`, `story`, `price_min/max`, `warranty_info`, `official_url*`, `catalog_url`, `eyecatch_asset_id`（未許諾時は正規代替）, `is_partner`（広告契約有無の内部派生情報、順位に使わない） |
| items | `item_id*`, `brand_id*`, `slug*`, `name*`, `versions[]*`。年ごとの仕様・価格・色・販売状態をversions内に保持 |
| events | `event_id*`, `title*`, `admission_year`, `prefecture_code*`, `prefecture_slug*`, `venue_name*`, `address`, `start_date*`, `end_date*`, `start_at`, `end_at`, `status: scheduled|postponed|cancelled|completed`, `reservation_required`（null可）, `reservation_url`, `official_url`, `brand_ids[]*`, `sessions[]`（必要時） |
| articles | `article_id*`, `slug*`, `category: feature|guide|news|voice|snap`, `layout: article|feature|sponsored`, `title*`, `description*`, `eyecatch_asset_id`, `is_pr*`, `sponsor_brand_id`, `campaign_id`, `author_id*`, `published_at*`, `updated_at`, `admission_year`, `related_brand_ids[]`, `related_item_ids[]`, `tags[]`, `theme`, 本文MDX |
| media_rights | `asset_id*`, `r2_key`, `public_variants[]`, `alt`, `width`, `height`, `focal_point`, `source_type: official|ugc|original`, `permission_status: pending|approved|expired|revoked`, `allowed_scope[]: web|sns|ad|secondary_use`, `rights_holder_ref`, `consent_evidence_ref`, `guardian_consent_required`, `guardian_consent_confirmed`, `crop_allowed`, `edit_allowed`, `starts_at`, `expires_at`, `revoked_at` |
| campaigns | `campaign_id*`, `sponsor_brand_id*`, `title*`, `status: draft|approved|paused|ended`, `start_at*`, `end_at*`, `related_article_ids[]`。金額・契約原本を含めない |
| ad_placements | `placement_id*`, `campaign_id*`, `slot_name*`, `creative_asset_id`, `article_id`（ネイティブ時）, `target_url*`, `utm_campaign`, `start_at*`, `end_at*`, `priority`, `format: banner|native`, `status` |
| editorial | `site.yaml`（current_admission_year、公開設定）, `homepage.yaml`（hero、sections）, `navigation.yaml`, `seasonal_features.yaml`, `authors.yaml`, `redirects.yaml`, 色カテゴリ・都道府県・タグ等の制御語彙 |

商品モデルの例（すべて架空、fixtureのみ）：

```yaml
item_id: demo-basic
brand_id: demo
slug: basic
name: ベーシックモデル
publication_status: draft
versions:
  - admission_year: 2028
    price_tax_in: 69000
    weight_gram: 1290
    material: 牛革
    inner_size: {width_mm: 235, height_mm: 310, depth_mm: 120}
    type: full-cover
    warranty_info: null
    release_date: null
    status: available
    official_url: https://example.com/2028/basic
    source_url: https://example.com/catalog
    verified_at: null
    variants:
      - variant_id: camel
        color_category: brown
        color_name: キャメル
        asset_id: null
        price_tax_in: null
        weight_gram: null
        status: null
  - admission_year: 2029
    status: upcoming
    price_tax_in: null
    weight_gram: null
    material: null
    variants: []
```

versionsは年一意、`status: upcoming|available|sold_out|discontinued|unknown`。年度別に素材/価格/重量/内寸/画像/保証/URL/出典/販売状況を保存。色別の異なる値はvariantに上書き（null＝モデル値に従う場合と未公表を区別する設計を実装時に文書化）。廃番フラグを一括で過年度へ適用しない。`ItemCard itemId` は編集設定の対象年度、`year` と `variantId` で固定可能。固定年度がなければ最新へ黙ってフォールバックせず欠落表示・検証。取材・PR・口コミは年度固定、一般ガイドは明示的に現行年度を選択。価格未公表は0円にしない。

## 8. D1 / UGC

UGCとアンケート原本はGitに格納しない。番号付きmigration、local/preview/prod分離。初期は外部フォーム→人間確認→CSVのローカル取込→D1。未承認は公開不可。自社投稿APIはPhase 2、初期は実装しないか明示的405/404のスタブ（書込不可）。

| テーブル | フィールド |
|---|---|
| reviews | `review_id` PK, `brand_id`, `item_id` nullable, `admission_year`, `model_year`, `rating_overall` nullable 1..5, `pros`, `cons`, `deciding_factor`, `reviewer_attribute`（匿名・必要最小限）, `review_type`, `usage_months`, `is_incentivized`, `photo_asset_ids` JSON, `approval_status: pending|approved|rejected|withdrawn`, `consent_at`, `consent_version`, `approved_at`, `withdrawn_at`, `created_at`, `updated_at` |
| surveys | `survey_id` PK, `survey_version`, `admission_year`, `budget_range`, `selected_brand_id`, `considered_brand_ids` JSON, `color_category`, `sns_used` JSON, `exhibition_visits`, `satisfaction` nullable 1..5, `consent_at`, `consent_version`, `created_at`, `withdrawn_at` |
| delivery_blocks（必要最小限の公開停止状態） | `resource_type`, `resource_id` 複合PK, `blocked_at`, `reason_code`（PIIなし）。ロールバックで解除されない配信拒否リスト |

レビューのbrand/item/年度をGitの公開マスターと取込時照合（DB間FKはない）。初期pendingを強制、同意・承認日時・撤回なしを公開条件。インデックス：reviews(brand_id,approval_status), (item_id,approval_status), surveys(admission_year)。CHECK制約、prepared statements、サイズ上限、JSON型・値検証、重複/再取込対策、migrationテスト。将来APIにはTurnstile等のbot対策、rate limit、入力検証、CSRF対策（必要に応じ）、認証なし管理操作を作らない。

承認済み口コミだけビルド時に匿名化済みスナップショットを生成（PIIを含まない、Gitに入れない、CI用fixture別）。撤回時は即時削除/再ビルド・キャッシュ無効化。厳密な撤回が必要な口コミは公開HTMLに直接焼き込まず配信ゲート付きで表示するか、該当静的ページをWorkerで一時ブロックして修正版に切替。公開中の配信状態を検証する。フォームは保護者の同意・利用範囲・撤回窓口を明記し必要以上に個人情報を取得しない。

## 9. 画像権利・CI・広告期限

R2 private：原本/未許諾/審査中（公開URLなし）。R2 public：承認済みかつ公開Web用途のみ、無期限に近い通常素材の派生物。期限付き・撤回が想定されるUGCはprivateから専用Worker経由で配信し、時刻・権利状態・拒否リストを確認（fail closed、キャッシュは期限内かつ撤回可能、厳密な場合no-store）。同じ画像のサムネ/OGP/画像変換キャッシュも対象。公開済み素材撤回時は対象キー/派生物の削除・パージ・サイト修正、SNS/広告の外部掲載先にも削除依頼（外部キャッシュの完全消去は保証不可）。30日前/7日前通知と期限切れジョブ。時刻で非表示を担保、日次CIエラーだけに頼らない。

画像は全て共通Photo等を通してasset_idで参照。MDX本文の生img、任意外部画像URL、未検証のJSX/動的ID、raw HTML/scriptを禁止（許可コンポーネントとリテラル/検証可能な参照のみ）。AST等でfrontmatterと本文・トップ編成・OGP・広告・カード内の全参照をチェック。altは装飾なら空を明示。EXIF等の除去、向き補正、複数派生サイズ、保護者の同意・名札・学校名・住所の目視確認。証憑の内容はGitに入れず不透明参照IDのみ。

CIゲート：Zod/ID・slugの一意性/参照整合性/年度・金額・単位/出典・人間承認/公開日時・下書き除外/PRスポンサー・campaign・placementの整合性/全画像のscope・許諾/公開用ビルドに秘密・fixtureなし。新規/変更された公開コンテンツの未許諾・期限切れ参照はエラー。既公開データの自然期限切れは配信時の強制非表示・代替＋警告・修正チケットとし、無関係な更新や緊急停止を妨げない（新規不正を許容しない）。現在時刻注入の単体テストで境界確認。記事でのPR表示は上部・一覧・SNS、広告枠は「広告/PR」明示とrel=sponsored。広告は campaign/placement とも approved/activeかつ `start_at <= now < end_at`、権利有効・停止リスト非該当のときのみ。期限不明は公開不可。表示しない場合は固定高さの自社企画fallback等でCLSを抑える。キャッシュ期限は広告切替時刻を超えない、停止時にパージできること。

## 10. SEO・分析・品質

静的HTML、title/description、自己参照canonical、OGP、`max-image-preview:large`、パンくず、サイトマップ公開対象のみ、著者/出典/確認日、内部リンク、404/301。構造化データはArticle/Breadcrumb/Product/Eventなどページ実体と現行Google要件に合うもののみ。架空の評価/価格・未実施のイベント・不適切なOfferは禁止。FAQは読者の必要性がある場合のみ。AIO目的でFAQを強制しない。検索結果noindex,follow、robotsでクロールを一律遮断しない。Discover流入は保証しない。

GA4イベントは一元ヘルパーで型付き、`brand_id`, `item_id`, `article_id`, `admission_year`, `campaign_id`, `placement_id`, `slot_name`, `outbound_type`等必要項目だけ。PIIや自由記述・トークン・URLクエリの個人情報を送らない。プライバシー・同意方針を適用、preview/testは本番計測しない。

| イベント | 発火条件 |
|---|---|
| view_brand / view_item / view_event | 対象ページ表示、1表示につき1回 |
| select_item / filter_item | 一覧の商品選択/実際の条件適用 |
| view_sponsored | PR記事表示 |
| view_ad | 実画面に50%以上が連続1秒見えた枠（初期独自定義、1ページ表示あたり枠/creativeで重複排除。業界認証指標ではない） |
| click_ad | 広告クリック、広告クリック集計の正本 |
| click_outbound | 公式/カタログ/展示会予約等への実クリック、`outbound_type`で内訳（旧click_official等と二重集計しない） |
| article_scroll | 25/50/75/90%の到達（各1回、読了の代理指標） |
| click_line | 登録導線クリック（実登録とは別） |
| add_favorite / compare_item / submit_review | Phase 2の実成功/操作 |

広告CTR=view_ad定義での表示回数に対するクリック数。クリックが表示条件前に発生する場合は定義を説明し、両集計の対象差を記録。媒体資料でPV/送客と実コンバージョンを区別。GA4/Search Console/Looker Studio、初期は手動レポートで可。LCP≤2.5秒、INP≤200ms、CLS≤0.1（実利用75パーセンタイル、初期ラボは代理検証）。WCAG 2.2 AAを目標、詳細はDESIGN_SYSTEM。ビルド成功だけで公開しない。

## 11. 未検証項目・公式確認先

市場/広告単価/トラフィック/運営工数は未検証。技術バージョン・Worker/R2/D1の料金と制限、GitHub private repoのブランチ保護機能、フォントライセンス、商標、プライバシー・外部送信規律・広告表示等の適用は構築/公開時に最新公式資料を確認し、判断記録を残す。

- Astro: https://docs.astro.build/ ／ https://docs.astro.build/en/guides/integrations-guide/cloudflare/
- Workers Static Assets: https://developers.cloudflare.com/workers/static-assets/ ／ D1: https://developers.cloudflare.com/d1/ ／ R2: https://developers.cloudflare.com/r2/
- Google検索: https://developers.google.com/search/docs ／ CWV: https://web.dev/articles/vitals
- 消費者庁: https://www.caa.go.jp/ ／ WCAG: https://www.w3.org/TR/WCAG22/

仕様の出典は元の事業提案、ユーザー添付の初期構築・運用・環境構築案、PMレビュー、デザイン協議とユーザーの最終承認。技術・運営上の矛盾を解消するための具体化（時刻境界、広告計測、識別子、公開停止経路、正本の優先順位等）は本書で明示した設計判断であり、実装検証を要する。
