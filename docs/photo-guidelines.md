# 写真・アセット・画像権利運用ガイドライン (Photo Guidelines)

正本参照: [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) §5 / [MASTER_SPEC.md](MASTER_SPEC.md) §7, §9 / [BUILD_PROMPTS.md](BUILD_PROMPTS.md) §4

---

## 1. アスペクト比・推奨解像度・トリミング基準

| 用途 | 比率 | 推奨元サイズ | 表示方式・編集ルール |
|---|---|---|---|
| トップ大型特集 | `4:5` | 1600×2000 | `object-fit: cover` + `focal_point: {x, y}`。子どもの顔・ランドセルが不自然に切れないか目視確認 |
| 通常記事カード | `4:3` | 1200×900 | `cover` + `focal_point`。記事代表画像は可能な限り幅 1200px 以上 |
| スナップ | `3:4` | 1200×1600 | `cover` + `focal_point` |
| 商品カード / 商品ギャラリー | `1:1` | 1200×1200 | **`object-fit: contain`** + 商品背景 `#F2F2EF`。メーカー提供写真は原則トリミング・色改変禁止 |
| 記事本文横写真 | `4:3` / `16:9` | 1600×1200 / 1600×900 | 撮影構図を尊重 |
| OGP | `1.91:1` 相当 | 1200×630 | 権利・期限管理の対象（撤回時は OGP も即時停止・パージ） |
| Instagram / Stories | `4:5` / `9:16` | 1080×1350 / 1080×1920 | `allowed_scope` に `sns` が必須 |

- **撮影・表現方針**: 商品写真（ニュートラル背景・色再現重視）と編集写真（自然光・適度な露出・生活感許容・文字入れ最小）を明確に分ける。実物の色や形を変える加工・AI 生成画像の混同を禁止。

---

## 2. R2 バケット分離と配信モード

| R2 バケット / 経路 | 格納対象 | 配信可否・条件 |
|---|---|---|
| **`MEDIA_PRIVATE`**（非公開・公開URLなし） | 原本画像、未許諾素材、審査中素材、期限付き・撤回想定素材の派生画像 | 直接公開禁止。期限付き/撤回想定素材のみ専用 Worker ゲート（`/media/[asset_id]/[variant]`）経由で条件判定後に配信（**fail closed**） |
| **`MEDIA_PUBLIC`**（公開カスタムドメイン） | 人間承認済み（`approved`）かつ `allowed_scope` に `web` を含み、実質無期限で公開可能な通常素材の派生画像のみ | 未承認・期限付き・撤回リスクの高い UGC は置かない |

- **配信ゲートのキャッシュ制御**: 期限付き・撤回想定画像は期限を超えるキャッシュを許可せず、厳密な撤回が必要な素材は `Cache-Control: no-store` または短 TTL＋撤回時パージとする。サムネ・OGP・画像変換キャッシュもすべて同一の権利判定対象とする。

---

## 3. 画像変換・フロントエンド配信仕様 (`upload-r2.ts` / `Photo.astro`)

- **変換処理（`sharp`）**:
  - 向き補正（EXIF orientation 適用）および **EXIF / GPS / 撮影端末情報等の完全除去**。
  - レスポンシブ幅派生: `320 / 480 / 768 / 1200 / 1600px`（**原画像の幅を超える拡大生成は行わない**）。
  - 出力形式: **WebP 中心**（AVIF は効果・互換性を検証後）。
- **画像 CLI 契約（Phase 1-B 実装）**:
  - 入力: ローカルパス、`asset_id`、`source_type`、`alt`、`rights_holder_ref`、`consent_evidence_ref`、`allowed_scope`、開始/終了日時、保護者同意確認、`focal_point`。
  - 初期ステータスは必ず `permission_status: pending`。`--dry-run` を事前実行し、人間承認・メタデータ・scope を満たした場合のみ `--publish` を許可。外部URLのダウンロードは許諾を意味しない。
- **`Photo` コンポーネント必須要件**:
  - 全画像は `assetId` を通じて `Photo`（または共通画像コンポーネント）で描画し、URL 生成を `src/lib/media.ts` に一元化する。
  - `srcset` / `sizes`、`width` / `height` / `aspect-ratio` を必須出力。LCP 対象は `priority`（`loading="eager"` + `fetchpriority="high"`）、下部画像は `loading="lazy"`。
  - 未許諾・期限切れ・撤回時は代替表示（`fallback`）または非表示とし、生 URL や破損画像を露出させない。

---

## 4. 子ども写真・権利確認・撤回対応

1. **公開前目視チェック**: 子どもの写真（UGC・スナップ・取材）は、保護者同意確認（`guardian_consent_confirmed: true`）に加え、**名札・校章・学校名・自宅外観・表札・標識・生活圏情報**が写り込んでいないか人間が目視確認する（EXIF削除だけでは不十分）。
2. **証憑管理**: 許諾書・同意メール等の証憑原本は Git 外の非公開領域で保管し、`media_rights` には不透明参照 ID（`consent_evidence_ref`）のみ記録する。
3. **期限監視・撤回**: 期限 30日前 / 7日前通知と月次監査（`OPERATIONS_PLAYBOOK.md` T14）を運用する。撤回依頼時は [runbook.md](runbook.md) に従い、配信拒否 → 派生・キャッシュ削除/パージ → 記事差し替え/非公開 → 外部 SNS 削除依頼を実施する。
