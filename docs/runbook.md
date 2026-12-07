# テスト計画・初期環境設定・公開/復旧ランブック (Runbook)

正本参照: [OPERATIONS_PLAYBOOK.md](OPERATIONS_PLAYBOOK.md) §7〜8 / [BUILD_PROMPTS.md](BUILD_PROMPTS.md) §9〜10 / [MASTER_SPEC.md](MASTER_SPEC.md) §5, §8〜9

> **Phase 1-F 更新（2026-12-07）**: T01〜T15 の自動検証・実運用リハーサル（T15）・D1 `delivery_blocks` によるロールバック耐性復旧演習（T13）・公開安全性監査（`npm run audit:release`）を完了しました。公開可否判定と本番公開前の人間チェックリストは [release-readiness-phase-1f.md](release-readiness-phase-1f.md) を参照してください。

---

## 1. テスト計画・受入基準（T01〜T15）

各フェーズで検証スクリプトおよび自動テストを積み上げ、Phase 1-F で T01〜T15 を全件確認する。

| ID | テスト領域 | 合格条件（最低限） | 主な実装・検証フェーズ |
|---|---|---|---|
| **T01** | スキーマ・参照整合 | 正常 fixture 成功。ID/slug/年度重複・必須欠落・存在しないID参照は CI 失敗 | Phase 1-B (Unit/CLI) |
| **T02** | PR・タイアップ | `is_pr: true` でスポンサー欠落・誤IDは失敗。一覧・記事最上部で PR 表示、`rel="sponsored"` 付与 | Phase 1-B / 1-E |
| **T03** | 画像権利・MDX制御 | `pending`/`expired`/`revoked`/scope 不一致・MDX 生 `<img>`・任意外部URLで新規公開不可 | Phase 1-B (Unit/AST) |
| **T04** | 期限切れ・即時撤回 | 期限境界・撤回で配信停止（直接URL・派生・OGP含む）。既公開自然期限切れ時は代替表示し無関係な更新を阻害しない | Phase 1-B / 1-F |
| **T05** | 年度管理・Variant | 過年度仕様固定、現行年度指定、variant 固有の価格/重量/画像/未公表が一致。欠落年度の無断フォールバック禁止 | Phase 1-B / 1-D |
| **T06** | 展示会判定 | 未来（開催予定）/開催中/終了/中止/時刻不明（翌日0時JST境界）を正しく表示。初回静的HTMLに主要情報あり | Phase 1-B / 1-D |
| **T07** | 広告期間・競合制御 | 開始直前/開始/終了直前/終了/緊急停止の境界判定、固定高さ fallback、タイアップ内競合スポンサー除外 | Phase 1-E (Unit/E2E) |
| **T08** | 絞り込み検索 | 条件適用・URL保持・件数・0件案内・リセット動作。公開データのみインデックス化、`/search/` は `noindex, follow` | Phase 1-D (E2E) |
| **T09** | UI・アクセシビリティ | SP 390px / PC 1440px、320〜1920px 幅、承認済み `rand.` ロゴ/A配色/余白、44px操作、キーボード/Esc/コントラスト | Phase 1-C (Playwright) |
| **T10** | SEO・HTML | canonical / OGP / 適切な構造化データ / 公開対象のみサイトマップ / 404 / 301 リダイレクト | Phase 1-D (E2E) |
| **T11** | GA4 計測 | `view_ad`（50%/1秒）・`click_ad`・`click_outbound` 等の重複防止、PII非送信、preview 除外、CV誤計上なし | Phase 1-E (E2E) |
| **T12** | 公開安全性 | 公開成果物に `draft` / `fixture` / 秘密鍵 / PII が混入しない。CI 失敗時は本番デプロイ不可 | Phase 1-A / 1-B / 1-F |
| **T13** | 復旧・ロールバック | 旧版へ切り戻しても `delivery_blocks` による権利・広告停止が解除されない。復旧手順が実行可能 | Phase 1-F（演習） |
| **T14** | D1 / UGC | migration・CSV取込・承認・撤回・不正入力/重複防止。公開出力は承認・同意済み・匿名化データのみ | Phase 1-B (Unit/Local D1) |
| **T15** | 実運営リハーサル | `OPERATIONS_PLAYBOOK` 手順で実資料1ブランド・商品・展示会・記事・編成・価格更新・画像撤回を再現 | Phase 1-F（運用試験） |

