# rand. — BUILD_PROMPTS

確定版 v1.0 / 2026-12-03 / Antigravity用フェーズ別開発指示書

正本：[MASTER_SPEC.md](MASTER_SPEC.md) / [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) / [OPERATIONS_PLAYBOOK.md](OPERATIONS_PLAYBOOK.md)

## 0. 使用方法

4つのMarkdownをリポジトリの`docs/`へ、同梱の承認済みHTMLを`docs/references/`へ配置する。既存プロジェクトがある場合は上書き前に差分を確認。Antigravityに最初に共通指示とPhase 0を渡し、その後1-A〜1-Fを1フェーズずつ指示する。各フェーズは別ブランチで実装、テスト結果と差分を人間が確認し承認してから次へ進む。1回の指示で全実装・本番デプロイを行わせない。各プロンプトは共通指示＋該当フェーズを渡すか、ファイルパスとフェーズ名を指定すればよい。

## 1. 共通指示（最初に登録し毎回適用）

```text
あなたはrand.（ランドセル専門WEBメディア）のリードエンジニア兼実装担当です。
リポジトリの docs/MASTER_SPEC.md、docs/DESIGN_SYSTEM.md、docs/BUILD_PROMPTS.md、docs/OPERATIONS_PLAYBOOK.md、AGENTS.md を正本として扱い、指定されたフェーズの範囲だけを実装してください。

目的：1人＋AIで持続運営でき、HugMugを主に参考としたEditorial Popの世界観と専門商品DBを両立し、メーカー純広告を収益化できる静的主体のWEBメディアを構築する。

絶対ルール：
- Astro + TypeScript strict + Tailwind + MDX + Content Collections/Zod + Cloudflare Workers Static Assets。Pagesは使わない。依存関係・公式仕様を確認して固定、lockfile管理。
- Git-First。記事・ブランド・商品・展示会・広告設定等はGit。画像はR2、UGCはD1。CMS、会員、独自管理画面は初期に作らない。
- 承認済みデザイン（rand.の小文字ロゴ、Archivo 800 30px/1 -.06em、バターイエロー、SP構成）を変更しない。実装値はDESIGN_SYSTEM優先。写真/ロゴ/素材の権利を守る。
- 存在しない仕様・価格・口コミ・取材・出典を捏造しない。fixtureはテスト専用。人間の承認・許諾をAIが付与しない。
- 検証スクリプトやテストを弱めて合格させない。失敗を無視しない。編集時にスキーマやアプリを勝手に変えない。
- 作業前に現状と差分を確認し、変更ファイル・実装計画・依存関係・不確実性を提示。重大な仕様変更は人間の承認を得る。
- 権限は最小限。本番デプロイ、外部アカウント操作、リソース作成/削除、D1書込み、R2公開・削除は個別の明示承認が必要。秘密・PIIをGitやログに残さない。
- 各段階でコマンドを実行し、成功/失敗を事実として報告。未実行は未検証と明記。ブラウザ確認・画面差分を含む。次フェーズを勝手に進めない。
- 正本と実装に矛盾があれば、決定ログに案を記録し運営者の確認を待つ。仕様にない大規模な共通化・追加機能は作らない。
```

## 2. Phase 0 — 設計確定・リポジトリ準備

```text
Phase 0のみ実施してください。まだアプリを全実装しないでください。
1. 正本4点・承認済みHTMLを確認し、ファイル索引とAGENTS.mdを作成。開発/編集/画像/インフラ/分析モードの変更範囲を明記。
2. README、docs/README、architecture、content-schema、compliance-and-seo、editorial-policy、advertising-policy、design-references、photo-guidelines、page-templates、advertising-design、product-vision、prompt-templates、runbook、decisionsを作成（正本への参照で重複回避）。
3. Astro/adapter/Node/Tailwind/Workersの現行互換性、ホスティング設定、CIとpreview、料金/上限、GitHubブランチ保護の利用可否を公式資料で確認。PagesとWorkersを混在させない。調査日とURL、選定バージョンを記録。
4. スキーマの必須/任意/公開条件、年度、公開停止、広告時刻、画像権利、D1とGitの参照整合、URL、GA4イベント、デザインコンポーネントを仕様表に具体化。
5. 実装順、P0/P1/P2、テスト計画、公開と復旧の責務、必要な人間の設定一覧を提示。未決のドメイン/ID/資格情報はplaceholderとして管理。
完了：正本との矛盾・未決項目一覧、決定ログ、フェーズ計画、レビュー可能なdocs/AGENTS.md。運営者の承認後のみ次へ。
```

### AGENTS.mdに含める権限ルール

