import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import {
  adPlacementSchema,
  articleFrontmatterSchema,
  authorsConfigSchema,
  brandSchema,
  campaignSchema,
  eventSchema,
  homepageConfigSchema,
  itemSchema,
  mediaRightSchema,
  navigationConfigSchema,
  redirectsConfigSchema,
  siteConfigSchema,
  vocabulariesConfigSchema,
  type AdPlacement,
  type ArticleFrontmatter,
  type AuthorsConfig,
  type Brand,
  type Campaign,
  type EventEntry,
  type HomepageConfig,
  type Item,
  type MediaRight,
  type SiteConfig,
  type VocabulariesConfig,
} from './schemas';
import { evaluateEventState, formatJstDate, isWithinWindow } from './date';
import { resolveItemVariant, resolveItemVersion } from './content';
import { parseMdxToBlocks, type MdxBlock } from './mdx-blocks';
import { getSiteEnv } from './env';
import type { PublicReviewDTO } from './d1';
import type { SearchIndexEntry } from './search';
import type {
  ArticleCardData,
  BrandCardData,
  EventCardData,
  HeroFeatureData,
  ItemCardData,
  ItemSwatch,
} from './ui-types';
import type { TocHeading } from '@/lib/ui-types';

export const COLOR_HEX_MAP: Record<string, string> = {
  brown: '#a77553',
  black: '#2c2c2a',
  green: '#8b9c83',
  navy: '#3d485a',
  purple: '#a3a3c2',
  pink: '#be8c91',
  blue: '#8faec9',
  red: '#b64949',
  beige: '#d9ccb8',
  gray: '#9a9b9e',
  other: '#b5b2aa',
};

export interface PublishedArticle {
  frontmatter: ArticleFrontmatter;
  href: string;
  blocks: MdxBlock[];
  headings: TocHeading[];
}

export interface PublishedSiteData {
  contentDir: string;
  site: SiteConfig;
  homepage: HomepageConfig;
  authors: Map<string, AuthorsConfig['authors'][number]>;
  vocabularies: VocabulariesConfig;
  redirects: Array<{ from: string; to: string; status: 301 }>;
  brands: Brand[];
  brandMap: Map<string, Brand>;
  items: Item[];
  itemMap: Map<string, Item>;
  events: EventEntry[];
  eventMap: Map<string, EventEntry>;
  articles: PublishedArticle[];
  articleMap: Map<string, PublishedArticle>;
  mediaMap: Map<string, MediaRight>;
  campaigns: Map<string, Campaign>;
  adPlacements: AdPlacement[];
  reviews: PublicReviewDTO[];
}

/**
 * Resolve content root safely:
 * CRITICAL SECURITY: When PUBLIC_SITE_ENV === 'production', ALWAYS force src/content
 * regardless of USE_TEST_FIXTURES so test fixtures can NEVER contaminate production builds.
 */
export function resolveActiveContentDir(envSource?: {
  PUBLIC_SITE_ENV?: string;
  USE_TEST_FIXTURES?: string;
}): string {
  const siteEnv = getSiteEnv(envSource);
  const useFixtures =
    (envSource?.USE_TEST_FIXTURES ?? process.env.USE_TEST_FIXTURES ?? '').trim() === '1';

  if (siteEnv !== 'production' && useFixtures) {
    return path.resolve(process.cwd(), 'tests/fixtures/content');
  }
  return path.resolve(process.cwd(), 'src/content');
}

