# rand. — DESIGN_SYSTEM

確定版 v1.0 / 2026-12-03 / デザイン・UIの正本

関連：[MASTER_SPEC.md](MASTER_SPEC.md) / [BUILD_PROMPTS.md](BUILD_PROMPTS.md) / [OPERATIONS_PLAYBOOK.md](OPERATIONS_PLAYBOOK.md)

## 1. デザインの決定事項

**EDITORIAL POP — 大人も子どもも楽しめるラン活マガジン。** 編集された誌面（Editorial）、遊び心（Playful）、リアルな暮らし（Authentic）、実用性（Functional）、信頼（Trustworthy）。メインリファレンスはHugMugのスマホ版。写真の大小・色面・欧文見出し・誌面的な章構成・スナップ・編集型タイアップを抽象化する。美的.comは商品情報と記事の連携・検索・読者企画の参考。既存媒体のロゴ・独自グラフィック・記事写真・画面を無断複製しない。

| 項目 | 確定 |
|---|---|
| 名称 | rand.（小文字＋ピリオド） |
| ロゴ | 承認済みプロトタイプの文字ロゴを維持 |
| 配色 | A: Editorial Pop。バターイエローを軸に複数色 |
| PC | レスポンシブ、記事は中央配置 |
| SP | 上部ヘッダーのみ、下部固定ナビなし |
| トップ順 | 大型特集→商品検索→新着 |
| 広告 | 純広告・ネイティブ広告中心 |
| 季節 | 特集・トップページの配色のみ変更、ロゴは固定 |

参照：`references/randoseru_design_preview.html`（同梱の承認済みHTMLをそのまま保存）。HTMLはレイアウト確認用で、実画像・実商品・動作する検索や広告を含まない。フォントは端末の利用可能なものにフォールバックする。正式実装は以下の数値と操作仕様を優先し、画面の印象はプロトタイプを基準とする。

参考URL： https://hugmug.jp/ / https://www.biteki.com/ / https://brik.co.jp/gallery/detail/10027 。現行CSSの実測値ではなくrand.向けに合意した提案値。参考サイトの更新によって自動変更しない。

## 2. ロゴ・タイポグラフィ

ロゴは新規シンボルや別のフォントに変更しない。承認済みHTMLの `.sitehead .logo` は `font: 800 30px/1 Archivo, Arial, sans-serif; letter-spacing: -.06em`。色はINK #252521、表記は `rand.`。フッターはArchivo 800 26px相当（プロトタイプの字組を保持）。本番ではArchivoの読み込みによる差を実表示で確認し、承認済みの印象を守る。SVG化するなら同じ字形・字間とアクセシブルな名称を保持し、勝手な装飾は追加しない。商標/ドメイン確認とフォントライセンス確認は別途。タグライン「親子で見つける、6年間の相棒。」。リンク先はトップ、accessible nameはrand. トップページ。

| 用途 | フォント | weight |
|---|---|---:|
| 欧文セクション見出し | Archivo | 800 |
| 欧文サブ見出し | Archivo | 600–700 |
| 日本語タイトル | Noto Sans JP | 700 |
| 日本語見出し | Noto Sans JP | 600–700 |
| 本文 | Noto Sans JP | 400 |
| 商品価格 | Archivo / Noto Sans JP | 500–700 |
| 日付・カテゴリ | Archivo / Noto Sans JP | 500–700 |
| 特集装飾 | Noto Serif JP等 | 企画限定 |

日本語fallback: Hiragino Sans, Yu Gothic, Meiryo, sans-serif。欧文fallback: Arial, sans-serif。フォントはライセンスを確認してセルフホスト/サブセット化、woff2、font-display: swap等を検討。ロゴ・価格・見出しの字幅変化とCLSを実測。余計なウェイトやフォントは増やさない。

| 要素 | SP px | PC px | line-height |
|---|---:|---:|---:|
| 特集メインコピー | 32–36 | 44–56 | 1.2–1.35 |
| 欧文セクション見出し | 28 | 36 | 1.15 |
| H1 | 26 | 36 | 1.5 |
| H2 | 22 | 28 | 1.5 |
| H3 | 18 | 22 | 1.6 |
| 本文 | 16 | 16 | 1.9 |
| 大型カードタイトル | 19 | 22 | 1.5 |
| 通常カードタイトル | 14 | 16 | 1.6 |
| 商品名 | 14 | 16 | 1.5 |
| 商品価格 | 18 | 20 | 1.3 |
| ボタン | 14 | 14 | 1.5 |
| 日付・カテゴリ | 11–12 | 12 | 1.4 |
| キャプション | 12 | 13 | 1.6 |