---

## 2. 人間が行う初期環境設定一覧（Phase 1-A 確認・外部設定手順）

外部アカウント操作・課金・認証・本番リソース作成はすべて**人間が明示的に実施**する（AI へ無制限トークンを渡さない）。

| 領域 | 確認・設定項目 | プレースホルダ / 状態 |
|---|---|---|
| **ローカル環境** | Node 24 LTS（確定）、ローカル Git 初期化済み（`user.email` をリモート push 前に設定すること）、`gh auth login`、`npx wrangler login` | Node `v24.7.0` / `npm ci` 確認済み。外部 CLI ログインは人間実施待ち |
| **GitHub（Free 継続）** | Private リポジトリ `kunigori/rand-media` 作成済み、`ENABLE_SCHEDULED_DEPLOY=false` / `CLOUDFLARE_ACCOUNT_ID` / `CLOUDFLARE_API_TOKEN_PREVIEW` / `PREVIEW_SITE_URL` 設定済み。残: 本番公開前の `CLOUDFLARE_API_TOKEN_PROD`, `PUBLIC_SITE_URL`, `PUBLIC_R2_BASE_URL`, `PUBLIC_GA4_MEASUREMENT_ID`（必要時 `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET`） | Preview 向けシークレット/変数設定完了。本番向けは Phase 1-F 承認時まで未設定で安全 |
| **Cloudflare** | Preview Worker (`rand-media-preview`) 配備済み・`Cloudflare Access` 認証保護確認済み（未認証時 `302` で Access ログインへ誘導、`preview_urls: false` で回避URL無効化）・**R2 有効化確認済み**。残: Phase 1-B で D1 / R2 (`private` / `public`) を preview / prod 分離作成 | Preview 疎通・Access保護・R2有効化完了。D1/R2リソース作成は Phase 1-B で実施 |
| **計測・SEO** | GA4 プロパティ・測定 ID（本番のみ）、Google Search Console 所有権確認・サイトマップ登録、同意・外部送信規律の方針決定 | `<PUBLIC_GA4_MEASUREMENT_ID>`（未設定） |
| **事業・法務・運営** | `rand.` 商標調査・ドメイン取得、フォントライセンス記録（OFL 1.1 確認済み）、運営者情報・問い合わせ/撤回窓口フォーム・口コミ外部フォーム準備、公式SNS開設、メーカー許諾取得 | `<PRODUCTION_DOMAIN>`, `<CONTACT_FORM_URL>`, `<REVIEW_FORM_URL>`（未設定） |

### 2.1 非公開 Preview 設定手順（人間実施）

1. Cloudflare Zero Trust > Access > Applications で `Self-hosted` アプリを作成し、preview 用ドメイン（例: `preview.<PRODUCTION_DOMAIN>` または `rand-media-preview.<account>.workers.dev`）を対象にする。
2. 許可ポリシーを運営者メールアドレス（One-Time PIN または IdP）のみに限定する（Free 50席上限を定期確認）。
3. GitHub Actions から smoke test を行う場合のみ Service Token（`CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET`）を発行し、Service Auth ポリシーを追加して GitHub Secrets へ登録する。
4. Preview Worker（`rand-media-preview`）には**本番 D1・本番 R2・本番 GA4 を絶対に紐づけない**。

### 2.2 Phase 1-A ロールバック手順（Workers Versions / Git コミット切戻し）

1. **即時切戻し（Workers 側）**: 人間承認のうえ `npx wrangler deployments list` で直前正常バージョンを確認し、`npx wrangler rollback`（または対象バージョン指定）で切り戻す。
2. **Git 側ロールバック**: 障害原因コミットを `git revert` する PR を作成し、`deploy.yml`（`workflow_dispatch` + `DEPLOY` 確認入力）から共通品質ゲート経由で再デプロイする。
3. **不変原則**: Phase 1-B 以降に導入される `D1.delivery_blocks` による権利撤回・広告停止状態は、コードロールバックを行っても解除されない構成を維持する。

---

## 3. 公開・停止・復旧の責務分担