| モード | 書込可能な範囲 | 禁止 |
|---|---|---|
| 編集 | 指定の`src/content/`のみ（権利承認除く） | コード・スキーマ・CI変更、直接main |
| 画像 | 指定のローカル素材処理、承認されたR2/metadata操作 | 未許諾公開、勝手な権利承認/削除 |
| 開発 | 指定ソース・テスト・実装docs | 本番資源の無断変更 |
| インフラ | 指定設定・workflow | 無断deploy/資源作成削除/権限拡大 |
| 分析 | 読取・レポート | データ改変・PII転送 |

ルールファイルは安全境界ではない。実際のトークン、branch権限、環境承認、読み書き権限で制御。Antigravity固有のルール設定からAGENTS.mdを参照する（自動認識は前提としない）。

## 3. Phase 1-A — 最小サイトとCI/CD

```text
Phase 1-A：開発基盤のみ。
- Astro・TypeScript strict・Tailwind・MDX・Sitemap・Cloudflare adapterを初期化。wrangler、sharp、tsx、astro check、Playwright等を必要範囲で追加。バージョン/Node/lockfile固定。
- Workers Static Assetsの公式構成（Pages設定なし）。最小の静的トップと動的テストルートをlocal/previewで動かす。実動確認した出力先/entrypoint/bindingを記録。
- GitHub private repo前提、.env.example、.gitignore、secretの取扱い、preview/prod分離、GitHub Actions CI/deploy/scheduled-rebuild/check-linksの骨格。外部設定は人間承認後。
- mainへのPRレビューとrequired status check、同じ品質ゲートを本番デプロイ・手動・定時にも適用。ブランチ保護の利用不可時は代替の環境承認/単一デプロイ経路を提案。
- 非公開preview（Cloudflare Access等で実際に制限、noindexも）、previewは本番UGC/書込権限/GA4を使わない。
- npm ci、npm run check、npm run build、local Workers preview、最小ブラウザテストを実行。
完了：最小サイトをlocalと許可済みpreviewで確認。未設定の外部資源、設定手順、テストログ、ロールバック手順を報告。本番公開しない。
```

### CI/CD要件

`package.json`に少なくとも `validate:content`, `check`, `test:unit`, `test:e2e`, `build`, `check:links`, `upload:media`, `import:reviews`, `export:public-reviews`（担当フェーズで追加）。`build`単独で本番公開経路に使う場合にも必須検証を通すか、`release`等に集約し迂回不可にする。CIはPR/push、deployはmain・承認手動・定時から同じコミットを対象に共通workflowを呼び出す。日次UTC `5 15 * * *`、週次 `0 0 * * 1`。GitHub Actionsの遅延を前提に、広告・権利の期限保証とは分離。Actionのバージョン/権限を明示、CIのfork/PRに秘密を渡さない、prod tokenは環境限定。失敗通知、concurrency制御、成果物コミットSHA、公開URLへのsmoke test。

## 4. Phase 1-B — コンテンツ・権利・データ基盤

```text
Phase 1-B：MASTER §7〜9のデータ契約を実装。
- Content Collections（MDX/YAML/JSON）とZod、安定ID、参照解決、年度別versions/variants、編集編成、キャンペーン/掲載枠分離。
- validate-content.ts：公開条件、型、ID/slug/年度重複、source/verified、PR/スポンサー/キャンペーン、全参照、許諾scope・期限・承認、公開用出力からdraft/fixture/秘密を排除。MDX AST等で本文と許可コンポーネントを検証。生img/raw HTML/任意JSXで回避させない。
- upload-r2.ts：原本をprivate、許諾確認後のみ公開派生へ。sharpで向き補正/EXIF等除去/レスポンシブWebP、権利メタデータ登録。承認は自動付与しない。dry-run/差分/同一キー上書き制御。期限付き素材は配信ゲートで期限と拒否状態を判定。撤回時のキャッシュ/派生物処理。
- D1 migrations（reviews/surveys/delivery_blocks）、local fixture、CSV import/export（匿名化済み承認データのみ公開スナップショット）、同意・撤回・参照整合性、prepared statements。投稿APIの書込はPhase 2まで無効。
- date.ts（JST表示/UTC比較）、media.ts、content.ts、d1.ts、初期check-links.ts。日時注入で境界テスト。
- fixture：架空2ブランド、3モデル（2027/2028、仕様差あり、variant差/未公表あり）、3イベント（未来/開催中/終了）、通常/PR記事各1、広告期間内/外、画像権利承認/未許諾/期限/撤回。fixtureは公開コレクションから分離。
- CIとunit testsに接続。PRスポンサー欠落、scope不正、存在しないID、MDX不正参照、重複年、draft漏れを意図的に失敗させる。既公開期限切れは安全な代替と独立した公開停止を確認。
完了：検証エラーの再現ログ、正しいfixtureでcheck/test/build成功、D1 migration/local取込・権利配信ゲートのテスト成功、schema docs更新。本番R2/D1は未承認なら操作しない。
```