日本語本文字間 .025em、見出し .02em、欧文大型見出し -.025em（ロゴ -.06em は例外）。CSS remを基本に、ブラウザ文字拡大を尊重。日本語禁則・長い商品名・英数字の折返しを確認する。視覚見出しとHTML見出し階層を一致させる。本文中のリンクは色だけに依存せず下線等を付与。

## 3. カラー・トークン

| Token | HEX | 使い方 |
|---|---|---|
| paper | #FFFFFF | 背景・本文 |
| cream | #FAF8F3 | 補助背景・フッター |
| ink | #252521 | 主文字・ボタン |
| text-secondary | #66645F | 補助文字 |
| border | #DEDAD2 | 罫線（操作境界は必要に応じ濃色） |
| product | #F2F2EF | 商品画像背景 |
| feature | #F5DA79 | Butter Yellow / 基調・特集 |
| snap | #EAB7C6 | Dusty Pink / SNAP |
| guide | #DDE7D3 | Soft Green / GUIDE |
| event | #B9CDE7 | Mist Blue / EVENT |
| voice | #D8CCE9 | Lavender / VOICE |
| brand | #E9DCC7 | Sand / BRAND |

カテゴリ色は色面・ラベル・見出しに使用。通常記事・商品背景は白またはニュートラル。原則黒ボタン＋白文字、二次CTAは罫線。色だけで状態・分類を伝えない。PR表記は色によらず文字と枠で視認できること。エラー・フォーカス等はAAを満たす別トークンをテストして定義する（フォーカス候補 #224B77）。季節の特集背景：春pink、夏green、秋sand、冬blue、ロゴ/本文/ナビは固定。タイアップは契約で許可されたブランド色を企画内に限定、読みやすさ・PRは共通。個別CSSの乱用を禁止。

```css
:root {
  --color-paper: #fff; --color-cream: #faf8f3;
  --color-ink: #252521; --color-text-secondary: #66645f;
  --color-border: #dedad2; --color-product: #f2f2ef;
  --color-feature: #f5da79; --color-snap: #eab7c6;
  --color-guide: #dde7d3; --color-event: #b9cde7;
  --color-voice: #d8cce9; --color-brand: #e9dcc7;
  --font-body: 'Noto Sans JP', 'Hiragino Sans', 'Yu Gothic', Meiryo, sans-serif;
  --font-display: Archivo, Arial, sans-serif;
  --font-size-body: 1rem; --font-size-h1: 1.625rem; --font-size-h2: 1.375rem;
  --line-height-body: 1.9;
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px;
  --space-6: 24px; --space-8: 32px; --space-12: 48px; --space-16: 64px; --space-24: 96px;
  --container-max: 1200px; --article-max: 720px;
  --mobile-gutter: 16px; --mobile-grid-gap: 12px;
  --radius-photo: 0px; --radius-button: 2px; --radius-small: 4px;
}
```

上記は最低限のトークン。Tailwind側から参照し、二重定義しない。デザインシステムのpreviewに色/文字/ボタン/カード/各状態を並べる。

## 4. レイアウト・余白

SP 390px基準、320px以上対応。PC 1440px基準、1920px以上でも中央max幅。SP 4列グリッド、記事/商品カードは2列（390px−32px−12px=346px、173px/枚）。PC 12列グリッド、記事3–4列/商品4列。左右16px(SP)、32px以上(PC)、コンテナ最大1200px、記事本文最大720px。カード横gap 12/24px、縦24/32px、セクション間48/72px。特集・色面の内部padding 16–32px、大型特集は64–96pxも可。4/8/12/16/24/32/48/64/96の余白スケールを使用。

ブレークポイントは実装基準として 768px（タブレット・2〜3列）、1024px（PC・3〜4列）を採用、320/375/390/430/768/1024/1440/1920で確認。写真は角丸0、商品0–4、色面0–8、ボタン2–4、カテゴリ2–4px。1px罫線/強調2px、シャドウ原則なし。PCは中央記事に必要に応じ関連記事・広告の補助カラム（本文幅を侵食しない）、トップや図鑑は横幅を使う。スマホ版の単なる拡大や固定幅レイアウト禁止。