| 役割 | 人間（運営者） | AI（Antigravity） |
|---|---|---|
| **通常公開** | 事実・権利・PR・デザイン確認、PR承認・マージ、本番デプロイ起動/承認、公開後確認 | ブランチ作成、データ/コード更新、自動検証・テスト・差分報告、PR/preview準備 |
| **緊急公開停止** | 停止判断・承認、D1 `delivery_blocks` 登録・R2削除/キャッシュパージの実行承認、対外連絡 | 影響範囲（参照記事・OGP・広告・SNS）の即時洗い出し、修正PR作成、検証 |
| **障害復旧・ロールバック** | 復旧方針・切戻し実行承認、本番 smoke test 最終確認 | ログ・原因SHA分析、停止状態が維持されるかの確認、再発防止策・記録作成 |

---

## 4. 障害・掲載停止・復旧手順（骨格）

> 以下の具体コマンド・対象 URL・連絡先は Phase 1-A〜1-F の実環境確定時に追記し、Phase 1-F で演習を完了させる。

### 4.1 広告期間誤り・緊急停止
1. 運営者が停止対象（`campaign_id` / `placement_id`）を特定し停止を承認。
2. D1 `delivery_blocks` へ対象 ID と `reason_code`（PIIなし）を登録（ロールバック耐性あり）。
3. 該当スロットの表示が fallback に切り替わったこと・キャッシュ残存がないことを確認。
4. Git 側の `campaigns` / `ad_placements` 設定修正 PR を作成し通常品質ゲート経由で反映。
5. 広告主への連絡・事象ログ記録（日時、対象ID、承認者、SHA、確認URL、結果）。

### 4.2 画像権利期限切れ・撤回
1. D1 `delivery_blocks` へ `asset_id` を登録し配信ゲートを即時遮断（fail closed）。
2. 人間承認のもと、`MEDIA_PUBLIC` 上の派生ファイル（サムネ・OGP含む）を削除し Cloudflare キャッシュをパージ。
3. 対象 `asset_id` の直接 URL・OGP・参照ページの非表示/代替表示を確認。
4. `media_rights` の `permission_status` を `revoked`（`revoked_at` 記録）に更新し、参照記事・カードを差し替えまたは非公開化。
5. 外部 SNS（Instagram / Threads 等）・広告出稿先にも削除依頼を実施（※外部キャッシュの完全消去は保証不可である旨を記録）。

### 4.3 口コミ撤回
1. D1 `reviews` の `approval_status` を `withdrawn`・`withdrawn_at` を記録。
2. 静的生成された公開ページ/スナップショットに含まれる場合は、`delivery_blocks` による一時停止または即時再ビルド＋キャッシュパージを実行。
3. 紐づく写真がある場合は 4.2 の画像撤回手順を並行実施。公開 URL 上から除去されたことを確認。

### 4.4 CI / 日次ビルド失敗
1. 通知アラートから対象コミット SHA と失敗ログを確認。
2. 原因を「データ不備」「権利期限」「コード/依存障害」「外部一時障害（403/429等）」に分類。
3. **検証スキップは厳禁**。不正データは修正 PR を作成して再実行。旧サイト掲載中の広告/権利停止は `delivery_blocks` と配信ゲート側で独立維持されることを確認。

### 4.5 誤情報・個人情報露出・秘密漏洩
1. 該当ページ/素材を即時停止（`delivery_blocks` / 非公開化）しキャッシュをパージ。
2. 影響範囲（公開HTML・R2・D1・Git 履歴・CIログ）を調査。
3. API トークン等の秘密情報が漏洩した場合は直ちにトークンを失効・ローテーション。
4. 必要な関係者連絡、訂正公表、再発防止策をログに記録。

### 4.6 本番障害・ロールバックおよびバックアップ復旧
1. 直近の正常コミット SHA と障害原因を特定。
2. **重要**: ロールバック／再デプロイ実行前に、D1 `delivery_blocks` の停止状態が維持されていることを確認（旧版に戻しても撤回済み素材・停止済み広告を再露出させない）。
3. 正常版へ切り戻し、公開 URL への smoke test（トップ・主要記事・商品・広告枠・配信ゲート）を実施。
4. **バックアップ方針**:
   - Git リモート＋定期エクスポート
   - D1 定期エクスポート（復元手順を preview/local 環境で演習。撤回済み UGC の再露出防止に注意）
   - R2 原本・権利証憑は別領域へ非公開バックアップ（アクセス制限・保持期限を管理）
5. すべての停止・復旧作業について、日時・対象ID・承認者・変更SHA・確認URL・結果・残課題を運用ログに記録する。
