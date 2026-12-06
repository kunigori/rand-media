# 広告レイアウト・タイアップデザイン仕様 (Advertising Design)

正本参照: [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) §7.4, §8 / [MASTER_SPEC.md](MASTER_SPEC.md) §9 / [advertising-policy.md](advertising-policy.md)

---

## 1. 広告枠一覧とレイアウト仕様

初期（P0）では **4枠のみ** 実装する。全画面・ポップアップ・下部追従・自動再生動画・ファーストビュー占有バナーは採用しない。

| Slot ID | 配置位置 | 形式・寸法 | 優先度 | 非掲載時（未契約・期間外・停止）の挙動 |
|---|---|---|---|---|
| **`top_primary`** | トップ `NEW.` セクション直後 | `300×250` バナー または `native`（4:3 / 16:9） | **P0** | 固定高さを維持し、自社企画（特集・図鑑・ラン活ガイド等）へ fallback 置換 |
| **`article_mid`** | 通常記事中盤・章間（長文記事のみ） | `300×250` | **P0** | 短記事には配置しない。未契約・停止時は自社関連ガイド/図鑑バナーまたは初回HTML確定で非表示（CLS 0） |
| **`article_end`** | 通常記事末尾・関連記事直前 | `native`（4:3 / 16:9 カード） | **P0** | 固定高さの自社企画カード（おすすめ特集・図鑑案内）へ fallback |
| **`event_featured`** | 展示会一覧の上部 PR 枠 | PR イベントカード | **P0** | 未契約時は枠を省略（通常一覧の件数・並び順に影響させない）または自社展示会ガイドへ置換 |
| `top_secondary` | トップ中段 | 16:9 / native | 将来 (P1+) | — |
| `brand_featured` | ブランド一覧 | PR ブランドカード | 将来 (P1+) | — |
| `item_list_sponsored` | 商品一覧 | PR 商品カード | 将来 (P1+) | — |
| `desktop_sidebar` | PC 補助カラム | `300×250` | 将来 (P1+) | — |

---

## 2. CLS 防止・境界デザイン・配信ルール

1. **固定寸法の予約**: `AdSlot` コンポーネント（Server Island `server:defer`）は `slot="fallback"` と配信後コンテンツの最小高さ（例: `300×250` 枠＋ラベル領域）を一致させ、読み込み前後のレイアウトシフト（CLS）を発生させない。
2. **本文との明確な分離**: 広告枠は上下の 1px 罫線（`--color-border`）・十分な余白（上下 24〜32px）・上部の「広告 / PR」「提供：ブランド名」ラベルで編集記事と視覚的に区別する。見出し直後や段落の途中を不自然に分断しない。
3. **競合排除**: `SponsoredLayout` 内の広告枠には `contextSponsorBrandId` を渡し、記事スポンサー以外の広告枠を一切描画しない。
4. **計測属性**: 視認計測（`view_ad`: IntersectionObserver 50% 以上・連続 1 秒）とクリック計測（`click_ad`）に必要な非 PII の ID（`data-campaign-id`, `data-placement-id`, `data-slot-name`, `data-sponsor-brand-id`）のみを付与する。

---

## 3. タイアップ記事テンプレート仕様（P0 3種）

すべて `SponsoredLayout.astro` と共通 MDX 部品で構築し、個別ページ専用のカスタム CSS 乱用を禁止する。

| テンプレート種別 | 用途 | 構成要素 |
|---|---|---|
| **`PR NEWS`** | 新作発表・新色・展示会告知の短尺記事 | 最上部 PR バッジ → リード・要点 → 固定年度 `ItemCard` / `EventCard` → 公式・予約 CTA（`rel="sponsored"`）→ クレジット |
| **`BRAND STORY`** | 工房・メーカー取材によるブランドストーリー特集 | 最上部 PR バッジ → 4:5 表紙（ブランド色面は契約許可範囲内のみ）→ 導入 → INDEX → 章見出し＋取材写真/引用 → 代表商品 `ItemCard`（年度固定）→ 一次/二次 CTA → クレジット |
| **`PRODUCT FEATURE`** | 機能・素材・背負い心地等の深掘り紹介 | 最上部 PR バッジ → 4:5 表紙 → 読者課題の導入 → 機能・仕様詳細（`ComparisonTable` / `PhotoCollage`）→ 実使用体験（※実実施時のみ）→ 固定年度 `ItemCard` → 一次/二次 CTA → クレジット |

> `SNAP TIE-UP` / `SPECIAL LP` は P1 以降の将来拡張対象とし、初期には作らない。