## 5. 写真・アセット設計

| 用途 | 比率 | 推奨元サイズ |
|---|---|---|
| トップ大型特集 | 4:5 | 1600×2000 |
| 通常記事カード | 4:3 | 1200×900 |
| スナップ | 3:4 | 1200×1600 |
| 商品カード | 1:1 | 1200×1200 |
| 記事横写真 | 4:3 / 16:9 | 1600×1200 / 1600×900 |
| OGP | 1.91:1相当 | 1200×630 |
| Instagram | 4:5 | 1080×1350 |
| Stories | 9:16 | 1080×1920 |

特集/スナップはcover＋`focal_point: {x: 0..1,y: 0..1}`、商品はcontain＋ニュートラル背景、メーカー提供写真は原則トリミングなし、許諾されたときのみ編集。記事本文は構図を尊重。広告は契約比率。実物の色や形を変える加工は禁止。子どもの顔・ランドセルが不自然に切れないようレビューする。

R2 privateに原本、承認済み派生は公開条件に応じpublicまたはゲート付き配信。320/480/768/1200/1600px等（原画像を超えて無意味に拡大しない）をsharpで変換、EXIF/GPS等削除・向き補正。WebP中心、AVIFは効果/互換検証後。`srcset`/`sizes`、width/height/aspect-ratio必須。LCP画像をlazyにしない、必要ならfetchpriority=high、下部lazy。記事代表画像は可能な限り幅1200px以上（Discoverは保証しない）。OGPも権利・期限対象。商品写真と編集写真は撮影スタイルを分ける。自然光/適度な露出/生活感を許容、文字入れ最小、生成画像を実商品/実購入者/取材写真と混同させない。保護者同意、名札/学校/住所/位置の目視確認。詳しくはMASTERと運営手順。

## 6. 共通UI・コンポーネント

| コンポーネント | 契約・仕様 |
|---|---|
| Header / Navigation / Footer | 60px SPヘッダー、検索左・中央ロゴ・メニュー右、44pxナビ、TOPICS、フッタータグライン/運営情報/SNS |
| Button / Link / Badge / PRBadge | 黒一次、罫線二次、最小44px操作、PR/提供者を表示 |
| Photo | assetId、ratio、sizes、alt override、focalPoint、priority。権利/寸法/代替処理一元化 |
| FeatureCard | 大型写真4:5（トップ）/4:3（他）、大見出し、色面、issue/年度、1リンク |
| ArticleCard | 4:3、タイトル14/16px bold、カテゴリ11–12px、日付、SP2列、PR明示 |
| SnapCard / SnapGallery | 3:4、SP2列または手動横スクロール、許諾済み画像、体験談への導線 |
| CompactCard | 1:1サムネ96px前後、カテゴリ/日付、右にタイトル。関連記事/NEWS/ランキング |
| ItemCard / ItemGrid | itemId, year, variantId（年度固定可）、価格・重量・素材・画像・詳細リンク。商品一覧と記事内のvariantを分ける |
| BrandCard / EventCard / ReviewCard | ブランドID・イベントID・reviewIdをキーにデータを描画、公開条件を守る |
| ComparisonTable | 年度/単位明示、横スクロール可能、表ヘッダー適切。機能としての商品比較はP1 |
| CTA | brandId, type=official/catalog/event_reservation, campaignId等、外部遷移と計測 |
| RelatedArticles | タグ/ブランド/商品IDで関連付け、現在記事を除外、公開のみ |
| TableOfContents | 長文で表示、アンカー、フォーカスとsticky header offset |
| FeatureHero / FeatureIndex / ChapterHeading | 特集表紙・目次・章番号・欧文＋日本語補助 |
| FullBleedPhoto / PhotoCollage | 画面幅/2–4枚、権利・レスポンシブ |
| InterviewQuote / ProfileCard | 取材原文・匿名化、架空のプロフィール禁止 |
| FeatureCTA / AdSlot | 次企画/広告、固定寸法、非掲載時fallback |

