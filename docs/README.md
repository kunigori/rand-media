# docs/ インデックス

本ディレクトリは、ランドセル専門WEBメディア「rand.」の承認済み正本と、実装・運用のための補足仕様書を管理します。

---

## 1. ドキュメントの優先順位と原則

1. **承認済み正本（4点）**が最上位の仕様です。補足ドキュメントは正本を具体化・索引化するためのものであり、正本の本文を丸ごと複製しません。
2. 正本間または正本と技術仕様に矛盾が見つかった場合、勝手に書き換えず [decisions.md](decisions.md) に差分・影響・提案を記録し、運営者の承認を得ます。
3. **ファイル名衝突回避**: `MASTER_SPEC.md` §6 に記載された小文字の `docs/operations-playbook.md` は、macOS（大文字小文字を区別しない APFS）環境で正本 [OPERATIONS_PLAYBOOK.md](OPERATIONS_PLAYBOOK.md) を上書きする危険があるため**作成しません**。日常運営手順は直接 [OPERATIONS_PLAYBOOK.md](OPERATIONS_PLAYBOOK.md) を参照してください（詳細: [decisions.md](decisions.md) ADR-006）。

---

## 2. 承認済み正本・デザイン基準

| ファイル | 種別 | 内容 |
|---|---|---|
| [MASTER_SPEC.md](MASTER_SPEC.md) | 正本（最上位） | 事業方針、収益/KPI、P0/P1/P2、URL設計、技術構成、データ契約、D1/UGC、権利・CI・広告期限、SEO/分析 |
| [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | 正本（デザイン） | Editorial Pop世界観、ロゴ・タイポグラフィ、トークン、レイアウト、写真設計、UIコンポーネント、ページテンプレート、広告枠、アクセシビリティ |
| [BUILD_PROMPTS.md](BUILD_PROMPTS.md) | 正本（開発） | 共通指示、Phase 0〜1-F 開発指示、エージェント権限ルール、CI/CD要件、人間設定項目、受入テスト一覧（T01〜T15） |
| [OPERATIONS_PLAYBOOK.md](OPERATIONS_PLAYBOOK.md) | 正本（運営） | 1人＋AI運営原則、共通AI指示、編集基準、運用プロンプト集（T01〜T14）、営業/SNS/読者施策、定期運用、障害/停止/復旧手順 |
| [references/randoseru_design_preview.html](references/randoseru_design_preview.html) | 承認済みプロトタイプ | SP 390px 基準の視覚・ロゴ字組・配色A（Editorial Pop）・5画面プロトタイプ |

---

## 3. 実装・運用向け補足ドキュメント一覧

| ファイル | 主な参照正本 | 記載内容 |
|---|---|---|
| [product-vision.md](product-vision.md) | `MASTER_SPEC` §1〜3 | 事業目的、コンテンツ7本柱、P0/P1/P2 スコープ詳細、初年度ロードマップとKPI仮説 |
| [architecture.md](architecture.md) | `MASTER_SPEC` §5〜6, §11 / `BUILD_PROMPTS` §3, §9 | 2026-12-06公式互換性検証結果（Astro 7 / Cloudflare Workers / Tailwind v4 / Node / GitHub保護）、静的・動的責務分離、CI/CD、料金/上限、プレースホルダ一覧 |
| [content-schema.md](content-schema.md) | `MASTER_SPEC` §4, §7〜9 | 全8コレクション＋D1 3テーブルの必須/任意/公開条件表、年度・variant継承、イベント/広告時刻境界、画像権利、D1-Git整合、URL表、MDX許可コンポーネント |
| [compliance-and-seo.md](compliance-and-seo.md) | `MASTER_SPEC` §9〜11 / `DESIGN_SYSTEM` §9 | SEO/構造化データ/canonical/サイトマップ、GA4イベント仕様表、景品表示法・個人情報・外部送信・商標/フォントライセンス確認事項、CWV/WCAG 2.2 AA |
| [editorial-policy.md](editorial-policy.md) | `MASTER_SPEC` §1, §7 / `OPERATIONS_PLAYBOOK` §3 | 編集方針、一次情報・出典・確認日ルール、AI活用と人間責任の境界、口コミ/調査/アワード独立性、子ども保護、訂正ポリシー |
| [advertising-policy.md](advertising-policy.md) | `MASTER_SPEC` §2, §9 / `OPERATIONS_PLAYBOOK` §3, §5 | 純広告・ネイティブ広告方針、編集と広告の分離、PR表記・`rel="sponsored"`、掲載期間・終了時扱い、計測・レポート原則 |
| [design-references.md](design-references.md) | `DESIGN_SYSTEM` §1〜3, §10 / 承認済みHTML | 承認済みプロトタイプとの照合ポイント、維持すべき視覚要件、正本との差分、参考媒体の抽象化ルール |
| [photo-guidelines.md](photo-guidelines.md) | `DESIGN_SYSTEM` §5 / `MASTER_SPEC` §9 | 写真比率・解像度・トリミング方針、商品/編集写真の分離、R2 private/public と配信ゲート、変換仕様、権利・写り込み確認 |
| [page-templates.md](page-templates.md) | `DESIGN_SYSTEM` §4, §6〜7 / `MASTER_SPEC` §4 | P0 URLと5レイアウト対応、共通UI・デザインコンポーネント仕様表、UI状態定義、トップ編成YAML仕様 |
| [advertising-design.md](advertising-design.md) | `DESIGN_SYSTEM` §7.4, §8 / `MASTER_SPEC` §9 | P0広告4枠＋将来枠のレイアウト契約、固定寸法・fallback・CLS防止、タイアップ3種のUI構成 |
| [prompt-templates.md](prompt-templates.md) | `OPERATIONS_PLAYBOOK` §2, §4 / `BUILD_PROMPTS` | 運用プロンプト（T01〜T14）および開発プロンプトの索引、モード別権限・検証コマンド対応表 |
| [runbook.md](runbook.md) | `OPERATIONS_PLAYBOOK` §7〜8 / `BUILD_PROMPTS` §9〜10 | テスト計画（T01〜T15）、公開・障害・緊急停止・撤回・復旧の責務分担と手順骨格、人間が行う初期環境設定一覧 |
| [release-readiness-phase-1f.md](release-readiness-phase-1f.md) | `BUILD_PROMPTS` §8, §10 / `OPERATIONS_PLAYBOOK` | Phase 1-F 公開可否判定レポート（T01〜T15 証跡・ラボ計測値・コンテンツ不足棚卸し・本番公開前ブロッカー一覧） |
| [decisions.md](decisions.md) | 全正本 | 決定ログ（ADR）、正本間・プロトタイプ間の差分/矛盾、未確定項目と承認待ち事項一覧 |
