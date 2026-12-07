import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import {
  containsSuspectedPii,
  reviewRecordSchema,
  type D1DatabaseLike,
  type ReviewRecord,
} from '../src/lib/d1';
import { brandSchema, itemSchema, mediaRightSchema } from '../src/lib/schemas';

export interface MasterReferenceIndex {
  publishedBrandIds: Set<string>;
  publishedItems: Map<string, { brandId: string; years: Set<number> }>;
  knownAssetIds: Set<string>;
}

export interface ReviewImportResult {
  validRecords: ReviewRecord[];
  errors: Array<{ row: number; reviewId?: string; message: string }>;
}

/**
 * Minimal RFC 4180 CSV parser supporting quoted fields, escaped quotes (""), and embedded commas/newlines.
 */
export function parseCsv(csvText: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      continue;
    } else if (ch === '\n') {
      row.push(field);
      if (row.some((cell) => cell.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((cell) => cell.trim() !== '')) rows.push(row);

  if (rows.length < 2) return [];
  const headers = rows[0]!.map((h) => h.trim());
  return rows.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (r[idx] ?? '').trim();
    });
    return obj;
  });
}

export function loadMasterReferenceIndex(contentDir: string): MasterReferenceIndex {
  const publishedBrandIds = new Set<string>();
  const publishedItems = new Map<string, { brandId: string; years: Set<number> }>();
  const knownAssetIds = new Set<string>();

  const readYamlDir = (sub: string) => {
    const dir = path.join(contentDir, sub);
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.yaml') && !f.startsWith('.'))
      .map((f) => YAML.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  };

  for (const raw of readYamlDir('brands')) {
    const p = brandSchema.safeParse(raw);
    if (p.success && p.data.publication_status === 'published') {
      publishedBrandIds.add(p.data.brand_id);
    }
  }
  for (const raw of readYamlDir('items')) {
    const p = itemSchema.safeParse(raw);
    if (p.success && p.data.publication_status === 'published') {
      publishedItems.set(p.data.item_id, {
        brandId: p.data.brand_id,
        years: new Set(p.data.versions.map((v) => v.admission_year)),
      });
    }
  }
  for (const raw of readYamlDir('media_rights')) {
    const p = mediaRightSchema.safeParse(raw);
    if (p.success) {
      knownAssetIds.add(p.data.asset_id);
    }
  }

  return { publishedBrandIds, publishedItems, knownAssetIds };
}

/**
 * Validate and normalize review rows from a private CSV against Git published master data.
 * Enforces initial approval_status = 'pending' unless allowHumanApprovedStatus is explicitly true.
 */
export function validateReviewCsvRows(
  rows: Array<Record<string, string>>,
  master: MasterReferenceIndex,
  options: { now?: Date; allowHumanApprovedStatus?: boolean } = {},
): ReviewImportResult {
  const nowIso = (options.now ?? new Date()).toISOString();
  const validRecords: ReviewRecord[] = [];
  const errors: ReviewImportResult['errors'] = [];
  const seenIds = new Set<string>();

  rows.forEach((raw, index) => {
    const rowNum = index + 2;
    const reviewId = raw.review_id;

    if (reviewId && seenIds.has(reviewId)) {
      errors.push({ row: rowNum, reviewId, message: `CSV 内で review_id が重複しています: ${reviewId}` });
      return;
    }
    if (reviewId) seenIds.add(reviewId);

    const requestedStatus = (raw.approval_status || 'pending') as ReviewRecord['approval_status'];
    if (requestedStatus === 'approved' && !options.allowHumanApprovedStatus) {
      errors.push({
        row: rowNum,
        reviewId,
        message: '人間承認フラグ (--allow-approved) なしに approval_status=approved は取込できません（初期値は pending 必須）',
      });
      return;
    }

    let photoAssetIds: string[] = [];
    if (raw.photo_asset_ids) {
      try {
        const parsed = JSON.parse(raw.photo_asset_ids);
        if (!Array.isArray(parsed)) throw new Error('array required');
        photoAssetIds = parsed;
      } catch {
        errors.push({ row: rowNum, reviewId, message: 'photo_asset_ids は JSON 配列である必要があります' });
        return;
      }
    }

    const candidate = reviewRecordSchema.safeParse({
      review_id: raw.review_id,
      brand_id: raw.brand_id,
      item_id: raw.item_id || null,
      admission_year: Number(raw.admission_year),
      model_year: Number(raw.model_year),
      rating_overall: raw.rating_overall ? Number(raw.rating_overall) : null,
      pros: raw.pros ?? '',
      cons: raw.cons ?? '',
      deciding_factor: raw.deciding_factor ?? '',
      reviewer_attribute: raw.reviewer_attribute,
      review_type: raw.review_type,
      usage_months: raw.usage_months ? Number(raw.usage_months) : null,
      is_incentivized: raw.is_incentivized === 'true' || raw.is_incentivized === '1',
      photo_asset_ids: photoAssetIds,
      approval_status: requestedStatus,
      consent_at: raw.consent_at || null,
      consent_version: raw.consent_version || null,
      approved_at: raw.approved_at || null,
      withdrawn_at: raw.withdrawn_at || null,
      created_at: raw.created_at || nowIso,
      updated_at: raw.updated_at || nowIso,
    });

    if (!candidate.success) {
      errors.push({
        row: rowNum,
        reviewId,
        message: candidate.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      });
      return;
    }

    const rec = candidate.data;

    if (rec.approval_status === 'approved' && (!rec.consent_at || !rec.consent_version || !rec.approved_at || rec.withdrawn_at)) {
      errors.push({
        row: rowNum,
        reviewId: rec.review_id,
        message: 'approved 状態には consent_at / consent_version / approved_at が必須かつ withdrawn_at=null が必要です',
      });
      return;
    }

    if (!master.publishedBrandIds.has(rec.brand_id)) {
      errors.push({
        row: rowNum,
        reviewId: rec.review_id,
        message: `Git 公開マスターに存在しない brand_id です: ${rec.brand_id}`,
      });
      return;
    }

    if (rec.item_id) {
      const itemMeta = master.publishedItems.get(rec.item_id);
      if (!itemMeta) {
        errors.push({
          row: rowNum,
          reviewId: rec.review_id,
          message: `Git 公開マスターに存在しない item_id です: ${rec.item_id}`,
        });
        return;
      }
      if (itemMeta.brandId !== rec.brand_id) {
        errors.push({
          row: rowNum,
          reviewId: rec.review_id,
          message: `item_id (${rec.item_id}) のブランドが brand_id (${rec.brand_id}) と一致しません`,
        });
        return;
      }
      if (!itemMeta.years.has(rec.model_year)) {
        errors.push({
          row: rowNum,
          reviewId: rec.review_id,
          message: `item_id (${rec.item_id}) に model_year (${rec.model_year}) が存在しません`,
        });
        return;
      }
    }

    for (const aid of rec.photo_asset_ids) {
      if (!master.knownAssetIds.has(aid)) {
        errors.push({
          row: rowNum,
          reviewId: rec.review_id,
          message: `media_rights に未登録の photo_asset_id です: ${aid}`,
        });
        return;
      }
    }

    const textBundle = [rec.pros, rec.cons, rec.deciding_factor, rec.reviewer_attribute].join('\n');
    if (containsSuspectedPii(textBundle)) {
      errors.push({
        row: rowNum,
        reviewId: rec.review_id,
        message: '公開テキスト内に個人情報（メールアドレス・電話番号・郵便番号等）が疑われる文字列が含まれています',
      });
      return;
    }

    validRecords.push(rec);
  });

  return { validRecords, errors };
}

/**
 * Idempotent upsert using prepared statements only (safe against SQL injection & duplicate re-import).
 */
export async function upsertReviewsIntoD1(
  db: D1DatabaseLike,
  records: ReviewRecord[],
): Promise<number> {
  const sql = `
    INSERT INTO reviews (
      review_id, brand_id, item_id, admission_year, model_year, rating_overall,
      pros, cons, deciding_factor, reviewer_attribute, review_type, usage_months,
      is_incentivized, photo_asset_ids, approval_status, consent_at, consent_version,
      approved_at, withdrawn_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(review_id) DO UPDATE SET
      brand_id = excluded.brand_id,
      item_id = excluded.item_id,
      admission_year = excluded.admission_year,
      model_year = excluded.model_year,
      rating_overall = excluded.rating_overall,
      pros = excluded.pros,
      cons = excluded.cons,
      deciding_factor = excluded.deciding_factor,
      reviewer_attribute = excluded.reviewer_attribute,
      review_type = excluded.review_type,
      usage_months = excluded.usage_months,
      is_incentivized = excluded.is_incentivized,
      photo_asset_ids = excluded.photo_asset_ids,
      approval_status = excluded.approval_status,
      consent_at = excluded.consent_at,
      consent_version = excluded.consent_version,
      approved_at = excluded.approved_at,
      withdrawn_at = excluded.withdrawn_at,
      updated_at = excluded.updated_at
  `;

  let count = 0;
  for (const r of records) {
    await db
      .prepare(sql)
      .bind(
        r.review_id,
        r.brand_id,
        r.item_id,
        r.admission_year,
        r.model_year,
        r.rating_overall,
        r.pros,
        r.cons,
        r.deciding_factor,
        r.reviewer_attribute,
        r.review_type,
        r.usage_months,
        r.is_incentivized ? 1 : 0,
        JSON.stringify(r.photo_asset_ids),
        r.approval_status,
        r.consent_at,
        r.consent_version,
        r.approved_at,
        r.withdrawn_at,
        r.created_at,
        r.updated_at,
      )
      .run();
    count++;
  }
  return count;
}

function getArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  const prefix = `${flag}=`;
  const hit = args.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

function runCli() {
  const args = process.argv.slice(2);
  const inputPath = getArg(args, '--input');
  if (!inputPath || args.includes('--help')) {
    console.log(`Usage:
  npm run import:reviews -- --input <private-csv-path> [--content-dir src/content] [--allow-approved] [--dry-run]`);
    return;
  }

  if (args.includes('--remote') && !args.includes('--confirm-remote')) {
    console.error('[import:reviews] --remote 書込には人間承認を示す --confirm-remote が必須です');
    process.exit(1);
  }

  const contentDir = path.resolve(process.cwd(), getArg(args, '--content-dir') ?? 'src/content');
  const csvText = fs.readFileSync(path.resolve(process.cwd(), inputPath), 'utf8');
  const rows = parseCsv(csvText);
  const master = loadMasterReferenceIndex(contentDir);
  const result = validateReviewCsvRows(rows, master, {
    allowHumanApprovedStatus: args.includes('--allow-approved'),
  });

  if (result.errors.length > 0) {
    console.error(`[import:reviews] 検証エラー (${result.errors.length}件):`);
    for (const e of result.errors) {
      console.error(`  - row ${e.row} (${e.reviewId ?? 'unknown'}): ${e.message}`);
    }
    process.exit(1);
  }

  console.log(
    `[import:reviews] DRY-RUN 検証OK: ${result.validRecords.length}件がマスター照合・PII検査を通過しました。`,
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli();
}