記事カードは画像とタイトルをまとめて1リンク（入れ子リンク禁止）、focus-visible、PRはカードでも隠さない。日付はYYYY.MM.DD。タイトルは3–4行目安、切る場合もリンク名に全文、文字を極端に縮めない。タグは写真内右上（プロトタイプ）または隣接、写真の重要部分を覆わないこと。商品カードのクリックと色選択・保存を別の操作にする。swatchは色名を併記/accessible name、単なる見本は13px程度可、操作なら44px領域。色未確定時に架空のswatchを生成しない。

商品カード：1:1写真、ブランド名、商品名、税込価格（不明は未公表）、重量・素材、年度（一覧の文脈で明確かつカード情報も保持）、色・販売状況、詳細への導線。SP2列・PC4列。通常一覧は中立順、広告はPR別枠。お気に入り/比較チェックはP1、口コミ評価は十分な実データ後。記事内商品カードは100px前後のサムネ＋情報＋リンク、取材/PRは年度固定。商品ごとに不明時・終売時・画像なしの状態を用意する。

## 7. ページテンプレート

### 7.1 トップ（SP）

順序固定の基本：ヘッダー→カテゴリナビ→TOPICS→大型特集（FEATURE、4:5写真・コピー、手動切替1〜3件）→FIND YOUR BAG.（色、価格、ブランド、展示会＋重量へのアクセス）→NEW.（2列）→top_primary広告/自社企画→RANDOSERU SNAP.（pink）→EDITOR'S PICK.→ITEM.→BRAND.（編成可）→EVENT.（blue）→VOICE.（lavender）→FOLLOW US.→フッター。トップの編成は`editorial/homepage.yaml`で変更し、ソース修正不要。未充足のVOICE等は非表示/自社案内、架空記事で埋めない。季節テーマはトップ・特集に限る。ヘッダーは上スクロールで再表示、常時巨大固定なし。ナビの項目は「特集」「ランドセル」「ブランド」「展示会」「口コミ」、横スクロール可。下部固定ナビなし。PCは大型写真と補助企画のグリッド、検索/商品一覧を横幅に応じ展開。

### 7.2 通常記事

共通ヘッダー→パンくず→カテゴリ/PR（該当時）→H1→公開/更新/著者→アイキャッチ→リード→必要なら目次→本文（H2/H3、写真、キャプション、引用、商品カード）→章間にarticle_mid（長文のみ）→まとめ/関連商品/展示会→著者・出典・確認日・SNSシェア→article_end→関連記事→フッター。本文段落間24px、H2前40px程度/上罫線2px（プロトタイプの表現）、本文16px/1.9。途中広告で文章や見出し直後を不自然に分断しない。

### 7.3 大型特集

通常記事と別の`FeatureLayout`。企画固有色面・表紙4:5・大コピー→導入→INDEX→章見出し（番号＋欧文）→FullBleedPhoto/PhotoCollage/InterviewQuote/ProfileCard/ItemCard→次章→関連CTA/クレジット。MDXは共通部品だけで構成。テーマ例：

```yaml
layout: feature
theme:
  palette: butter-yellow
  hero_style: magazine-cover
  heading_style: chapter-number
```

選択肢はスキーマで列挙し、自由なCSS挿入を禁止。基本色名とpaletteの対応表を定義する。特集の見本「好きな色と、はじめての春。」は構成サンプルであり実取材ではない。

### 7.4 タイアップ

`SponsoredLayout`：最上部に「PR / 提供：ブランド名」（ファーストビュー、写真/コピーより前）→企画表紙4:5・ブランド名→読者への導入→章（課題/ものづくり/使用体験※実施したときのみ）→商品情報（固定年度・出典）→一次CTA公式/二次カタログ/展示会→Sponsored by/撮影・編集・確認日→関連記事。SNSや一覧でもPR。PR NEWS（短い新商品/展示会）、BRAND STORY（取材）、PRODUCT FEATURE（機能紹介）の3種をP0共通部品で実装。SNAP TIE-UP/SPECIAL LPは将来。スポンサー色は特集内だけ許容、別メーカー広告枠は原則出さない。広告契約期間終了時のPR記事扱いは契約で指定（公開保持ならPR表記維持、終了時非公開契約なら配信ゲート/再公開で停止）。

### 7.5 商品・ブランド・展示会