### 画像CLIの契約

入力：ローカルパス、asset ID、source type、alt、権利証憑参照、scope、期限、保護者同意確認、focal point。初期はpending。`--dry-run`をデフォルトまたは必須事前実行、`--publish`は人間承認・必要メタデータ・scopeを確認。publicへの直接未承認アップロード禁止。外部画像DLは許諾を意味しない。URL生成は共通resolver。実際に使用するコマンド/引数をREADMEに記載し、動作確認する。

## 5. Phase 1-C — デザインシステム・主要テンプレート

```text
Phase 1-C：DESIGN_SYSTEMを忠実に実装。docs/references/randoseru_design_preview.htmlを参照し、Aの配色とrand.ロゴを維持。
- tokens.css/global.css/typography.css、Tailwind連携、Header/Footer/Nav、Photo、Button/Badge/PRBadge、4種記事カード、商品カード・インラインItemCard、Brand/Event/Reviewカード、CTA、目次、関連記事。
- Base/Article/Feature/Sponsored/Product Layout。FeatureHero、FeatureIndex、ChapterHeading、FullBleedPhoto、PhotoCollage、InterviewQuote、ProfileCard、FeatureCTA等。テーマは列挙型。
- トップの編成YAMLを実装。大型特集→検索→新着は固定の基本構造。SP390px/PC1440px基準、PCレスポンシブ＋記事中央、上部ヘッダーのみ。タイトル/ロゴ/色/余白のCSS値を照合。
- 非公開デザインシステムpreviewでトークン、カード、エラー/empty/focus等、主要5画面（トップ・通常・特集・タイアップ・商品一覧）を確認。
- アクセシビリティ：44px操作、キーボード、Esc、フォーカス、コントラスト、alt、reduced motion、320px幅・文字拡大。画像幅/高さ・srcset・LCP画像優先。
完了：390/1440pxの主要画面スクリーンショット、承認HTMLとの差分説明、Playwrightの複数幅確認、運営者のデザイン承認。実画像の最終確認は許諾素材が揃ってから。未検証の実機を検証済みとしない。
```

## 6. Phase 1-D — メディア機能

```text
Phase 1-D：MASTERのP0 URLと主要回遊を実装。
- feature/guide/news、brand、item、color、event、year/2028、search、voice（公開データあり時）の一覧・詳細。空カテゴリ/未公開/fixtureをindexに出さない。
- 既定年度はsite.yaml。商品恒久URL、年度と色の切替、価格/重量/素材/写真/販売状況が同じ年度。記事内ItemCardの年度指定。
- JSON検索インデックス、色/価格/重量/ブランド/素材/タイプ、件数、条件解除、0件、URL保持。公開データのみ。展示会の未来/開催中/終了/中止判定、時刻不明は未公表。主要内容は静的HTML。
- 関連記事/商品/イベント、ブランドから商品・口コミへ、公式/カタログ/予約導線。権利/広告/公開状態を共通関数で判定。
- canonical、OGP、サイトマップ、パンくず、著者/出典、robots、404/301、適切な構造化データ、noindex検索/preview。FAQ量産しない。
完了：全P0ルートのE2E、リンク・年度/色/価格絞り込み、0件、広告で通常順位が変わらないこと、日付境界、公開/非公開、SEO HTMLを検証。
```

## 7. Phase 1-E — 広告・計測・媒体資料

```text
Phase 1-E：収益化準備のみ。実案件や実績を捏造しない。
- campaigns/ad_placementsを分離、top_primary/article_mid/article_end/event_featuredを実装。PR NEWS/BRAND STORY/PRODUCT FEATURE共通テンプレート、一覧にもPR、rel=sponsored。別スポンサー枠をタイアップから除外。
- 必要箇所だけServer Islands/Workersを使用、start_at <= now < end_at、公開・承認・権利・緊急停止確認、時刻境界を超えないキャッシュ、空枠fallback、CLS対策。静的ページへの期限切れ広告焼き込み禁止。
- analytics.tsを型付きで実装、view_brand/item/event、select_item、filter_item、view_sponsored、view_ad（50%/1秒）、click_ad、click_outbound等の計測。重複防止、同意・PII・preview除外。クリックとCVを区別。
- advertising/about/editorial-policy/privacy/contactページ。広告主向けレポート項目・媒体資料のひな型（数値なし、仮価格は仮と明記）。
完了：広告の開始/終了/停止/期限切れ/なし/競合スポンサー、GA4イベントのブラウザテスト（本番送信は承認後）、媒体ページ、レイアウトシフトを確認。
```

## 8. Phase 1-F — 運用試験・公開判定

