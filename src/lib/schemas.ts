import { z } from 'zod';
import { isIsoDateOnly, isIsoDateTimeWithTimezone } from './date';

export const stableIdSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'ID/slug は英小文字・数字・ハイフンのみ使用できます');

export const httpsUrlSchema = z
  .url()
  .refine(
    (val) => {
      try {
        const u = new URL(val);
        return u.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: '公開URLは https:// のみ許可されます' },
  );

export const isoDateTimeSchema = z
  .string()
  .refine(isIsoDateTimeWithTimezone, 'タイムゾーン付き ISO 8601 日時が必要です（例: 2026-12-06T09:00:00+09:00）');

export const isoDateSchema = z
  .string()
  .refine(isIsoDateOnly, '日付は YYYY-MM-DD 形式で指定してください');

export const publicationStatusSchema = z.enum(['draft', 'review', 'published', 'archived']);

export const sourceTypeSchema = z.enum([
  'official_website',
  'manufacturer_material',
  'interview',
  'survey',
  'other',
]);

export const sourceEntrySchema = z.object({
  field: z.string().min(1).optional(),
  source_type: sourceTypeSchema,
  source_url: httpsUrlSchema.nullable().optional(),
  source_ref: z.string().min(1).nullable().optional(),
  note: z.string().max(300).nullable().optional(),
});

export const provenanceFields = {
  source_url: httpsUrlSchema.nullable().optional(),
  source_ref: z.string().min(1).nullable().optional(),
  source_type: sourceTypeSchema.nullable().optional(),
  sources: z.array(sourceEntrySchema).optional(),
  verified_at: isoDateTimeSchema.nullable().optional(),
  verified_by: z.string().min(1).max(80).nullable().optional(),
  updated_at: isoDateTimeSchema.nullable().optional(),
  next_review_at: isoDateTimeSchema.nullable().optional(),
};

export const brandSchema = z
  .object({
    brand_id: stableIdSchema,
    slug: stableIdSchema,
    name: z.string().min(1).max(120),
    publication_status: publicationStatusSchema,
    brand_type: z.enum(['kobo', 'maker', 'apparel', 'other']).nullable().optional(),
    story: z.string().max(4000).nullable().optional(),
    price_min: z.number().int().nonnegative().nullable().optional(),
    price_max: z.number().int().nonnegative().nullable().optional(),
    warranty_info: z.string().max(1000).nullable().optional(),
    official_url: httpsUrlSchema.nullable().optional(),
    catalog_url: httpsUrlSchema.nullable().optional(),
    eyecatch_asset_id: stableIdSchema.nullable().optional(),
    is_partner: z.boolean().default(false),
    ...provenanceFields,
  })
  .refine(
    (b) =>
      b.price_min === null ||
      b.price_min === undefined ||
      b.price_max === null ||
      b.price_max === undefined ||
      b.price_min <= b.price_max,
    { message: 'price_min は price_max 以下である必要があります' },
  );

export const innerSizeSchema = z.object({
  width_mm: z.number().int().positive(),
  height_mm: z.number().int().positive(),
  depth_mm: z.number().int().positive(),
});

export const itemStatusSchema = z.enum([
  'upcoming',
  'available',
  'sold_out',
  'discontinued',
  'unknown',
]);

export const itemVariantSchema = z.object({
  variant_id: stableIdSchema,
  color_category: stableIdSchema,
  color_name: z.string().min(1).max(80),
  asset_id: stableIdSchema.nullable().optional(),
  price_tax_in: z.number().int().positive().nullable().optional(),
  weight_gram: z.number().int().positive().nullable().optional(),
  status: itemStatusSchema.nullable().optional(),
  // ADR-004: distinguish variant-specific undisclosed values from parent inheritance (null/omitted)
  price_undisclosed: z.boolean().optional(),
  weight_undisclosed: z.boolean().optional(),
});

export const itemVersionSchema = z.object({
  admission_year: z.number().int().min(2020).max(2040),
  price_tax_in: z.number().int().positive().nullable().optional(),
  weight_gram: z.number().int().positive().nullable().optional(),
  material: z.string().min(1).max(120).nullable().optional(),
  inner_size: innerSizeSchema.nullable().optional(),
  type: stableIdSchema.nullable().optional(),
  warranty_info: z.string().max(1000).nullable().optional(),
  release_date: z.string().max(80).nullable().optional(),
  status: itemStatusSchema,
  official_url: httpsUrlSchema.nullable().optional(),
  ...provenanceFields,
  variants: z.array(itemVariantSchema).default([]),
});

export const itemSchema = z.object({
  item_id: stableIdSchema,
  brand_id: stableIdSchema,
  slug: stableIdSchema,
  name: z.string().min(1).max(160),
  publication_status: publicationStatusSchema,
  successor_item_id: stableIdSchema.nullable().optional(),
  versions: z.array(itemVersionSchema),
  updated_at: isoDateTimeSchema.nullable().optional(),
});

export const eventSessionSchema = z.object({
  date: isoDateSchema,
  start_at: isoDateTimeSchema.nullable().optional(),
  end_at: isoDateTimeSchema.nullable().optional(),
  note: z.string().max(200).nullable().optional(),
});

export const eventSchema = z
  .object({
    event_id: stableIdSchema,
    title: z.string().min(1).max(200),
    publication_status: publicationStatusSchema,
    admission_year: z.number().int().min(2020).max(2040).nullable().optional(),
    prefecture_code: z.string().regex(/^(?:0[1-9]|[1-3][0-9]|4[0-7])$/, '都道府県コードは 01〜47 です'),
    prefecture_slug: stableIdSchema,
    venue_name: z.string().min(1).max(200),
    address: z.string().max(300).nullable().optional(),
    start_date: isoDateSchema,
    end_date: isoDateSchema,
    start_at: isoDateTimeSchema.nullable().optional(),
    end_at: isoDateTimeSchema.nullable().optional(),
    status: z.enum(['scheduled', 'postponed', 'cancelled', 'completed']),
    reservation_required: z.boolean().nullable().optional(),
    reservation_url: httpsUrlSchema.nullable().optional(),
    official_url: httpsUrlSchema.nullable().optional(),
    brand_ids: z.array(stableIdSchema).min(1),
    sessions: z.array(eventSessionSchema).nullable().optional(),
    ...provenanceFields,
  })
  .refine((e) => e.start_date <= e.end_date, {
    message: 'start_date は end_date 以下である必要があります',
  })
  .refine(
    (e) =>
      !e.start_at || !e.end_at || Date.parse(e.start_at) < Date.parse(e.end_at),
    { message: 'start_at は end_at より前である必要があります' },
  );

export const featureThemeSchema = z
  .object({
    palette: z.enum([
      'butter-yellow',
      'dusty-pink',
      'soft-green',
      'mist-blue',
      'lavender',
      'sand',
    ]),
    hero_style: z.enum(['magazine-cover', 'split-cover', 'minimal-cover']).default('magazine-cover'),
    heading_style: z.enum(['chapter-number', 'editorial-line']).default('chapter-number'),
  })
  .strict();

export const articleFrontmatterSchema = z
  .object({
    article_id: stableIdSchema,
    slug: stableIdSchema,
    publication_status: publicationStatusSchema,
    category: z.enum(['feature', 'guide', 'news', 'voice', 'snap']),
    layout: z.enum(['article', 'feature', 'sponsored']),
    title: z.string().min(1).max(160),
    description: z.string().min(1).max(320),
    eyecatch_asset_id: stableIdSchema.nullable().optional(),
    is_pr: z.boolean(),
    sponsor_brand_id: stableIdSchema.nullable().optional(),
    campaign_id: stableIdSchema.nullable().optional(),
    post_campaign_policy: z.enum(['keep_with_pr_label', 'unpublish_on_end']).nullable().optional(),
    author_id: stableIdSchema,
    published_at: isoDateTimeSchema.nullable().optional(),
    admission_year: z.number().int().min(2020).max(2040).nullable().optional(),
    related_brand_ids: z.array(stableIdSchema).default([]),
    related_item_ids: z.array(stableIdSchema).default([]),
    tags: z.array(stableIdSchema).default([]),
    theme: featureThemeSchema.nullable().optional(),
    ...provenanceFields,
  })
  .refine(
    (a) =>
      !a.published_at ||
      !a.updated_at ||
      Date.parse(a.updated_at) >= Date.parse(a.published_at),
    { message: 'updated_at は published_at 以降である必要があります' },
  );

export const mediaScopeSchema = z.enum(['web', 'sns', 'ad', 'secondary_use']);

export const mediaPublicVariantSchema = z.object({
  width: z.number().int().positive(),
  format: z.enum(['webp', 'avif', 'jpeg', 'png']),
  key: z.string().min(1),
  delivery_mode: z.enum(['public_r2', 'gated_worker']),
});

export const mediaRightSchema = z
  .object({
    asset_id: stableIdSchema,
    r2_key: z.string().min(1),
    public_variants: z.array(mediaPublicVariantSchema).default([]),
    alt: z.string().max(300),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    focal_point: z
      .object({
        x: z.number().min(0).max(1),
        y: z.number().min(0).max(1),
      })
      .default({ x: 0.5, y: 0.5 }),
    source_type: z.enum(['official', 'ugc', 'original']),
    permission_status: z.enum(['pending', 'approved', 'expired', 'revoked']),
    allowed_scope: z.array(mediaScopeSchema).min(1),
    rights_holder_ref: z.string().min(1).max(160),
    consent_evidence_ref: z.string().min(1).max(160),
    guardian_consent_required: z.boolean(),
    guardian_consent_confirmed: z.boolean(),
    crop_allowed: z.boolean(),
    edit_allowed: z.boolean(),
    starts_at: isoDateTimeSchema.nullable().optional(),
    expires_at: isoDateTimeSchema.nullable().optional(),
    revoked_at: isoDateTimeSchema.nullable().optional(),
  })
  .refine(
    (m) => !m.starts_at || !m.expires_at || Date.parse(m.starts_at) < Date.parse(m.expires_at),
    { message: 'starts_at は expires_at より前である必要があります' },
  );

// Strict schema prevents accidental commit of contract amounts or billing terms
export const campaignSchema = z
  .object({
    campaign_id: stableIdSchema,
    sponsor_brand_id: stableIdSchema,
    title: z.string().min(1).max(160),
    status: z.enum(['draft', 'approved', 'paused', 'ended']),
    start_at: isoDateTimeSchema,
    end_at: isoDateTimeSchema,
    related_article_ids: z.array(stableIdSchema).default([]),
  })
  .strict()
  .refine((c) => Date.parse(c.start_at) < Date.parse(c.end_at), {
    message: 'campaign start_at は end_at より前である必要があります',
  });

export const adSlotNameSchema = z.enum([
  'top_primary',
  'article_mid',
  'article_end',
  'event_featured',
  'top_secondary',
  'brand_featured',
  'item_list_sponsored',
  'desktop_sidebar',
]);

export const adPlacementSchema = z
  .object({
    placement_id: stableIdSchema,
    campaign_id: stableIdSchema,
    slot_name: adSlotNameSchema,
    creative_asset_id: stableIdSchema.nullable().optional(),
    article_id: stableIdSchema.nullable().optional(),
    target_url: httpsUrlSchema,
    utm_campaign: z.string().max(120).nullable().optional(),
    start_at: isoDateTimeSchema,
    end_at: isoDateTimeSchema,
    priority: z.number().int().min(0).max(1000).default(100),
    format: z.enum(['banner', 'native']),
    status: z.enum(['draft', 'active', 'paused', 'ended']),
  })
  .strict()
  .refine((p) => Date.parse(p.start_at) < Date.parse(p.end_at), {
    message: 'ad_placement start_at は end_at より前である必要があります',
  });

export const siteConfigSchema = z.object({
  current_admission_year: z.number().int().min(2025).max(2040),
  media_name: z.literal('rand.'),
  tagline: z.string().min(1),
});

export const homepageConfigSchema = z.object({
  topics_text: z.string().max(160).nullable().optional(),
  topics_href: z.string().max(200).nullable().optional(),
  seasonal_theme: z.enum(['default', 'spring-pink', 'summer-green', 'autumn-sand', 'winter-blue']).default('default'),
  hero_article_ids: z.array(stableIdSchema).max(3).default([]),
  editors_pick_article_ids: z.array(stableIdSchema).default([]),
  featured_item_ids: z.array(stableIdSchema).default([]),
  featured_brand_ids: z.array(stableIdSchema).default([]),
});

export const navigationConfigSchema = z.object({
  primary: z.array(
    z.object({
      label: z.string().min(1).max(40),
      href: z.string().startsWith('/'),
    }),
  ),
  footer: z.array(
    z.object({
      label: z.string().min(1).max(40),
      href: z.string().startsWith('/'),
    }),
  ),
});

export const seasonalFeaturesSchema = z.object({
  themes: z.array(
    z.object({
      id: z.enum(['default', 'spring-pink', 'summer-green', 'autumn-sand', 'winter-blue']),
      label: z.string().min(1),
      surface_token: z.string().min(1),
    }),
  ),
});

export const authorsConfigSchema = z.object({
  authors: z.array(
    z.object({
      author_id: stableIdSchema,
      name: z.string().min(1).max(80),
      role: z.string().min(1).max(80),
      bio: z.string().max(400).optional(),
    }),
  ),
});

export const redirectsConfigSchema = z.object({
  redirects: z.array(
    z.object({
      from: z.string().startsWith('/'),
      to: z.string().startsWith('/'),
      status: z.literal(301),
    }),
  ),
});

export const vocabulariesConfigSchema = z.object({
  colors: z.array(
    z.object({
      slug: stableIdSchema,
      label: z.string().min(1),
    }),
  ),
  prefectures: z.array(
    z.object({
      code: z.string().regex(/^(?:0[1-9]|[1-3][0-9]|4[0-7])$/),
      slug: stableIdSchema,
      name: z.string().min(1),
    }),
  ),
  item_types: z.array(
    z.object({
      slug: stableIdSchema,
      label: z.string().min(1),
    }),
  ),
});

export type Brand = z.infer<typeof brandSchema>;
export type Item = z.infer<typeof itemSchema>;
export type ItemVersion = z.infer<typeof itemVersionSchema>;
export type ItemVariant = z.infer<typeof itemVariantSchema>;
export type EventEntry = z.infer<typeof eventSchema>;
export type ArticleFrontmatter = z.infer<typeof articleFrontmatterSchema>;
export type MediaRight = z.infer<typeof mediaRightSchema>;
export type MediaScope = z.infer<typeof mediaScopeSchema>;
export type Campaign = z.infer<typeof campaignSchema>;
export type AdPlacement = z.infer<typeof adPlacementSchema>;
export type SiteConfig = z.infer<typeof siteConfigSchema>;
export type HomepageConfig = z.infer<typeof homepageConfigSchema>;
export type VocabulariesConfig = z.infer<typeof vocabulariesConfigSchema>;
export type AuthorsConfig = z.infer<typeof authorsConfigSchema>;
