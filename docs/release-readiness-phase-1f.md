# Phase 1-F 公開可否判定レポート (Release Readiness & Go/No-Go Report)

作成日: 2026-12-07 / 対象: `rand.` (`rand-media`) / 正本参照: [BUILD_PROMPTS.md](BUILD_PROMPTS.md) §8, §10 / [OPERATIONS_PLAYBOOK.md](OPERATIONS_PLAYBOOK.md) / [runbook.md](runbook.md)

---

## 1. 総合判定（Go / No-Go）

| 判定領域 | 判定 | 要約 |
|---|---|---|
| **技術・実装・セキュリティ・復旧基盤（Phase 1-A〜1-E）** | **READY（合格）** | T01〜T15 の自動検証・実運用リハーサル・ロールバック耐性復旧演習・本番ビルド安全性監査・35件の Playwright E2E が全件合格 |
| **本番公開（Production Go-Live）** | **HOLD（人間前提・実コンテンツ準備完了まで本番デプロイ保留）** | 承認済み仕様に従い、実コンテンツ（現在 0件）と人間側外部環境（独自ドメイン・商標・本番 D1/R2・GA4・Search Console・お問い合わせフォーム等）の確定・明示承認後にのみ本番公開を実行する |

> **注記**: 本レポートは技術品質・運用準備の検証結果を事実ベースで記録するものであり、公開後の事業 KPI（PV・CV・売上等）の達成を保証するものではありません。

---

## 2. 受入テスト一覧（T01〜T15）検証マトリクス

| ID | 領域 | 判定 | 主な自動検証・証跡 | 備考・人間確認残項目 |
|---|---|---|---|---|
| **T01** | スキーマ・参照整合 | **PASS** | `tests/unit/content-validation.test.ts` (9件) / `npm run validate:content` | 重複 ID/slug/年度・欠落・不正参照を拒否 |
| **T02** | PR・タイアップ | **PASS** | `tests/unit/content-validation.test.ts`, `tests/e2e/media-features.spec.ts` | スポンサー欠落拒否・ファーストビュー冒頭 PR・一覧 PR・`rel="sponsored"` 確認 |
| **T03** | 画像権利・MDX制御 | **PASS** | `tests/unit/media-rights.test.ts` (4件), `tests/unit/content-validation.test.ts` | `pending`/`expired`/`revoked`/scope 不一致・MDX 生 `<img>`・任意外部 URL を拒否 |
| **T04** | 期限切れ・即時撤回 | **PASS** | `tests/unit/media-rights.test.ts`, `tests/unit/ops-rehearsal-and-recovery.test.ts`, `src/pages/media/[assetId]/[variant].ts` | 期限境界・撤回・`delivery_blocks` で fail closed。実リモート R2 パージは本番 R2 作成後に人間確認 |
| **T05** | 年度管理・Variant | **PASS** | `tests/unit/item-version-and-ads.test.ts` (2件), `tests/e2e/media-features.spec.ts`, `tests/unit/ops-rehearsal-and-recovery.test.ts` | 恒久 URL + canonical 固定、過年度固定・variant 価格/重量/未公表切替・価格改定時の過年度保全を確認 |
| **T06** | 展示会判定 | **PASS** | `tests/unit/date.test.ts` (4件), `tests/e2e/media-features.spec.ts` | 開催予定/開催中/終了/中止/延期・時刻未公表（翌日0時 JST 境界）・初期静的 HTML・日付のみ Event JSON-LD を確認 |
| **T07** | 広告期間・競合制御 | **PASS** | `tests/unit/ads-and-analytics.test.ts` (8件), `tests/e2e/ads-analytics-pages.spec.ts` | 静的 HTML 非焼き込み、Server Island の開始前/開始/終了境界/停止/競合除外/空枠 fallback、境界未満 `s-maxage`、CLS ≤ 0.05 を確認 |
| **T08** | 絞り込み検索 | **PASS** | `tests/unit/search-and-seo.test.ts` (10件), `tests/e2e/media-features.spec.ts` | 公開データのみ `/search-index.json`、未公表 `null` 除外、URL 保持、件数、0件リセット、`/search/` の `noindex, follow` を確認 |
| **T09** | UI・アクセシビリティ | **PASS** | `tests/e2e/design-system.spec.ts`, `tests/e2e/media-features.spec.ts`, `tests/e2e/ads-analytics-pages.spec.ts` | 320〜1920px 8幅、SP 390 / PC 1440、承認済み `rand.` ロゴ・Editorial Pop 配色、44px タップ、下部固定ナビなし、キーボード/Esc 閉を確認（Phase 1-C 目視承認済み） |
| **T10** | SEO・HTML | **PASS** | `tests/unit/search-and-seo.test.ts`, `tests/e2e/media-features.spec.ts`, `npm run audit:release` | canonical・OGP・JSON-LD（捏造なし）・公開対象のみサイトマップ・404・301 `_redirects`・preview/search の noindex を確認 |
| **T11** | GA4 計測 | **PASS** | `tests/unit/ads-and-analytics.test.ts`, `tests/e2e/ads-analytics-pages.spec.ts` | `view_ad`（50%/1秒）・`click_ad`（視認前後差）・`view_item` 重複排除・`filter_item`（キー名のみ）・`click_outbound`（CV分離）・PII 遮断・preview 実送信 0件・`/privacy/` オプトアウト永続化を確認。本番 GA4 実受信は測定 ID 設定後に確認（未検証） |
| **T12** | 公開安全性 | **PASS** | `npm run verify:build`, `npm run audit:release`, `npm run check:links` | 本番ビルド成果物（33ファイル / HTML 16件 / 362.7 KB）に `_preview`・`fixture-*`・`draft`・秘密情報・PII が 0件、内部リンク切れ 0件を確認 |
| **T13** | 復旧・ロールバック | **PASS** | `tests/unit/ops-rehearsal-and-recovery.test.ts`（ローカル SQLite 演習） | 旧版マニフェストへ切り戻しても D1 `delivery_blocks` による広告・画像停止が維持され、DB バックアップ復元後も `withdrawn` 口コミが再露出しないことを演習確認。本番 Cloudflare リソース上の実復旧演習は作成後に実施（未検証） |
| **T14** | D1 / UGC | **PASS** | `tests/unit/d1-ugc.test.ts` (3件), `db/migrations/0001_init.sql` | migration・CSV 取込 dry-run・PII/重複拒否・承認＋同意＋非撤回フィルタの匿名化出力を確認。リモート D1 適用は未実施（未検証） |
| **T15** | 実運営リハーサル | **PASS** | `tests/unit/ops-rehearsal-and-recovery.test.ts`（分離環境演習） | `sharp` 画像変換（EXIF 除去・非拡大 WebP・初期 `pending`）→ 未承認公開拒否 → 承認後合格 → 2029 年度価格追加（2028 固定保全）→ 画像撤回停止の一連フローを検証。実メーカー資料の投入は人間承認の下で実施 |

