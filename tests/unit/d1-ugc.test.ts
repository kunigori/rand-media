import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import {
  addDeliveryBlockInD1,
  isResourceBlockedInD1,
  type D1DatabaseLike,
  type D1PreparedStatementLike,
} from '../../src/lib/d1';
import {
  loadMasterReferenceIndex,
  parseCsv,
  upsertReviewsIntoD1,
  validateReviewCsvRows,
} from '../../scripts/import-reviews';
import { exportPublicReviewsSnapshot } from '../../scripts/export-public-reviews';
import { checkExternalUrlWithRetry } from '../../scripts/check-links';

/**
 * Thin D1-compatible adapter over Node 24's built-in SQLite (node:sqlite)
 * to run real SQL migrations, CHECK constraints, indexes, and prepared statements locally.
 */
function createSqliteD1Adapter(db: DatabaseSync): D1DatabaseLike {
  return {
    prepare(query: string): D1PreparedStatementLike {
      let bound: unknown[] = [];
      const stmt: D1PreparedStatementLike = {
        bind(...values: unknown[]) {
          bound = values;
          return stmt;
        },
        async all<T = Record<string, unknown>>() {
          const rows = db.prepare(query).all(...(bound as never[])) as T[];
          return { results: rows };
        },
        async first<T = Record<string, unknown>>() {
          const row = db.prepare(query).get(...(bound as never[])) as T | undefined;
          return row ?? null;
        },
        async run() {
          db.prepare(query).run(...(bound as never[]));
          return { success: true };
        },
      };
      return stmt;
    },
  };
}