function readYamlFiles<T>(dir: string, schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false } }): T[] {
  if (!fs.existsSync(dir)) return [];
  const out: T[] = [];
  for (const name of fs.readdirSync(dir).sort()) {
    if (name.startsWith('.') || !name.endsWith('.yaml')) continue;
    const raw = YAML.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
    const parsed = schema.safeParse(raw);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

function splitFrontmatter(raw: string): { yamlText: string | null } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  return { yamlText: match ? (match[1] ?? '') : null };
}

export function getArticleHref(article: ArticleFrontmatter): string {
  if (article.category === 'guide') return `/guide/${article.slug}/`;
  if (article.category === 'news') return `/news/${article.slug}/`;
  return `/feature/${article.slug}/`;
}

export function getPublishedSiteData(options?: {
  contentDir?: string;
  now?: Date;
}): PublishedSiteData {
  const contentDir = options?.contentDir ?? resolveActiveContentDir();

  const readEditorial = <T>(filename: string, schema: { parse: (v: unknown) => T }): T => {
    const full = path.join(contentDir, 'editorial', filename);
    return schema.parse(YAML.parse(fs.readFileSync(full, 'utf8')));
  };

  const site = readEditorial('site.yaml', siteConfigSchema);
  const homepage = readEditorial('homepage.yaml', homepageConfigSchema);
  readEditorial('navigation.yaml', navigationConfigSchema);
  const authorsCfg = readEditorial('authors.yaml', authorsConfigSchema);
  const vocabularies = readEditorial('vocabularies.yaml', vocabulariesConfigSchema);
  const redirectsCfg = readEditorial('redirects.yaml', redirectsConfigSchema);

  const authors = new Map(authorsCfg.authors.map((a) => [a.author_id, a]));

  // Neutral sort for brands: brand_id ascending (NEVER sorted by is_partner!)
  const brands = readYamlFiles(path.join(contentDir, 'brands'), brandSchema)
    .filter((b) => b.publication_status === 'published')
    .sort((a, b) => a.brand_id.localeCompare(b.brand_id));
  const brandMap = new Map(brands.map((b) => [b.brand_id, b]));

  // Neutral sort for items: brand_id -> item_id (NEVER sorted by is_partner!)
  const items = readYamlFiles(path.join(contentDir, 'items'), itemSchema)
    .filter((i) => i.publication_status === 'published' && brandMap.has(i.brand_id))
    .sort((a, b) => a.brand_id.localeCompare(b.brand_id) || a.item_id.localeCompare(b.item_id));
  const itemMap = new Map(items.map((i) => [i.item_id, i]));

  const events = readYamlFiles(path.join(contentDir, 'events'), eventSchema)
    .filter((e) => e.publication_status === 'published')
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.event_id.localeCompare(b.event_id));
  const eventMap = new Map(events.map((e) => [e.event_id, e]));

  const mediaList = readYamlFiles(path.join(contentDir, 'media_rights'), mediaRightSchema);
  const mediaMap = new Map(mediaList.map((m) => [m.asset_id, m]));

  const campaignList = readYamlFiles(path.join(contentDir, 'campaigns'), campaignSchema);
  const campaigns = new Map(campaignList.map((c) => [c.campaign_id, c]));

  const adPlacements = readYamlFiles(path.join(contentDir, 'ad_placements'), adPlacementSchema);

  // Published articles ONLY (draft/review/archived strictly excluded)
  // Also exclude PR articles with post_campaign_policy: unpublish_on_end once campaign ends
  const evalNow = options?.now ?? new Date();
  const articlesDir = path.join(contentDir, 'articles');
  const articles: PublishedArticle[] = [];
  if (fs.existsSync(articlesDir)) {
    for (const name of fs.readdirSync(articlesDir).sort()) {
      if (name.startsWith('.') || !name.endsWith('.mdx')) continue;
      const raw = fs.readFileSync(path.join(articlesDir, name), 'utf8');
      const { yamlText } = splitFrontmatter(raw);
      if (!yamlText) continue;
      const parsed = articleFrontmatterSchema.safeParse(YAML.parse(yamlText));
      if (!parsed.success || parsed.data.publication_status !== 'published') continue;
      if (parsed.data.is_pr && parsed.data.post_campaign_policy === 'unpublish_on_end') {
        const camp = parsed.data.campaign_id ? campaigns.get(parsed.data.campaign_id) : null;
        if (
          !camp ||
          camp.status !== 'approved' ||
          !isWithinWindow(evalNow, camp.start_at, camp.end_at)
        ) {
          continue;
        }
      }
      const { blocks, headings } = parseMdxToBlocks(raw);
      articles.push({
        frontmatter: parsed.data,
        href: getArticleHref(parsed.data),
        blocks,
        headings,
      });
    }
  }
  articles.sort((a, b) =>
    (b.frontmatter.published_at ?? '').localeCompare(a.frontmatter.published_at ?? ''),
  );
  const articleMap = new Map(articles.map((a) => [a.frontmatter.article_id, a]));

  // Optional build-time anonymized public reviews snapshot (Git-ignored)
  let reviews: PublicReviewDTO[] = [];
  const snapshotPath = path.resolve(process.cwd(), '.astro/generated/public-reviews.json');
  if (fs.existsSync(snapshotPath)) {
    try {
      const snap = JSON.parse(fs.readFileSync(snapshotPath, 'utf8')) as { reviews?: PublicReviewDTO[] };
      if (Array.isArray(snap.reviews)) reviews = snap.reviews;
    } catch {
      reviews = [];
    }
  }

  return {
    contentDir,
    site,
    homepage,
    authors,
    vocabularies,
    redirects: redirectsCfg.redirects,
    brands,
    brandMap,
    items,
    itemMap,
    events,
    eventMap,
    articles,
    articleMap,
    mediaMap,
    campaigns,
    adPlacements,
    reviews,
  };
}