```text
Phase 1-F：本番公開前の受入検証。
- OPERATIONS_PLAYBOOKのテンプレートを用いて、実資料/許諾済み画像でブランド1件、年度付き商品、展示会、通常記事、PR fixture、トップ編成、価格更新、画像撤回を実際に試す。人間の承認を代行しない。
- プレビューで5主要画面、全P0ルート、320〜1920px、キーボード、メニュー/検索/年度/CTA、PR、掲載期限、権利、下書き、SEO、計測を確認。
- npm ci、validate:content、check、test:unit、build、test:e2e、check:links（外部一時障害の扱い記録）。公開成果物にfixture/個人情報/秘密/非公開画像がないか確認。
- Git/D1/R2バックアップ、公開停止/rollback/キャッシュパージ/復旧演習、定時ビルド通知、運用手順を検証。実測ラボ速度と未取得の実ユーザー指標を区別。
- 初期コンテンツ目標と実際の不足を整理。ドメイン、商標、フォント権利、プライバシー/広告表示、問い合わせ、GSC/GA4、本番設定を人間が確認。
完了：公開可否レポート（blocker/残課題/証跡/実行コマンド/画面/コミットSHA）、運営者の明示承認。承認後にのみ本番デプロイしsmoke test。失敗時は切戻し/緊急停止、報告。
```

## 9. 人間が行う初期環境設定（実際のCLI版に合わせ確認）

| 領域 | 作業 |
|---|---|
| ローカル | 対応Node/npm、Git、Antigravity、`npm ci`、`npx wrangler login` / `gh auth login` は人間が認証。AIへ無制限権限を与えない |
| GitHub | private repo、main保護/required checks（プラン確認）、Actions環境/Secrets、deploy承認、preview制限 |
| Cloudflare | Worker/Static Assets、D1、R2 private/public、preview用別資源、カスタムドメイン、最小権限API token、公開メディアのみ公開設定、WAF/必要時bot対策 |
| 計測 | GA4測定ID、同意・外部送信方針、Search Console所有権、サイトマップ、Looker Studio |
| 運営 | rand.商標・ドメイン確認、フォント権利、媒体資料、メーカー連絡、フォームと許諾、問い合わせ・撤回窓口 |

Cloudflare CLIは例（名称・環境・権限確認後のみ実行）：

```bash
npx wrangler d1 create rand-media-db
npx wrangler r2 bucket create rand-media-private
npx wrangler r2 bucket create rand-media-public
# bindingsとdatabase IDを公式構成に記載、migrationを先にlocalで確認
npx wrangler d1 migrations apply rand-media-db --local
# --remoteは明示承認後。previewとprodを取り違えない
```

Pagesプロジェクト・Pages Deploy Hookを作らない。WorkersのデプロイコマンドはPhase 1-Aで検証した`wrangler`/adapterの方式に従う。開発環境はlocal emulator、previewは別DB/bucket。`.env`/`.dev.vars`はGit除外、`.env.example`は名称のみ。APIキーをプロンプトに貼らない。

## 10. 受入テスト一覧（最低限）

| ID | テスト | 合格条件 |
|---|---|---|
| T01 | スキーマ・参照 | 正常fixture成功、重複/欠落/不正参照は失敗 |
| T02 | PR | sponsor欠落/誤IDは失敗、一覧/記事冒頭でPR表示 |
| T03 | 権利 | pending/expired/revoked/scope不一致/MDX生imgで新規公開不可 |
| T04 | 期限/撤回 | 境界で配信停止、直接URL/派生/OGPも対象、無関係更新は可能 |
| T05 | 年度 | 過年度仕様固定、現行年度指定、variant価格/重量/画像一致 |
| T06 | 展示会 | 未来/開催中/終了/中止/時刻不明を正しく表示、初回HTMLに情報 |
| T07 | 広告 | 開始直前/開始/終了直前/終了/停止、fallback/競合広告除外 |
| T08 | 検索 | 条件/URL/件数/0件/解除、公開データのみ、noindex |
| T09 | UI | SP390・PC1440、320〜1920幅、ロゴ/色/余白、キーボード操作 |
| T10 | SEO | canonical/OGP/構造化データ/サイトマップ/404/301 |
| T11 | GA4 | 視認/クリック/重複/PIIなし/preview除外、CV誤計上なし |
| T12 | 公開 | draft/fixture/秘密/個人情報が出ない、CI失敗時deploy不可 |
| T13 | 復旧 | 旧版切戻しでも権利/広告停止維持、復旧手順実行可能 |
| T14 | D1 | migration/取込/承認/撤回/不正入力・重複、公開は承認のみ |
| T15 | 実運営 | 1ブランド・記事・画像・価格・イベント・編成の更新を再現 |

報告フォーマット：フェーズ、コミット/変更ファイル、仕様との対応、実行したコマンド/終了コード、テスト結果・証跡、画面、未検証項目、費用/運用上の影響、次フェーズの前提。未実装・未検証を明示する。完成後も事業KPIの達成を保証しない。