describe('D1 migration, CSV review import/export, delivery_blocks, and link checker', () => {
  it('applies 0001_init.sql, validates CSV against Git master, rejects PII, and exports only approved non-blocked reviews', async () => {
    const sqlite = new DatabaseSync(':memory:');
    const migrationSql = fs.readFileSync(
      path.resolve(process.cwd(), 'db/migrations/0001_init.sql'),
      'utf8',
    );
    sqlite.exec(migrationSql);
    const d1 = createSqliteD1Adapter(sqlite);

    // DB CHECK constraint must reject approved row without consent_at/approved_at
    expect(() =>
      sqlite
        .prepare(
          `INSERT INTO reviews (
            review_id, brand_id, admission_year, model_year, reviewer_attribute, review_type,
            approval_status, created_at, updated_at
          ) VALUES ('bad-1', 'fixture-kobo-a', 2028, 2028, '保護者', 'purchase', 'approved', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')`,
        )
        .run(),
    ).toThrow();

    const master = loadMasterReferenceIndex(path.resolve(process.cwd(), 'tests/fixtures/content'));
    const csvText = fs.readFileSync(path.resolve(process.cwd(), 'tests/fixtures/reviews.csv'), 'utf8');
    const rows = parseCsv(csvText);

    // Without allowHumanApprovedStatus, approved row MUST be rejected
    const withoutApprovalFlag = validateReviewCsvRows(rows, master, { allowHumanApprovedStatus: false });
    expect(withoutApprovalFlag.errors.length).toBe(1);

    // With explicit human approval flag, all 3 valid fixture rows pass validation
    const validated = validateReviewCsvRows(rows, master, { allowHumanApprovedStatus: true });
    expect(validated.errors).toEqual([]);
    expect(validated.validRecords).toHaveLength(3);

    // Idempotent upsert (run twice -> still 3 rows, no duplicate error)
    await upsertReviewsIntoD1(d1, validated.validRecords);
    await upsertReviewsIntoD1(d1, validated.validRecords);

    // Export public snapshot -> ONLY 1 approved & non-withdrawn review included
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rand-export-'));
    try {
      const outPath = path.join(tmpDir, 'public-reviews.json');
      const snap1 = await exportPublicReviewsSnapshot(d1, { outPath });
      expect(snap1.count).toBe(1);
      expect(snap1.reviews[0]?.review_id).toBe('fixture-rev-approved');
      expect(snap1.reviews[0]?.photo_asset_ids).toEqual(['fixture-asset-ugc-approved']);
      // Internal consent/approval metadata must not leak PII
      expect('consent_at' in (snap1.reviews[0] as unknown as Record<string, unknown>)).toBe(false);

      // Block photo asset via rollback-resistant delivery_blocks -> asset disappears from public export
      await addDeliveryBlockInD1(d1, {
        resource_type: 'asset',
        resource_id: 'fixture-asset-ugc-approved',
        blocked_at: '2026-12-07T00:00:00Z',
        reason_code: 'ugc_photo_withdrawn',
      });
      expect(await isResourceBlockedInD1(d1, 'asset', 'fixture-asset-ugc-approved')).toBe(true);

      const snap2 = await exportPublicReviewsSnapshot(d1, { outPath });
      expect(snap2.reviews[0]?.photo_asset_ids).toEqual([]);

      // Block review itself -> disappears from public export completely
      await addDeliveryBlockInD1(d1, {
        resource_type: 'review',
        resource_id: 'fixture-rev-approved',
        blocked_at: '2026-12-07T00:05:00Z',
        reason_code: 'review_withdrawn',
      });
      const snap3 = await exportPublicReviewsSnapshot(d1, { outPath });
      expect(snap3.count).toBe(0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      sqlite.close();
    }
  });

  it('rejects review CSV rows containing PII or unknown brand/model_year references', () => {
    const master = loadMasterReferenceIndex(path.resolve(process.cwd(), 'tests/fixtures/content'));
    const badRows = [
      {
        review_id: 'bad-pii-1',
        brand_id: 'fixture-kobo-a',
        item_id: 'fixture-kobo-a-classic',
        admission_year: '2028',
        model_year: '2028',
        rating_overall: '5',
        pros: '連絡先は test@example.com です',
        cons: '',
        deciding_factor: '色',
        reviewer_attribute: '保護者',
        review_type: 'purchase',
        usage_months: '0',
        is_incentivized: 'false',
        photo_asset_ids: '[]',
        approval_status: 'pending',
      },
      {
        review_id: 'bad-year-1',
        brand_id: 'fixture-kobo-a',
        item_id: 'fixture-kobo-a-classic',
        admission_year: '2028',
        model_year: '2035',
        rating_overall: '5',
        pros: '良い',
        cons: '',
        deciding_factor: '色',
        reviewer_attribute: '保護者',
        review_type: 'purchase',
        usage_months: '0',
        is_incentivized: 'false',
        photo_asset_ids: '[]',
        approval_status: 'pending',
      },
    ];

    const res = validateReviewCsvRows(badRows, master);
    expect(res.validRecords).toHaveLength(0);
    expect(res.errors).toHaveLength(2);
    expect(res.errors[0]?.message).toContain('個人情報');
    expect(res.errors[1]?.message).toContain('model_year');
  });

  it('classifies external 403/429 as needs_manual_check and 404 as broken', async () => {
    const res403 = await checkExternalUrlWithRetry('https://example.invalid/blocked', {
      retries: 0,
      fetchImpl: async () => new Response(null, { status: 403 }),
    });
    expect(res403.status).toBe('needs_manual_check');

    const res429 = await checkExternalUrlWithRetry('https://example.invalid/rate-limited', {
      retries: 0,
      fetchImpl: async () => new Response(null, { status: 429 }),
    });
    expect(res429.status).toBe('needs_manual_check');

    const res404 = await checkExternalUrlWithRetry('https://example.invalid/missing', {
      retries: 0,
      fetchImpl: async () => new Response(null, { status: 404 }),
    });
    expect(res404.status).toBe('broken');

    const res200 = await checkExternalUrlWithRetry('https://example.invalid/ok', {
      retries: 0,
      fetchImpl: async () => new Response(null, { status: 200 }),
    });
    expect(res200.status).toBe('ok');
  });
});
