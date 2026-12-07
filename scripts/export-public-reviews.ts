import fs from 'node:fs';
import path from 'node:path';
import {
  listApprovedPublicReviewsFromD1,
  type D1DatabaseLike,
  type PublicReviewDTO,
} from '../src/lib/d1';

export interface PublicReviewsSnapshot {
  generated_at: string;
  count: number;
  reviews: PublicReviewDTO[];
}

/**
 * Export anonymized, approved, consented, non-withdrawn, non-blocked reviews to a build-time snapshot.
 * Snapshot MUST be written to a Git-ignored path (e.g. .astro/generated/public-reviews.json).
 */
export async function exportPublicReviewsSnapshot(
  db: D1DatabaseLike,
  options: { outPath: string; now?: Date },
): Promise<PublicReviewsSnapshot> {
  const reviews = await listApprovedPublicReviewsFromD1(db, { limit: 200 });
  const snapshot: PublicReviewsSnapshot = {
    generated_at: (options.now ?? new Date()).toISOString(),
    count: reviews.length,
    reviews,
  };

  fs.mkdirSync(path.dirname(options.outPath), { recursive: true });
  fs.writeFileSync(options.outPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  return snapshot;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(
    '[export:public-reviews] 本スクリプトはビルド時/テスト時に D1 バインディング経由で .astro/generated/public-reviews.json（Git管理外）を生成します。ローカルDB単体検証は npm run test:unit を実行してください。',
  );
}
