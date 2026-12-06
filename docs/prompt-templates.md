# AI 運用・開発プロンプト索引 (Prompt Templates)

正本参照: [OPERATIONS_PLAYBOOK.md](OPERATIONS_PLAYBOOK.md) §2, §4 / [BUILD_PROMPTS.md](BUILD_PROMPTS.md) §1〜8 / [AGENTS.md](../AGENTS.md)

本書は、正本に記載されたプロンプト本文を重複記載せず、**作業目的から適切なテンプレート・モード・変更範囲・必須検証コマンドを即座に引くための索引**です。実行時は必ず正本の共通指示と本文を参照してください。

---

## 1. 日常運用プロンプト索引（`OPERATIONS_PLAYBOOK.md` §4）

すべての実行時に [OPERATIONS_PLAYBOOK.md](OPERATIONS_PLAYBOOK.md) §2 の共通指示と [AGENTS.md](../AGENTS.md) のモード権限を適用する。

| ID | 業務内容 | 指定モード | 書込対象範囲 | 必須検証・出力 | 人間承認ゲート |
|---|---|---|---|---|---|
| **T01** | 新規ブランド＋商品一括登録 | 編集 | `src/content/brands/`, `items/` | `validate:content`, `check`, 不明項目一覧 | 事実・出典確認、`published` 承認 |
| **T02** | 展示会一括登録・更新 | 編集 | `src/content/events/` | `validate:content`, `check`, 重複/中止差分 | 日程・予約条件確認、`published` 承認 |
| **T03** | 記事・特集・タイアップ制作 | 編集 | `src/content/articles/` | `validate:content` (MDX AST含む), `check` | 取材事実・PR・権利確認、`published` 承認 |
| **T04** | 画像登録・権利管理 | 画像 | ローカル変換領域、`media_rights/`（初期`pending`） | `upload-r2.ts --dry-run`, `validate:content` | 写り込み目視・権利承認・`--publish` 承認 |
| **T05** | 年度切替・価格改定一括更新 | 編集 | `items/`, `editorial/site.yaml` | `validate:content`, `check`, `build`, `test:e2e` | `current_admission_year` 切替・過年度保全確認 |
| **T06** | 公開記事から SNS ドラフト作成 | 編集（送信なし） | ドラフト出力のみ（SNS送信禁止） | `scope=sns` 確認、PR時は `#PR` 確認 | 人間が確認して手動投稿 |
| **T07** | メーカー公式情報の差分調査 | 分析 | 読取専用（編集なし） | 変更候補表（旧/新/出典/確認日/確信度） | 採用可否を人間が判断し T01/T02/T05 へ |
| **T08** | 公開前レビュー | 分析 | 読取専用（承認・公開禁止） | 検証コマンド実行＋blocker/要修正/改善分類 | 人間が最終承認 |
| **T09** | トップページ編成 | 編集 | `src/content/editorial/homepage.yaml` 等 | `validate:content`, `check`, SP/PC preview | レイアウト・季節配色・広告確認 |
| **T10** | SEO・回遊改善分析 | 分析 | 読取専用 | 優先度付き改善案（薄い量産禁止） | 編集施策の採否判断 |
| **T11** | 広告案件登録・終了処理 | 編集（広告管理） | `campaigns/`, `ad_placements/` | `validate:content`, preview 期間境界確認 | 契約照合・公開/停止承認 |
| **T12** | 口コミ・アンケート承認と匿名化 | UGC管理 | 非公開領域（Git外）、承認後 D1 | 同意/PII確認、dry-run、匿名化検証 | 人間が承認し D1 取込・公開許可 |
| **T13** | 月次運営・広告レポート | 分析 | 読取専用（他社情報・PII除外） | 指標定義・欠測明記・次月3施策 | 広告主提出前の人間確認 |
| **T14** | 画像許諾期限・撤回監査 | 分析 | 読取専用（自動延長・削除禁止） | 30日/7日前・期限切れ・参照先一覧 | 更新依頼・代替・停止の人間判断 |

---

## 2. 開発フェーズプロンプト索引（`BUILD_PROMPTS.md` §1〜8）

| フェーズ | 主モード | 正本参照節 | 完了ゲート |
|---|---|---|---|
| **Phase 0** | 開発・設計 | `BUILD_PROMPTS.md` §2 | 正本矛盾・決定ログ・仕様表・`AGENTS.md` の人間承認 |
| **Phase 1-A** | 開発・インフラ | `BUILD_PROMPTS.md` §3 | 最小サイト local / 非公開 preview 実動・CI骨格・人間承認 |
| **Phase 1-B** | 開発 | `BUILD_PROMPTS.md` §4 | 異常系意図的失敗ログ・正常 fixture 合格・D1/権利ゲート試験・人間承認 |
| **Phase 1-C** | 開発 | `BUILD_PROMPTS.md` §5 | 390/1440px 5画面スクリーンショット・承認HTML照合・デザイン承認 |
| **Phase 1-D** | 開発 | `BUILD_PROMPTS.md` §6 | 全 P0 URL・検索・年度・展示会・SEO の E2E 合格・人間承認 |
| **Phase 1-E** | 開発 | `BUILD_PROMPTS.md` §7 | 広告境界/停止/競合除外・GA4計測・媒体/運営ページ検証・人間承認 |
| **Phase 1-F** | 開発・運用試験 | `BUILD_PROMPTS.md` §8 | T01〜T15 全受入・復旧演習・公開可否レポート → **人間明示承認後に本番公開** |
