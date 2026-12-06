# デザインリファレンス・承認済みプロトタイプ照合ガイド (Design References)

正本参照: [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) §1〜3, §10 / [references/randoseru_design_preview.html](references/randoseru_design_preview.html)

---

## 1. 承認済みデザインコンセプト

**EDITORIAL POP — 大人も子どもも楽しめるラン活マガジン。**

- **主参考**: HugMug（スマホ版の誌面リズム、写真の大小、色面、欧文見出し、章構成、スナップ、編集型タイアップの構造を抽象化）。
- **補助参考**: 美的.com（商品データベースと記事の連携・検索・読者企画の構造）。
- **禁止事項**: 参考媒体のロゴ・独自グラフィック・写真・画面・CSS を無断複製しない。参考サイト側のリニューアルに合わせて自動追従しない。

---

## 2. 承認済みプロトタイプから厳守すべき不変要素

同梱の [references/randoseru_design_preview.html](references/randoseru_design_preview.html)（配色 **A: Editorial Pop** 選択時）を視覚的基準とし、以下を絶対維持する。

| 要素 | 承認済みプロトタイプの規定 | 実装時の注意 |
|---|---|---|
| **ロゴ表記・字組** | `rand.`（小文字＋ピリオド）、`font: 800 30px/1 Archivo, Arial, sans-serif; letter-spacing: -.06em`、色 `#252521` | 新規シンボル追加・別フォント変更を禁止。SVG 化する場合も同一字形・字間・`aria-label="rand. トップページ"` を保持。実フォントロード時の字幅変化を検証 |
| **配色 A（Editorial Pop）** | Paper `#FFFFFF`、Cream `#FAF8F3`、Ink `#252521`、Secondary `#66645F`、Border `#DEDAD2`、Product `#F2F2EF`、Butter Yellow `#F5DA79`、Dusty Pink `#EAB7C6`、Soft Green `#DDE7D3`、Mist Blue `#B9CDE7`、Lavender `#D8CCE9`、Sand `#E9DCC7` | `tokens.css` を唯一の正本とし、Tailwind v4 `@theme` から参照（二重定義禁止）。季節配色変更はトップ・特集のみ、ロゴ・本文・ナビは固定 |
| **SP ヘッダー・ナビ** | 高さ 60px（検索左・中央 `rand.` ロゴ・メニュー右）、44px 横スクロールナビ（特集／ランドセル／ブランド／展示会／口コミ）、TOPICS 帯。**下部固定ナビなし** | 44×44px タップ領域厳守。ヘッダーは上スクロール再表示等とし、常時巨大固定を避ける |
| **トップ順序** | 大型特集（4:5表紙＋バターイエロー色面）→ `FIND YOUR BAG.` → `NEW.`（2列）→ 広告/自社企画 → 各種企画セクション | 構成変更は `editorial/homepage.yaml` で行う（ソース直書き禁止） |
| **PC 拡張方針** | レスポンシブ 12列グリッド（最大幅 1200px）、記事本文は中央配置（最大幅 720px） | SP版の単なる引き伸ばし・固定幅レイアウトを禁止 |
| **角丸・罫線・影** | 写真 `0px`、ボタン `2px`、小要素 `2〜4px`、1px 罫線／H2上強調 `2px`、**ドロップシャドウ原則なし** | — |

---

## 3. 正本（`DESIGN_SYSTEM.md`）とプロトタイプ HTML の差分管理

プロトタイプはレイアウト・配色合意用の見本であり、矛盾時は `DESIGN_SYSTEM.md` を優先する（詳細・承認状態: [decisions.md](decisions.md) ADR-005）。

| 箇所 | プロトタイプ HTML | 正本 `DESIGN_SYSTEM.md` | 実装方針 |
|---|---|---|---|
| `top_primary` 広告枠 | `16:9` (`.photo.wide`) | `300×250` または `native`（§8） | 正本優先（固定高さ＋fallback） |
| `FIND YOUR BAG.` | 4タイル（カラー/価格/ブランド/展示会） | 左記4項目＋**重量へのアクセス**（§7.1） | 4列の視覚バランスを保ちつつ重量・詳細絞り込み導線を併設（Phase 1-C確認） |
| トップ下部セクション | `EDITOR'S PICK.` / `BRAND.` / `VOICE.` / `FOLLOW US.` 省略 | 全セクション順を定義（§7.1） | 正本順で編成可能にし、実データ未充足セクションは非表示または自社案内 |
| フッターロゴ字間 | `letter-spacing` 未指定（`26px`） | `26px` 相当・プロトタイプ字組保持（§2） | Phase 1-C プレビューで `-.06em` vs `0` を比較し人間確認 |
| フォント読み込み | 端末ローカル fallback（外部通信なし） | `Archivo` + `Noto Sans JP`（SIL OFL 1.1） | サブセット woff2 セルフホスト等を Phase 1-C で CLS 実測確認 |

---

## 4. デザイン検収プロセス（Phase 1-C / 1-F）

1. 非公開プレビュー `/_preview/design-system/`（本番除外＋Cloudflare Access）にトークン・全UI状態・全カード・主要5画面を並べて確認する。
2. Playwright で `320 / 375 / 390 / 430 / 768 / 1024 / 1440 / 1920px` の幅を確認し、`390px` 基準の5画面（トップ・通常記事・特集・タイアップ・商品一覧）を承認済み HTML と目視照合する。
3. 最終的な写真トーン・トリミング検収は、実許諾済み素材が揃った段階（Phase 1-F）で人間が実施する。
