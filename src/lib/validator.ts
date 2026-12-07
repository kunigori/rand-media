import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkFrontmatter from 'remark-frontmatter';
import remarkMdx from 'remark-mdx';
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
  seasonalFeaturesSchema,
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
  type MediaScope,
  type SiteConfig,
  type VocabulariesConfig,
} from './schemas';
import { isWithinWindow, parseIsoInstant } from './date';
import { requiresGatedDelivery } from './media';

export const ALLOWED_MDX_COMPONENTS = new Set<string>([
  'Photo',
  'ItemCard',
  'BrandCard',
  'EventCard',
  'SnapGallery',
  'ComparisonTable',
  'CTA',
  'FeatureHero',
  'FeatureIndex',
  'ChapterHeading',
  'FullBleedPhoto',
  'PhotoCollage',
  'InterviewQuote',
  'ProfileCard',
  'FeatureCTA',
]);

export interface ValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  file: string;
  message: string;
}

export interface ValidateContentOptions {
  contentDir: string;
  now?: Date;
  /**
   * Optional set of already-published entity keys (e.g. "article:my-slug", "brand:foo")
   * for which natural media expiration emits a WARNING (runtime fallback + audit ticket)
   * rather than blocking unrelated emergency updates.
   */
  knownPublishedBaselineKeys?: ReadonlySet<string>;
  /**
   * Reject demo-* / fixture-* IDs inside production contentDir (default true).
   */
  strictNoFixtures?: boolean;
}

export interface MdxExtractedRef {
  component: string;
  assetIds: string[];
  itemId?: string;
  brandId?: string;
  eventId?: string;
  year?: number;
  variantId?: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  stats: {
    brands: number;
    items: number;
    events: number;
    articles: number;
    media_rights: number;
    campaigns: number;
    ad_placements: number;
  };
}

function listFiles(dir: string, ext: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFiles(full, ext));
    } else if (entry.name.endsWith(ext)) {
      results.push(full);
    }
  }
  return results.sort();
}

function hasProvenance(obj: {
  source_url?: string | null;
  source_ref?: string | null;
  sources?: unknown[];
  verified_at?: string | null;
  verified_by?: string | null;
}): { hasSource: boolean; hasVerification: boolean } {
  const hasSource = Boolean(
    obj.source_url || obj.source_ref || (Array.isArray(obj.sources) && obj.sources.length > 0),
  );
  const hasVerification = Boolean(obj.verified_at && obj.verified_by);
  return { hasSource, hasVerification };
}

function splitFrontmatter(raw: string): { yamlText: string | null; body: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { yamlText: null, body: raw };
  return { yamlText: match[1] ?? '', body: match[2] ?? '' };
}

interface AstNode {
  type: string;
  name?: string | null;
  url?: string;
  value?: string;
  attributes?: Array<{
    type: string;
    name?: string;
    value?: string | { type: string; value?: string } | null;
  }>;
  children?: AstNode[];
}