商品詳細：パンくず、ブランド/商品/対象年度→メイン画像＋ギャラリー→価格/重さ/素材/販売状態→カラー→公式/カタログCTA→特徴/編集コメント→詳細表→承認口コミ/スナップ→関連展示会/商品/記事。年度切替時に全情報と画像を一貫変更、URLに保持。商品一覧：対象年度→絞り込み（SPはボタンから開く、PCは横またはサイド）→件数/解除→商品2/4列→ページ分割または適切な遅延表示。ブランド詳細：ストーリー/代表写真/価格帯/保証/関連商品/イベント/記事/口コミ/公式。イベント：地域・開催日/予定/開催中/中止を文字で表示、会場/参加ブランド/予約リンク/出典・確認日、0件案内。イベント予約は外部公式ページに誘導。検索は結果0件時に条件解除を提供。単純な無限スクロールだけに依存しない。

## 8. 広告レイアウト

| slot ID | 位置 | 形式 | 優先 |
|---|---|---|---|
| top_primary | トップNEW直後 | 300×250 / native | P0 |
| article_mid | 通常記事中盤・章間 | 300×250 | P0 |
| article_end | 通常記事末尾、関連記事前 | native | P0 |
| event_featured | 展示会一覧 | PRイベントカード | P0 |
| top_secondary | トップ中段 | 16:9/native | 将来 |
| brand_featured | ブランド一覧 | PRブランドカード | 将来 |
| item_list_sponsored | 商品一覧 | PR商品カード | 将来 |
| desktop_sidebar | PC補助カラム | 300×250 | 将来 |

初期は4枠のみ実装。ネイティブカードは4:3/16:9、PR/提供元を明記。広告がないときは空の大枠を残さず同寸法の自社企画等に置換（静的生成段階で枠自体を省く場合は初回HTMLで確定）。動的なサイズ変動は禁止。広告と本文を罫線/余白/ラベルで区別。全画面・ポップアップ・下部追従・自動動画・FV占有バナーは不採用。短記事に無理に中盤広告を入れない。契約期間/視認計測/権利はMASTERに従う。

## 9. 操作・アクセシビリティ・速度

Lucide等のSVGを初期使用、ランドセル/パレット/カレンダー等の主要カテゴリは将来独自化。アイコンを単独で使う場合は名前付与。メニュー・絞り込みパネルは開閉・Esc・フォーカス制御・スクロール復帰。カルーセルは手動優先、前後ボタン・位置表示・スワイプ、キーボード対応。アニメーション150–250ms、reduced motion対応。パララックス/自動動画/ロード演出は不要。操作状態：default/hover/focus/active/disabled/loading/error/empty を共通UIに定義、エラーに回復手段を提示。

WCAG 2.2 AAを目標、本文コントラスト4.5:1（大文字等の例外は基準準拠）、非テキストUI3:1を確認、44×44pxを原則タップ領域。フォームラベル・エラー、skip link、見出し階層、キーボード、alt、文字拡大・横幅320pxで意図しない横スクロールなし。CSS/JS最小化、LCP≤2.5s/INP≤200ms/CLS≤0.1（実ユーザーp75）、初期はラボ結果を別管理。外部SNS埋込みは必要時のみ、同意・速度を考慮しリンク/許諾画像で代替。

## 10. デザイン成果物と検収

- `src/styles/tokens.css`, `global.css`, `typography.css`。Tailwindはtokens参照。
- `src/components/ui/`, `cards/`, `editorial/`, `advertising/`, `navigation/`、5レイアウト（Base/Article/Feature/Sponsored/Product）。
- `docs/design-references.md`, `photo-guidelines.md`, `page-templates.md`, `advertising-design.md` は本書の節を参照し、実装差分だけ記録。
- 非公開`/_preview/design-system/`（本番除外/アクセス制限）でトークン・全カード/状態・5主要画面を一覧。テストfixtureを使い本番データとは分離。
- Playwrightで各画面幅、キーボード、カード、年度、広告表示/停止、権利代替、PR、0件、遅延画像、メニューを確認。390pxのトップ/通常/特集/タイアップ/商品一覧のスクリーンショットを承認済みHTMLと照合。実写真（許諾済み）で最終デザイン確認。PCも確認。
- ロゴはプロトタイプの字組を維持し、デザイン担当の主観で変更しない。差がある場合はfontロード/フォールバックを確認し、人間の承認を得る。

追加で決定した実装値：breakpoints、UI状態、イベントの未確定日付扱い、タイアップ終了時の契約別扱い等は合意方針を具体化したもの。変更はdecision logで管理する。
