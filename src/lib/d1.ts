import { z } from 'zod';
import { isoDateTimeSchema, stableIdSchema } from './schemas';

export type DeliveryBlockResourceType =
  | 'asset'
  | 'campaign'
  | 'placement'
  | 'article'
  | 'review'
  | 'page';

export interface DeliveryBlockRow {
  resource_type: DeliveryBlockResourceType;
  resource_id: string;
  blocked_at: string;
  reason_code: string;
}

export interface PublicReviewDTO {
  review_id: string;
  brand_id: string;
  item_id: string | null;
  admission_year: number;
  model_year: number;
  rating_overall: number | null;
  pros: string;
  cons: string;
  deciding_factor: string;
  reviewer_attribute: string;
  review_type: string;
  usage_months: number | null;
  is_incentivized: boolean;
  photo_asset_ids: string[];
  approved_at: string;
}

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: boolean }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

export const deliveryBlockInputSchema = z.object({
  resource_type: z.enum(['asset', 'campaign', 'placement', 'article', 'review', 'page']),
  resource_id: z.string().min(1).max(200),
  blocked_at: isoDateTimeSchema,
  reason_code: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9_:-]+$/i, 'reason_code はPIIを含まない識別コードのみ許可されます'),
});

// Simple conservative PII patterns rejected before any review is persisted or published
const PII_PATTERNS: readonly RegExp[] = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  /\b0\d{1,4}-\d{1,4}-\d{3,4}\b/,
  /\b0[789]0\d{8}\b/,
  /〒\s?\d{3}-?\d{4}/,
];

export function containsSuspectedPii(text: string): boolean {
  return PII_PATTERNS.some((re) => re.test(text));
}

export const reviewRecordSchema = z.object({
  review_id: stableIdSchema,
  brand_id: stableIdSchema,
  item_id: stableIdSchema.nullable(),
  admission_year: z.number().int().min(2020).max(2040),
  model_year: z.number().int().min(2020).max(2040),
  rating_overall: z.number().int().min(1).max(5).nullable(),
  pros: z.string().max(2000),
  cons: z.string().max(2000),
  deciding_factor: z.string().max(1000),
  reviewer_attribute: z.string().min(1).max(120),
  review_type: z.enum(['purchase', 'usage', 'snap', 'exhibition']),
  usage_months: z.number().int().min(0).max(84).nullable(),
  is_incentivized: z.boolean(),
  photo_asset_ids: z.array(stableIdSchema).max(10),
  approval_status: z.enum(['pending', 'approved', 'rejected', 'withdrawn']),
  consent_at: isoDateTimeSchema.nullable(),
  consent_version: z.string().min(1).max(40).nullable(),
  approved_at: isoDateTimeSchema.nullable(),
  withdrawn_at: isoDateTimeSchema.nullable(),
  created_at: isoDateTimeSchema,
  updated_at: isoDateTimeSchema,
});

export type ReviewRecord = z.infer<typeof reviewRecordSchema>;

export function isReviewEligibleForPublicExport(review: ReviewRecord): boolean {
  if (review.approval_status !== 'approved') return false;
  if (!review.consent_at || !review.consent_version || !review.approved_at) return false;
  if (review.withdrawn_at !== null) return false;
  const textBundle = [review.pros, review.cons, review.deciding_factor, review.reviewer_attribute].join('\n');
  if (containsSuspectedPii(textBundle)) return false;
  return true;
}

export function toPublicReviewDTO(
  review: ReviewRecord,
  blockedAssetIds: ReadonlySet<string> = new Set(),
): PublicReviewDTO {
  return {
    review_id: review.review_id,
    brand_id: review.brand_id,
    item_id: review.item_id,
    admission_year: review.admission_year,
    model_year: review.model_year,
    rating_overall: review.rating_overall,
    pros: review.pros,
    cons: review.cons,
    deciding_factor: review.deciding_factor,
    reviewer_attribute: review.reviewer_attribute,
    review_type: review.review_type,
    usage_months: review.usage_months,
    is_incentivized: review.is_incentivized,
    photo_asset_ids: review.photo_asset_ids.filter((id) => !blockedAssetIds.has(id)),
    approved_at: review.approved_at!,
  };
}