export function toArticleCardData(article: PublishedArticle, data: PublishedSiteData): ArticleCardData {
  const fm = article.frontmatter;
  const sponsorName = fm.sponsor_brand_id ? (data.brandMap.get(fm.sponsor_brand_id)?.name ?? null) : null;
  return {
    articleId: fm.article_id,
    href: article.href,
    title: fm.title,
    category: fm.category,
    dateFormatted: fm.published_at ? formatJstDate(fm.published_at) : '',
    assetId: fm.eyecatch_asset_id ?? null,
    mediaRight: fm.eyecatch_asset_id ? (data.mediaMap.get(fm.eyecatch_asset_id) ?? null) : null,
    isPr: fm.is_pr,
    sponsorName,
  };
}

export function toHeroFeatureData(article: PublishedArticle, data: PublishedSiteData): HeroFeatureData {
  const fm = article.frontmatter;
  const sponsorName = fm.sponsor_brand_id ? (data.brandMap.get(fm.sponsor_brand_id)?.name ?? null) : null;
  return {
    id: fm.article_id,
    href: article.href,
    title: fm.title,
    subtitle: fm.description,
    issueLabel: fm.is_pr
      ? 'BRAND STORY / TIE-UP'
      : `FEATURE / ${fm.admission_year ?? data.site.current_admission_year}`,
    assetId: fm.eyecatch_asset_id ?? null,
    mediaRight: fm.eyecatch_asset_id ? (data.mediaMap.get(fm.eyecatch_asset_id) ?? null) : null,
    isPr: fm.is_pr,
    sponsorName,
  };
}

export function toItemCardData(
  item: Item,
  data: PublishedSiteData,
  options: { requestedYear?: number | null; variantId?: string | null } = {},
): ItemCardData {
  const brand = data.brandMap.get(item.brand_id);
  const brandName = brand?.name ?? item.brand_id;
  const brandSlug = brand?.slug ?? item.brand_id;
  const resolved = resolveItemVersion(item, {
    requestedYear: options.requestedYear,
    currentAdmissionYear: data.site.current_admission_year,
  });

  if (!resolved.ok) {
    return {
      itemId: item.item_id,
      brandId: item.brand_id,
      href: `/item/${brandSlug}/${item.slug}/`,
      brandName,
      name: item.name,
      admissionYear: resolved.requestedYear,
      priceTaxIn: null,
      weightGram: null,
      material: null,
      status: 'unknown',
      missingYearNotice: true,
    };
  }

  const ver = resolved.version;
  const selectedVariant = options.variantId
    ? ver.variants.find((v) => v.variant_id === options.variantId)
    : ver.variants[0];
  const resolvedVariant = selectedVariant ? resolveItemVariant(ver, selectedVariant) : null;
  const assetId = resolvedVariant?.asset_id ?? null;

  const swatches: ItemSwatch[] = ver.variants.map((v) => ({
    variantId: v.variant_id,
    colorName: v.color_name,
    hex: COLOR_HEX_MAP[v.color_category] ?? '#b5b2aa',
  }));

  const yearQuery =
    ver.admission_year !== data.site.current_admission_year ? `?year=${ver.admission_year}` : '';

  return {
    itemId: item.item_id,
    brandId: item.brand_id,
    href: `/item/${brandSlug}/${item.slug}/${yearQuery}`,
    brandName,
    name: item.name,
    admissionYear: ver.admission_year,
    priceTaxIn: resolvedVariant ? resolvedVariant.price_tax_in : (ver.price_tax_in ?? null),
    weightGram: resolvedVariant ? resolvedVariant.weight_gram : (ver.weight_gram ?? null),
    material: ver.material ?? null,
    status: resolvedVariant ? resolvedVariant.status : ver.status,
    assetId,
    mediaRight: assetId ? (data.mediaMap.get(assetId) ?? null) : null,
    bagPreviewColor: selectedVariant ? COLOR_HEX_MAP[selectedVariant.color_category] : '#a77553',
    swatches,
  };
}

export function toBrandCardData(brand: Brand, data: PublishedSiteData): BrandCardData {
  const typeLabels: Record<NonNullable<Brand['brand_type']>, string> = {
    kobo: '工房系',
    maker: 'メーカー系',
    apparel: 'アパレル・ブランド',
    other: 'その他',
  };
  return {
    brandId: brand.brand_id,
    href: `/brand/${brand.slug}/`,
    name: brand.name,
    brandTypeLabel: brand.brand_type ? typeLabels[brand.brand_type] : 'ブランド',
    priceRangeText:
      brand.price_min && brand.price_max
        ? `¥${brand.price_min.toLocaleString('ja-JP')}〜¥${brand.price_max.toLocaleString('ja-JP')}（目安）`
        : null,
    storyExcerpt: brand.story ?? null,
    assetId: brand.eyecatch_asset_id ?? null,
    mediaRight: brand.eyecatch_asset_id ? (data.mediaMap.get(brand.eyecatch_asset_id) ?? null) : null,
  };
}