---

## 3. ラボ計測値と実ユーザー指標（RUM）の区別

- **ローカル・ビルド実測（ラボ計測）**:
  - 本番静的ビルド総サイズ: **362.7 KB**（33ファイル・HTML 16件・セルフホスト `Archivo` フォント・Tailwind CSS・クライアント JS 含む）
  - ビルド時間: 約 **0.7秒**（Astro 7 + Vite）
  - Server Island 描画時のレイアウトシフト（Playwright `PerformanceObserver` ラボ計測）: **CLS ≤ 0.05**（目標 ≤ 0.1）
  - 320〜1920px 全幅で横はみ出し **0件**、コンソールエラー **0件**
- **実ユーザー指標（Core Web Vitals / CrUX 75パーセンタイル: LCP / INP / CLS）**:
  - **未取得**（本番公開・実トラフィック蓄積後に Search Console / GA4 にて実測）

---

## 4. 初期コンテンツ不足状況（公開前棚卸し）

| コンテンツ種別 | 初期目標目安 (`OPERATIONS_PLAYBOOK.md` §1) | 現在 (`src/content/`) | 差分・方針 |
|---|---:|---:|---|
| ブランド | 15ブランド | **0件** | 架空データで埋めず、一次資料・許諾確認済みの実データから順次登録 |
| 商品モデル | 50モデル | **0件** | 年度別 `versions[]`＋出典・人間確認日付きで登録 |
| 選び方ガイド | 10本 | **0件** | 実取材・一次確認に基づき制作 |
| 特集記事 | 5本 | **0件** | Editorial Pop 基準で制作 |
| 許諾済み体験談（口コミ） | 20件 | **0件** | 外部フォーム＋明示同意後に D1 取込・承認（0件時は正直な募集案内を表示） |
| 展示会情報 | 開催シーズン実データ | **0件** | 公式日程確定分のみ登録（未公表時刻は `null`） |

---

## 5. 本番公開前の人間確認・外部設定ブロッカー一覧

本番デプロイ（`deploy.yml` 手動実行）の前提として、以下を運営者様にて確認・実施する必要があります。

1. **事業・法務・権利**
   - `rand.` 商標調査（第41類・第35類等）および本番ドメイン取得
   - フォントライセンス確認記録（`Archivo` / `Noto Sans JP`: OFL 1.1 確認済み）
   - 特定商取引法・景品表示法（ステマ規制）・個人情報保護法・電気通信事業法（外部送信規律）に基づく `/about/` `/privacy/` `/advertising/` `/contact/` の最終文面確認
   - 問い合わせ・掲載撤回窓口および口コミ募集用の外部フォーム URL 確定と `/contact/` への反映
2. **Cloudflare 本番・Preview 資源の作成と紐付け（未作成）**
   - D1 データベース作成（preview / production 分離）と `0001_init.sql` 適用、`wrangler.jsonc` へ `database_id` 反映
   - R2 バケット作成（`MEDIA_PRIVATE` / `MEDIA_PUBLIC` の preview / production 分離）と公開ドメイン・キャッシュパージ設定
   - 本番 Workers カスタムドメイン接続および WAF / Bot 対策確認
3. **GitHub Secrets / Variables・計測・SEO**
   - 本番用 `CLOUDFLARE_API_TOKEN_PROD`, `PUBLIC_SITE_URL`, `PUBLIC_R2_BASE_URL`, `PUBLIC_GA4_MEASUREMENT_ID` の登録
   - GA4 プロパティ作成・本番送信確認、Google Search Console 所有権確認・`/sitemap-index.xml` 送信
   - 定時ビルド（`scheduled-rebuild.yml`）の `ENABLE_SCHEDULED_DEPLOY` 有効化判断（通知先確認）
4. **初期実コンテンツ投入と公開承認**
   - 最低限の公開対象コンテンツ（人間が事実・許諾・画面を確認し `verified_at` / `verified_by` / `published` を付与したもの）の登録
   - 非公開 preview での最終画面確認 → 運営者様による明示的な本番公開承認 → `deploy.yml`（`CONFIRM: DEPLOY`）実行 → 本番 smoke test