/**
 * Check delivery_blocks table using prepared statement (fail closed if query throws).
 */
export async function isResourceBlockedInD1(
  db: D1DatabaseLike,
  resourceType: DeliveryBlockResourceType,
  resourceId: string,
): Promise<boolean> {
  const row = await db
    .prepare(
      'SELECT resource_id FROM delivery_blocks WHERE resource_type = ? AND resource_id = ? LIMIT 1',
    )
    .bind(resourceType, resourceId)
    .first<{ resource_id: string }>();
  return row !== null;
}

export async function addDeliveryBlockInD1(
  db: D1DatabaseLike,
  input: DeliveryBlockRow,
): Promise<void> {
  const parsed = deliveryBlockInputSchema.parse(input);
  await db
    .prepare(
      'INSERT INTO delivery_blocks (resource_type, resource_id, blocked_at, reason_code) VALUES (?, ?, ?, ?) ON CONFLICT(resource_type, resource_id) DO UPDATE SET blocked_at = excluded.blocked_at, reason_code = excluded.reason_code',
    )
    .bind(parsed.resource_type, parsed.resource_id, parsed.blocked_at, parsed.reason_code)
    .run();
}

export async function listApprovedPublicReviewsFromD1(
  db: D1DatabaseLike,
  filter: { brandId?: string; itemId?: string; limit?: number } = {},
): Promise<PublicReviewDTO[]> {
  const limit = Math.min(Math.max(filter.limit ?? 50, 1), 200);
  const clauses = [
    "approval_status = 'approved'",
    'consent_at IS NOT NULL',
    'consent_version IS NOT NULL',
    'approved_at IS NOT NULL',
    'withdrawn_at IS NULL',
    "NOT EXISTS (SELECT 1 FROM delivery_blocks b WHERE b.resource_type = 'review' AND b.resource_id = reviews.review_id)",
  ];
  const bindings: unknown[] = [];

  if (filter.brandId) {
    clauses.push('brand_id = ?');
    bindings.push(filter.brandId);
  }
  if (filter.itemId) {
    clauses.push('item_id = ?');
    bindings.push(filter.itemId);
  }
  bindings.push(limit);

  const sql = `
    SELECT
      review_id, brand_id, item_id, admission_year, model_year, rating_overall,
      pros, cons, deciding_factor, reviewer_attribute, review_type, usage_months,
      is_incentivized, photo_asset_ids, approval_status, consent_at, consent_version,
      approved_at, withdrawn_at, created_at, updated_at
    FROM reviews
    WHERE ${clauses.join(' AND ')}
    ORDER BY approved_at DESC
    LIMIT ?
  `;

  const { results } = await db.prepare(sql).bind(...bindings).all<Record<string, unknown>>();
  const blockRows = await db
    .prepare("SELECT resource_id FROM delivery_blocks WHERE resource_type = 'asset'")
    .all<{ resource_id: string }>();
  const blockedAssets = new Set(blockRows.results.map((r) => r.resource_id));

  const output: PublicReviewDTO[] = [];
  for (const row of results) {
    let parsedPhotos: unknown = [];
    try {
      parsedPhotos = typeof row.photo_asset_ids === 'string' ? JSON.parse(row.photo_asset_ids) : [];
    } catch {
      parsedPhotos = [];
    }
    const candidate = reviewRecordSchema.safeParse({
      ...row,
      is_incentivized: Boolean(row.is_incentivized),
      photo_asset_ids: Array.isArray(parsedPhotos) ? parsedPhotos : [],
    });
    if (candidate.success && isReviewEligibleForPublicExport(candidate.data)) {
      output.push(toPublicReviewDTO(candidate.data, blockedAssets));
    }
  }
  return output;
}