export function toEventCardData(
  ev: EventEntry,
  data: PublishedSiteData,
  now: Date = new Date(),
): EventCardData {
  const pref = data.vocabularies.prefectures.find((p) => p.code === ev.prefecture_code);
  const state = evaluateEventState(ev, now);

  let timeText: string | null = null;
  if (ev.start_at && ev.end_at) {
    const startJst = new Date(Date.parse(ev.start_at) + 9 * 60 * 60 * 1000);
    const endJst = new Date(Date.parse(ev.end_at) + 9 * 60 * 60 * 1000);
    const fmt = (d: Date) =>
      `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
    timeText = `${fmt(startJst)}〜${fmt(endJst)}`;
  }

  return {
    eventId: ev.event_id,
    href: `/event/detail/${ev.event_id}/`,
    title: ev.title,
    prefectureName: pref?.name ?? ev.prefecture_slug,
    venueName: ev.venue_name,
    dateText:
      ev.start_date === ev.end_date
        ? ev.start_date.replaceAll('-', '.')
        : `${ev.start_date.replaceAll('-', '.')}〜${ev.end_date.replaceAll('-', '.')}`,
    timeText,
    lifecycleState: state.state,
    reservationRequired: ev.reservation_required ?? null,
    brandNames: ev.brand_ids.map((id) => data.brandMap.get(id)?.name ?? id),
  };
}

export function buildSearchIndexPayload(data: PublishedSiteData): {
  currentAdmissionYear: number;
  years: number[];
  colors: Array<{ slug: string; label: string }>;
  brands: Array<{ id: string; name: string }>;
  materials: string[];
  types: Array<{ slug: string; label: string }>;
  items: SearchIndexEntry[];
} {
  const entries: SearchIndexEntry[] = [];
  const yearSet = new Set<number>([data.site.current_admission_year]);
  const materialSet = new Set<string>();

  for (const item of data.items) {
    const brand = data.brandMap.get(item.brand_id);
    if (!brand) continue;
    for (const ver of item.versions) {
      yearSet.add(ver.admission_year);
      if (ver.material) materialSet.add(ver.material);
      const colorCategories = Array.from(new Set(ver.variants.map((v) => v.color_category)));
      const colorNames = ver.variants.map((v) => v.color_name);
      const firstVariant = ver.variants[0];

      entries.push({
        itemId: item.item_id,
        brandId: brand.brand_id,
        brandName: brand.name,
        name: item.name,
        href:
          ver.admission_year === data.site.current_admission_year
            ? `/item/${brand.slug}/${item.slug}/`
            : `/item/${brand.slug}/${item.slug}/?year=${ver.admission_year}`,
        admissionYear: ver.admission_year,
        priceTaxIn: ver.price_tax_in ?? null,
        weightGram: ver.weight_gram ?? null,
        material: ver.material ?? null,
        type: ver.type ?? null,
        status: ver.status,
        colorCategories,
        colorNames,
        primaryColorHex: firstVariant ? (COLOR_HEX_MAP[firstVariant.color_category] ?? '#a77553') : '#a77553',
        swatches: ver.variants.map((v) => ({
          variantId: v.variant_id,
          colorName: v.color_name,
          hex: COLOR_HEX_MAP[v.color_category] ?? '#b5b2aa',
        })),
      });
    }
  }

  return {
    currentAdmissionYear: data.site.current_admission_year,
    years: Array.from(yearSet).sort((a, b) => b - a),
    colors: data.vocabularies.colors,
    brands: data.brands.map((b) => ({ id: b.brand_id, name: b.name })),
    materials: Array.from(materialSet).sort(),
    types: data.vocabularies.item_types,
    items: entries,
  };
}

export function getRelatedArticles(
  current: ArticleFrontmatter,
  data: PublishedSiteData,
  limit = 4,
): ArticleCardData[] {
  const brandSet = new Set(current.related_brand_ids);
  const itemSet = new Set(current.related_item_ids);
  const tagSet = new Set(current.tags);

  const scored = data.articles
    .filter((a) => a.frontmatter.article_id !== current.article_id)
    .map((a) => {
      const fm = a.frontmatter;
      let score = 0;
      for (const b of fm.related_brand_ids) if (brandSet.has(b)) score += 3;
      for (const i of fm.related_item_ids) if (itemSet.has(i)) score += 4;
      for (const t of fm.tags) if (tagSet.has(t)) score += 2;
      if (fm.category === current.category) score += 1;
      return { article: a, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((s) => toArticleCardData(s.article, data));
}