function parseStaticExpressionLiteral(expr: string): string | number | string[] | null {
  const trimmed = expr.trim();
  if (/^\d{4}$/.test(trimmed)) {
    return Number(trimmed);
  }
  const strMatch = trimmed.match(/^(['"])([^'"]+)\1$/);
  if (strMatch) {
    return strMatch[2] ?? null;
  }
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return [];
    const parts = inner.split(',').map((s) => s.trim());
    const out: string[] = [];
    for (const part of parts) {
      const m = part.match(/^(['"])([^'"]+)\1$/);
      if (!m || !m[2]) return null;
      out.push(m[2]);
    }
    return out;
  }
  return null;
}

export function inspectMdxBody(
  rawMdx: string,
  relFile: string,
): { issues: ValidationIssue[]; refs: MdxExtractedRef[] } {
  const issues: ValidationIssue[] = [];
  const refs: MdxExtractedRef[] = [];

  let tree: AstNode;
  try {
    tree = unified()
      .use(remarkParse)
      .use(remarkFrontmatter, ['yaml'])
      .use(remarkMdx)
      .parse(rawMdx) as unknown as AstNode;
  } catch (err) {
    issues.push({
      severity: 'error',
      code: 'MDX_PARSE_ERROR',
      file: relFile,
      message: `MDX AST 解析に失敗しました: ${err instanceof Error ? err.message : String(err)}`,
    });
    return { issues, refs };
  }

  const walk = (node: AstNode) => {
    if (node.type === 'html') {
      issues.push({
        severity: 'error',
        code: 'MDX_RAW_HTML_FORBIDDEN',
        file: relFile,
        message: 'MDX 本文での生 HTML タグは禁止されています（許可済みコンポーネントのみ使用可）',
      });
    } else if (node.type === 'image') {
      issues.push({
        severity: 'error',
        code: 'MDX_MARKDOWN_IMAGE_FORBIDDEN',
        file: relFile,
        message: `Markdown 画像記法 (![](${node.url ?? ''})) は禁止されています。<Photo assetId="..." /> を使用してください`,
      });
    } else if (node.type === 'mdxjsEsm') {
      issues.push({
        severity: 'error',
        code: 'MDX_ESM_FORBIDDEN',
        file: relFile,
        message: 'MDX 本文での import / export 文は禁止されています（共通コンポーネント経由で安全に注入されます）',
      });
    } else if (node.type === 'mdxFlowExpression' || node.type === 'mdxTextExpression') {
      issues.push({
        severity: 'error',
        code: 'MDX_DYNAMIC_EXPRESSION_FORBIDDEN',
        file: relFile,
        message: 'MDX 本文での任意の JS 式は禁止されています',
      });
    } else if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
      const tagName = node.name ?? '';
      if (!tagName || !ALLOWED_MDX_COMPONENTS.has(tagName)) {
        issues.push({
          severity: 'error',
          code: 'MDX_UNALLOWED_COMPONENT',
          file: relFile,
          message: `未許可の JSX/HTML 要素 <${tagName || 'fragment'}> が含まれています`,
        });
      } else {
        const extracted: MdxExtractedRef = { component: tagName, assetIds: [] };
        for (const attr of node.attributes ?? []) {
          if (attr.type === 'mdxJsxExpressionAttribute') {
            issues.push({
              severity: 'error',
              code: 'MDX_SPREAD_ATTR_FORBIDDEN',
              file: relFile,
              message: `<${tagName}> でのスプレッド属性 ({...props}) は禁止されています`,
            });
            continue;
          }
          const attrName = attr.name ?? '';
          if (attrName.startsWith('on') || attrName === 'dangerouslySetInnerHTML') {
            issues.push({
              severity: 'error',
              code: 'MDX_UNSAFE_ATTR_FORBIDDEN',
              file: relFile,
              message: `<${tagName}> で危険な属性 ${attrName} が指定されています`,
            });
            continue;
          }

          let val: string | number | string[] | null = null;
          if (typeof attr.value === 'string') {
            val = attr.value;
          } else if (attr.value && typeof attr.value === 'object' && attr.value.type === 'mdxJsxAttributeValueExpression') {
            const parsed = parseStaticExpressionLiteral(attr.value.value ?? '');
            if (parsed === null) {
              issues.push({
                severity: 'error',
                code: 'MDX_NON_LITERAL_PROP',
                file: relFile,
                message: `<${tagName} ${attrName}={...}> にはリテラル値のみ指定できます（動的式は禁止）`,
              });
              continue;
            }
            val = parsed;
          }

          if (attrName === 'assetId' && typeof val === 'string') {
            extracted.assetIds.push(val);
          } else if (attrName === 'assetIds' && Array.isArray(val)) {
            extracted.assetIds.push(...val);
          } else if (attrName === 'itemId' && typeof val === 'string') {
            extracted.itemId = val;
          } else if (attrName === 'brandId' && typeof val === 'string') {
            extracted.brandId = val;
          } else if (attrName === 'eventId' && typeof val === 'string') {
            extracted.eventId = val;
          } else if (attrName === 'year') {
            const n = typeof val === 'number' ? val : typeof val === 'string' && /^\d{4}$/.test(val) ? Number(val) : NaN;
            if (Number.isNaN(n)) {
              issues.push({
                severity: 'error',
                code: 'MDX_INVALID_YEAR_PROP',
                file: relFile,
                message: `<${tagName}> の year 属性は 4 桁整数で指定してください`,
              });
            } else {
              extracted.year = n;
            }
          } else if (attrName === 'variantId' && typeof val === 'string') {
            extracted.variantId = val;
          } else if (attrName === 'src' && typeof val === 'string') {
            issues.push({
              severity: 'error',
              code: 'MDX_DIRECT_SRC_FORBIDDEN',
              file: relFile,
              message: `<${tagName} src="..."> の直接URL指定は禁止されています。assetId を使用してください`,
            });
          }
        }
        refs.push(extracted);
      }
    }

    for (const child of node.children ?? []) {
      walk(child);
    }
  };

  walk(tree);
  return { issues, refs };
}

export function validateContentDirectory(options: ValidateContentOptions): ValidationResult {
  const { contentDir } = options;
  const now = options.now ?? new Date();
  const baselineKeys = options.knownPublishedBaselineKeys ?? new Set<string>();
  const strictNoFixtures = options.strictNoFixtures ?? true;

  const issues: ValidationIssue[] = [];
  const pushError = (code: string, file: string, message: string) =>
    issues.push({ severity: 'error', code, file, message });
  const pushWarning = (code: string, file: string, message: string) =>
    issues.push({ severity: 'warning', code, file, message });

  const rel = (abs: string) => path.relative(contentDir, abs) || path.basename(abs);

  const checkFixtureContamination = (id: string, file: string) => {
    if (strictNoFixtures && /^(demo|fixture)-/i.test(id)) {
      pushError(
        'FIXTURE_CONTAMINATION',
        file,
        `本番コンテンツ領域にテスト用ID (${id}) が混入しています`,
      );
    }
  };

  // 1. Editorial configs
  let siteConfig: SiteConfig | null = null;
  let homepageConfig: HomepageConfig | null = null;
  let vocabularies: VocabulariesConfig | null = null;
  let authorsConfig: AuthorsConfig | null = null;

  const loadEditorial = <T>(
    filename: string,
    schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { issues: Array<{ path: PropertyKey[]; message: string }> } } },
    required: boolean,
  ): T | null => {
    const full = path.join(contentDir, 'editorial', filename);
    const r = `editorial/${filename}`;
    if (!fs.existsSync(full)) {
      if (required) pushError('EDITORIAL_MISSING', r, `必須編集設定ファイルが見つかりません: ${r}`);
      return null;
    }
    try {
      const parsed = YAML.parse(fs.readFileSync(full, 'utf8'));
      const res = schema.safeParse(parsed);
      if (!res.success) {
        for (const i of res.error.issues) {
          pushError('SCHEMA_ERROR', r, `${i.path.join('.')}: ${i.message}`);
        }
        return null;
      }
      return res.data;
    } catch (err) {
      pushError('YAML_PARSE_ERROR', r, String(err));
      return null;
    }
  };

  siteConfig = loadEditorial('site.yaml', siteConfigSchema, true);
  homepageConfig = loadEditorial('homepage.yaml', homepageConfigSchema, true);
  loadEditorial('navigation.yaml', navigationConfigSchema, true);
  loadEditorial('seasonal_features.yaml', seasonalFeaturesSchema, true);
  authorsConfig = loadEditorial('authors.yaml', authorsConfigSchema, true);
  loadEditorial('redirects.yaml', redirectsConfigSchema, true);
  vocabularies = loadEditorial('vocabularies.yaml', vocabulariesConfigSchema, true);

  const validColors = new Set(vocabularies?.colors.map((c) => c.slug) ?? []);
  const validItemTypes = new Set(vocabularies?.item_types.map((t) => t.slug) ?? []);
  const validPrefectures = new Map(vocabularies?.prefectures.map((p) => [p.code, p.slug]) ?? []);
  const validAuthors = new Set(authorsConfig?.authors.map((a) => a.author_id) ?? []);

  // 2. Load & schema-validate all 7 entity collections
  const brands = new Map<string, { data: Brand; file: string }>();
  const brandSlugs = new Set<string>();
  for (const file of listFiles(path.join(contentDir, 'brands'), '.yaml')) {
    const r = rel(file);
    try {
      const parsed = brandSchema.safeParse(YAML.parse(fs.readFileSync(file, 'utf8')));
      if (!parsed.success) {
        for (const i of parsed.error.issues) pushError('SCHEMA_ERROR', r, `${i.path.join('.')}: ${i.message}`);
        continue;
      }
      const b = parsed.data;
      checkFixtureContamination(b.brand_id, r);
      if (brands.has(b.brand_id)) pushError('DUPLICATE_ID', r, `brand_id が重複しています: ${b.brand_id}`);
      if (brandSlugs.has(b.slug)) pushError('DUPLICATE_SLUG', r, `brand slug が重複しています: ${b.slug}`);
      brandSlugs.add(b.slug);
      brands.set(b.brand_id, { data: b, file: r });
    } catch (err) {
      pushError('YAML_PARSE_ERROR', r, String(err));
    }
  }

  const items = new Map<string, { data: Item; file: string }>();
  const itemBrandSlugs = new Set<string>();
  for (const file of listFiles(path.join(contentDir, 'items'), '.yaml')) {
    const r = rel(file);
    try {
      const parsed = itemSchema.safeParse(YAML.parse(fs.readFileSync(file, 'utf8')));
      if (!parsed.success) {
        for (const i of parsed.error.issues) pushError('SCHEMA_ERROR', r, `${i.path.join('.')}: ${i.message}`);
        continue;
      }
      const item = parsed.data;
      checkFixtureContamination(item.item_id, r);
      if (items.has(item.item_id)) pushError('DUPLICATE_ID', r, `item_id が重複しています: ${item.item_id}`);
      const compositeSlug = `${item.brand_id}/${item.slug}`;
      if (itemBrandSlugs.has(compositeSlug)) {
        pushError('DUPLICATE_SLUG', r, `ブランド内で item slug が重複しています: ${compositeSlug}`);
      }
      itemBrandSlugs.add(compositeSlug);

      const seenYears = new Set<number>();
      for (const ver of item.versions) {
        if (seenYears.has(ver.admission_year)) {
          pushError('DUPLICATE_YEAR', r, `admission_year が重複しています: ${ver.admission_year}`);
        }
        seenYears.add(ver.admission_year);

        const seenVariants = new Set<string>();
        for (const v of ver.variants) {
          if (seenVariants.has(v.variant_id)) {
            pushError('DUPLICATE_VARIANT', r, `年度 ${ver.admission_year} 内で variant_id が重複: ${v.variant_id}`);
          }
          seenVariants.add(v.variant_id);
        }
      }

      items.set(item.item_id, { data: item, file: r });
    } catch (err) {
      pushError('YAML_PARSE_ERROR', r, String(err));
    }
  }

  const events = new Map<string, { data: EventEntry; file: string }>();
  for (const file of listFiles(path.join(contentDir, 'events'), '.yaml')) {
    const r = rel(file);
    try {
      const parsed = eventSchema.safeParse(YAML.parse(fs.readFileSync(file, 'utf8')));
      if (!parsed.success) {
        for (const i of parsed.error.issues) pushError('SCHEMA_ERROR', r, `${i.path.join('.')}: ${i.message}`);
        continue;
      }
      const ev = parsed.data;
      checkFixtureContamination(ev.event_id, r);
      if (events.has(ev.event_id)) pushError('DUPLICATE_ID', r, `event_id が重複しています: ${ev.event_id}`);
      events.set(ev.event_id, { data: ev, file: r });
    } catch (err) {
      pushError('YAML_PARSE_ERROR', r, String(err));
    }
  }

  const mediaRights = new Map<string, { data: MediaRight; file: string }>();
  for (const file of listFiles(path.join(contentDir, 'media_rights'), '.yaml')) {
    const r = rel(file);
    try {
      const parsed = mediaRightSchema.safeParse(YAML.parse(fs.readFileSync(file, 'utf8')));
      if (!parsed.success) {
        for (const i of parsed.error.issues) pushError('SCHEMA_ERROR', r, `${i.path.join('.')}: ${i.message}`);
        continue;
      }
      const m = parsed.data;
      checkFixtureContamination(m.asset_id, r);
      if (mediaRights.has(m.asset_id)) pushError('DUPLICATE_ID', r, `asset_id が重複しています: ${m.asset_id}`);
      // Security rule: time-limited or UGC assets must NEVER have public_r2 delivery_mode
      if (requiresGatedDelivery(m) && m.public_variants.some((v) => v.delivery_mode === 'public_r2')) {
        pushError(
          'MEDIA_PUBLIC_LEAK_RISK',
          r,
          `期限付きまたは UGC 素材 (${m.asset_id}) に public_r2 が指定されています。gated_worker のみ許可されます`,
        );
      }
      mediaRights.set(m.asset_id, { data: m, file: r });
    } catch (err) {
      pushError('YAML_PARSE_ERROR', r, String(err));
    }
  }

  const campaigns = new Map<string, { data: Campaign; file: string }>();
  for (const file of listFiles(path.join(contentDir, 'campaigns'), '.yaml')) {
    const r = rel(file);
    try {
      const parsed = campaignSchema.safeParse(YAML.parse(fs.readFileSync(file, 'utf8')));
      if (!parsed.success) {
        for (const i of parsed.error.issues) pushError('SCHEMA_ERROR', r, `${i.path.join('.')}: ${i.message}`);
        continue;
      }
      const c = parsed.data;
      checkFixtureContamination(c.campaign_id, r);
      if (campaigns.has(c.campaign_id)) pushError('DUPLICATE_ID', r, `campaign_id が重複しています: ${c.campaign_id}`);
      campaigns.set(c.campaign_id, { data: c, file: r });
    } catch (err) {
      pushError('YAML_PARSE_ERROR', r, String(err));
    }
  }

  const adPlacements = new Map<string, { data: AdPlacement; file: string }>();
  for (const file of listFiles(path.join(contentDir, 'ad_placements'), '.yaml')) {
    const r = rel(file);
    try {
      const parsed = adPlacementSchema.safeParse(YAML.parse(fs.readFileSync(file, 'utf8')));
      if (!parsed.success) {
        for (const i of parsed.error.issues) pushError('SCHEMA_ERROR', r, `${i.path.join('.')}: ${i.message}`);
        continue;
      }
      const p = parsed.data;
      checkFixtureContamination(p.placement_id, r);
      if (adPlacements.has(p.placement_id)) {
        pushError('DUPLICATE_ID', r, `placement_id が重複しています: ${p.placement_id}`);
      }
      adPlacements.set(p.placement_id, { data: p, file: r });
    } catch (err) {
      pushError('YAML_PARSE_ERROR', r, String(err));
    }
  }

  const articles = new Map<
    string,
    { data: ArticleFrontmatter; file: string; mdxRefs: MdxExtractedRef[] }
  >();
  const articleSlugs = new Set<string>();
  for (const file of listFiles(path.join(contentDir, 'articles'), '.mdx')) {
    const r = rel(file);
    const raw = fs.readFileSync(file, 'utf8');
    const { yamlText } = splitFrontmatter(raw);
    if (yamlText === null) {
      pushError('FRONTMATTER_MISSING', r, 'MDX ファイルに YAML frontmatter がありません');
      continue;
    }
    let fmParsed;
    try {
      fmParsed = articleFrontmatterSchema.safeParse(YAML.parse(yamlText));
    } catch (err) {
      pushError('YAML_PARSE_ERROR', r, String(err));
      continue;
    }
    if (!fmParsed.success) {
      for (const i of fmParsed.error.issues) pushError('SCHEMA_ERROR', r, `${i.path.join('.')}: ${i.message}`);
      continue;
    }
    const art = fmParsed.data;
    checkFixtureContamination(art.article_id, r);
    if (articles.has(art.article_id)) pushError('DUPLICATE_ID', r, `article_id が重複しています: ${art.article_id}`);
    if (articleSlugs.has(art.slug)) pushError('DUPLICATE_SLUG', r, `article slug が重複しています: ${art.slug}`);
    articleSlugs.add(art.slug);

    const mdxCheck = inspectMdxBody(raw, r);
    issues.push(...mdxCheck.issues);
    articles.set(art.article_id, { data: art, file: r, mdxRefs: mdxCheck.refs });
  }

  // Helper: validate a media reference from published content
  const validatePublishedMediaRef = (
    assetId: string,
    requiredScope: MediaScope,
    file: string,
    baselineKey: string,
  ) => {
    const mediaEntry = mediaRights.get(assetId);
    if (!mediaEntry) {
      pushError('BROKEN_MEDIA_REF', file, `存在しない asset_id を参照しています: ${assetId}`);
      return;
    }
    const m = mediaEntry.data;
    if (m.permission_status === 'pending') {
      pushError('MEDIA_NOT_APPROVED', file, `未承認 (pending) の画像を参照しています: ${assetId}`);
      return;
    }
    if (m.permission_status === 'revoked' || m.revoked_at) {
      pushError('MEDIA_REVOKED', file, `撤回済み (revoked) の画像を参照しています: ${assetId}`);
      return;
    }
    if (m.guardian_consent_required && !m.guardian_consent_confirmed) {
      pushError(
        'MEDIA_GUARDIAN_CONSENT_MISSING',
        file,
        `保護者同意未確認の画像を参照しています: ${assetId}`,
      );
      return;
    }
    if (!m.allowed_scope.includes(requiredScope)) {
      pushError(
        'MEDIA_SCOPE_MISMATCH',
        file,
        `画像 (${assetId}) の許諾範囲 [${m.allowed_scope.join(', ')}] に必要スコープ "${requiredScope}" が含まれていません`,
      );
      return;
    }
    const expiredByStatus = m.permission_status === 'expired';
    const outsideTime = !isWithinWindow(now, m.starts_at, m.expires_at);
    if (expiredByStatus || outsideTime) {
      if (baselineKeys.has(baselineKey)) {
        pushWarning(
          'MEDIA_EXPIRED_EXISTING_PUBLISHED',
          file,
          `既公開コンテンツ (${baselineKey}) の参照画像 (${assetId}) が期限切れです。配信ゲートで代替/非表示となります。速やかに差し替えてください`,
        );
      } else {
        pushError(
          'MEDIA_EXPIRED',
          file,
          `期限切れまたは開始前の画像を参照して新規公開できません: ${assetId}`,
        );
      }
    }
  };

  // 3. Cross-entity & publication gate checks
  for (const [brandId, { data: b, file }] of brands) {
    if (b.publication_status !== 'published') continue;
    if (!b.brand_type) pushError('PUBLISH_REQUIRED', file, '公開ブランドには brand_type が必須です');
    if (!b.official_url) pushError('PUBLISH_REQUIRED', file, '公開ブランドには official_url が必須です');
    const prov = hasProvenance(b);
    if (!prov.hasSource) pushError('PROVENANCE_MISSING', file, '公開ブランドには出典 (source_url/source_ref/sources) が必須です');
    if (!prov.hasVerification) pushError('VERIFICATION_MISSING', file, '公開ブランドには verified_at / verified_by が必須です');
    if (b.eyecatch_asset_id) {
      validatePublishedMediaRef(b.eyecatch_asset_id, 'web', file, `brand:${brandId}`);
    }
  }

  for (const [itemId, { data: item, file }] of items) {
    if (!brands.has(item.brand_id)) {
      pushError('BROKEN_BRAND_REF', file, `存在しない brand_id を参照しています: ${item.brand_id}`);
    }
    if (item.successor_item_id && !items.has(item.successor_item_id)) {
      pushError('BROKEN_ITEM_REF', file, `存在しない successor_item_id を参照しています: ${item.successor_item_id}`);
    }
    if (item.publication_status !== 'published') continue;

    if (item.versions.length === 0) {
      pushError('PUBLISH_REQUIRED', file, '公開商品には最低1件の versions が必須です');
    }
    const parentBrand = brands.get(item.brand_id);
    if (parentBrand && parentBrand.data.publication_status !== 'published') {
      pushError('DRAFT_DEPENDENCY', file, `公開商品が未公開ブランド (${item.brand_id}) を参照しています`);
    }

    for (const ver of item.versions) {
      const prov = hasProvenance(ver);
      if (!prov.hasSource) {
        pushError('PROVENANCE_MISSING', file, `年度 ${ver.admission_year} に出典がありません`);
      }
      if (!prov.hasVerification) {
        pushError('VERIFICATION_MISSING', file, `年度 ${ver.admission_year} に verified_at / verified_by がありません`);
      }
      if (ver.type && validItemTypes.size > 0 && !validItemTypes.has(ver.type)) {
        pushError('INVALID_VOCAB', file, `未登録の item type です: ${ver.type}`);
      }
      for (const v of ver.variants) {
        if (validColors.size > 0 && !validColors.has(v.color_category)) {
          pushError('INVALID_VOCAB', file, `未登録の color_category です: ${v.color_category}`);
        }
        if (v.asset_id) {
          validatePublishedMediaRef(v.asset_id, 'web', file, `item:${itemId}`);
        }
      }
    }
  }

  for (const [, { data: ev, file }] of events) {
    const expectedSlug = validPrefectures.get(ev.prefecture_code);
    if (validPrefectures.size > 0 && expectedSlug !== ev.prefecture_slug) {
      pushError(
        'INVALID_PREFECTURE',
        file,
        `都道府県コード (${ev.prefecture_code}) と slug (${ev.prefecture_slug}) が一致しません（正: ${expectedSlug ?? '不明'}）`,
      );
    }
    for (const bid of ev.brand_ids) {
      if (!brands.has(bid)) {
        pushError('BROKEN_BRAND_REF', file, `展示会が存在しない brand_id を参照: ${bid}`);
      }
    }
    if (ev.publication_status !== 'published') continue;
    const prov = hasProvenance(ev);
    if (!prov.hasSource) pushError('PROVENANCE_MISSING', file, '公開展示会には出典が必須です');
    if (!prov.hasVerification) pushError('VERIFICATION_MISSING', file, '公開展示会には verified_at / verified_by が必須です');
  }

  for (const [, { data: c, file }] of campaigns) {
    if (!brands.has(c.sponsor_brand_id)) {
      pushError('BROKEN_BRAND_REF', file, `campaign が存在しない sponsor_brand_id を参照: ${c.sponsor_brand_id}`);
    }
    for (const aid of c.related_article_ids) {
      if (!articles.has(aid)) {
        pushError('BROKEN_ARTICLE_REF', file, `campaign が存在しない related_article_id を参照: ${aid}`);
      }
    }
  }

  for (const [placementId, { data: p, file }] of adPlacements) {
    const camp = campaigns.get(p.campaign_id);
    if (!camp) {
      pushError('BROKEN_CAMPAIGN_REF', file, `ad_placement が存在しない campaign_id を参照: ${p.campaign_id}`);
    } else {
      const pStart = parseIsoInstant(p.start_at).getTime();
      const pEnd = parseIsoInstant(p.end_at).getTime();
      const cStart = parseIsoInstant(camp.data.start_at).getTime();
      const cEnd = parseIsoInstant(camp.data.end_at).getTime();
      if (pStart < cStart || pEnd > cEnd) {
        pushError(
          'AD_WINDOW_EXCEEDS_CAMPAIGN',
          file,
          `ad_placement の期間が親 campaign (${p.campaign_id}) の期間外です`,
        );
      }
    }
    if (p.article_id && !articles.has(p.article_id)) {
      pushError('BROKEN_ARTICLE_REF', file, `ad_placement が存在しない article_id を参照: ${p.article_id}`);
    }
    if (p.status === 'active' && p.creative_asset_id) {
      validatePublishedMediaRef(p.creative_asset_id, 'ad', file, `ad_placement:${placementId}`);
    }
  }

  for (const [articleId, { data: art, file, mdxRefs }] of articles) {
    if (validAuthors.size > 0 && !validAuthors.has(art.author_id)) {
      pushError('BROKEN_AUTHOR_REF', file, `存在しない author_id を参照しています: ${art.author_id}`);
    }
    for (const bid of art.related_brand_ids) {
      if (!brands.has(bid)) pushError('BROKEN_BRAND_REF', file, `存在しない related_brand_id: ${bid}`);
    }
    for (const iid of art.related_item_ids) {
      if (!items.has(iid)) pushError('BROKEN_ITEM_REF', file, `存在しない related_item_id: ${iid}`);
    }

    // PR consistency checks (enforced even in review/published; missing sponsor always invalid when is_pr: true)
    if (art.is_pr) {
      if (!art.sponsor_brand_id) {
        pushError('PR_SPONSOR_MISSING', file, 'PR記事 (is_pr: true) には sponsor_brand_id が必須です');
      } else if (!brands.has(art.sponsor_brand_id)) {
        pushError('BROKEN_BRAND_REF', file, `存在しない sponsor_brand_id: ${art.sponsor_brand_id}`);
      }
      if (!art.campaign_id) {
        pushError('PR_CAMPAIGN_MISSING', file, 'PR記事 (is_pr: true) には campaign_id が必須です');
      } else {
        const camp = campaigns.get(art.campaign_id);
        if (!camp) {
          pushError('BROKEN_CAMPAIGN_REF', file, `存在しない campaign_id: ${art.campaign_id}`);
        } else if (art.sponsor_brand_id && camp.data.sponsor_brand_id !== art.sponsor_brand_id) {
          pushError(
            'PR_SPONSOR_MISMATCH',
            file,
            `記事の sponsor_brand_id (${art.sponsor_brand_id}) と campaign の sponsor_brand_id (${camp.data.sponsor_brand_id}) が不一致です`,
          );
        }
      }
      if (art.publication_status === 'published' && !art.post_campaign_policy) {
        pushError('PR_POLICY_MISSING', file, '公開PR記事には post_campaign_policy が必須です');
      }
    }

    if (art.publication_status !== 'published') continue;

    if (!art.published_at) {
      pushError('PUBLISH_REQUIRED', file, '公開記事には published_at が必須です');
    }
    const prov = hasProvenance(art);
    if (!prov.hasSource) pushError('PROVENANCE_MISSING', file, '公開記事には出典が必須です');
    if (!prov.hasVerification) pushError('VERIFICATION_MISSING', file, '公開記事には verified_at / verified_by が必須です');

    if (art.eyecatch_asset_id) {
      validatePublishedMediaRef(art.eyecatch_asset_id, 'web', file, `article:${articleId}`);
    }

    // Validate all MDX component references extracted from AST
    for (const ref of mdxRefs) {
      for (const aid of ref.assetIds) {
        validatePublishedMediaRef(aid, 'web', file, `article:${articleId}`);
      }
      if (ref.brandId && !brands.has(ref.brandId)) {
        pushError('MDX_BROKEN_BRAND_REF', file, `<${ref.component}> が存在しない brandId (${ref.brandId}) を参照しています`);
      }
      if (ref.eventId && !events.has(ref.eventId)) {
        pushError('MDX_BROKEN_EVENT_REF', file, `<${ref.component}> が存在しない eventId (${ref.eventId}) を参照しています`);
      }
      if (ref.itemId) {
        const targetItem = items.get(ref.itemId);
        if (!targetItem) {
          pushError('MDX_BROKEN_ITEM_REF', file, `<${ref.component}> が存在しない itemId (${ref.itemId}) を参照しています`);
        } else {
          if (targetItem.data.publication_status !== 'published') {
            pushError(
              'DRAFT_DEPENDENCY',
              file,
              `公開記事内の <${ref.component}> が未公開商品 (${ref.itemId}) を参照しています`,
            );
          }
          if ((art.is_pr || art.category === 'voice' || art.category === 'snap') && ref.year === undefined) {
            pushError(
              'MDX_FIXED_YEAR_REQUIRED',
              file,
              `PR/口コミ/スナップ記事の <${ref.component} itemId="${ref.itemId}"> は年度固定 (year) が必須です`,
            );
          }
          const checkYear = ref.year ?? siteConfig?.current_admission_year;
          if (checkYear !== undefined) {
            const ver = targetItem.data.versions.find((v) => v.admission_year === checkYear);
            if (!ver) {
              pushError(
                'MDX_MISSING_ITEM_YEAR',
                file,
                `<${ref.component} itemId="${ref.itemId}" year={${checkYear}}> の該当年度データが存在しません`,
              );
            } else if (ref.variantId && !ver.variants.some((v) => v.variant_id === ref.variantId)) {
              pushError(
                'MDX_MISSING_VARIANT',
                file,
                `<${ref.component} itemId="${ref.itemId}" variantId="${ref.variantId}"> が年度 ${checkYear} に存在しません`,
              );
            }
          }
        }
      }
    }
  }

  // 4. Homepage composition must only reference published articles/items/brands
  if (homepageConfig) {
    const hpFile = 'editorial/homepage.yaml';
    for (const aid of [...homepageConfig.hero_article_ids, ...homepageConfig.editors_pick_article_ids]) {
      const art = articles.get(aid);
      if (!art) {
        pushError('BROKEN_ARTICLE_REF', hpFile, `homepage.yaml が存在しない記事 (${aid}) を参照しています`);
      } else if (art.data.publication_status !== 'published') {
        pushError('DRAFT_LEAK_HOMEPAGE', hpFile, `homepage.yaml が未公開記事 (${aid}) を参照しています`);
      }
    }
    for (const iid of homepageConfig.featured_item_ids) {
      const it = items.get(iid);
      if (!it) {
        pushError('BROKEN_ITEM_REF', hpFile, `homepage.yaml が存在しない商品 (${iid}) を参照しています`);
      } else if (it.data.publication_status !== 'published') {
        pushError('DRAFT_LEAK_HOMEPAGE', hpFile, `homepage.yaml が未公開商品 (${iid}) を参照しています`);
      }
    }
    for (const bid of homepageConfig.featured_brand_ids) {
      const br = brands.get(bid);
      if (!br) {
        pushError('BROKEN_BRAND_REF', hpFile, `homepage.yaml が存在しないブランド (${bid}) を参照しています`);
      } else if (br.data.publication_status !== 'published') {
        pushError('DRAFT_LEAK_HOMEPAGE', hpFile, `homepage.yaml が未公開ブランド (${bid}) を参照しています`);
      }
    }
  }

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      brands: brands.size,
      items: items.size,
      events: events.size,
      articles: articles.size,
      media_rights: mediaRights.size,
      campaigns: campaigns.size,
      ad_placements: adPlacements.size,
    },
  };
}
