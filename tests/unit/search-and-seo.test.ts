import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SEARCH_FILTER,
  filterAndSortItems,
  parseSearchQueryParams,
  serializeSearchQueryParams,
  type SearchIndexEntry,
} from '../../src/lib/search';
import {
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  buildEventJsonLd,
  buildProductJsonLd,
} from '../../src/lib/seo';
import { parseMdxToBlocks } from '../../src/lib/mdx-blocks';
import { resolveActiveContentDir } from '../../src/lib/site-data';
import type { ArticleFrontmatter, Brand, EventEntry, Item } from '../../src/lib/schemas';

const sampleEntries: SearchIndexEntry[] = [
  {
    itemId: 'item-a-classic',
    brandId: 'brand-a',
    brandName: '工房A',
    name: 'クラシック',
    href: '/item/brand-a/classic/',
    admissionYear: 2028,
    priceTaxIn: 69000,
    weightGram: 1290,
    material: '牛革',
    type: 'full-cover',
    status: 'available',
    colorCategories: ['brown', 'black'],
    colorNames: ['キャメル', 'ブラック'],
    primaryColorHex: '#a77553',
    swatches: [],
  },
  {
    itemId: 'item-a-air',
    brandId: 'brand-a',
    brandName: '工房A',
    name: 'エアー',
    href: '/item/brand-a/air/',
    admissionYear: 2028,
    priceTaxIn: 62000,
    weightGram: null, // undisclosed weight
    material: '人工皮革',
    type: 'full-cover',
    status: 'upcoming',
    colorCategories: ['purple'],
    colorNames: ['ラベンダー'],
    primaryColorHex: '#a3a3c2',
    swatches: [],
  },
  {
    itemId: 'item-b-light',
    brandId: 'brand-b',
    brandName: 'メーカーB',
    name: 'ライト',
    href: '/item/brand-b/light/',
    admissionYear: 2028,
    priceTaxIn: 58000,
    weightGram: 1090,
    material: '人工皮革',
    type: 'full-cover',
    status: 'available',
    colorCategories: ['pink', 'blue'],
    colorNames: ['ローズピンク', 'サックスブルー'],
    primaryColorHex: '#be8c91',
    swatches: [],
  },
  {
    itemId: 'item-c-undisclosed',
    brandId: 'brand-c',
    brandName: 'ブランドC',
    name: '先行未公表モデル',
    href: '/item/brand-c/upcoming/',
    admissionYear: 2028,
    priceTaxIn: null, // undisclosed price
    weightGram: null, // undisclosed weight
    material: 'コードバン',
    type: 'half-cover',
    status: 'upcoming',
    colorCategories: [],
    colorNames: [],
    primaryColorHex: '#b5b2aa',
    swatches: [],
  },
];

describe('Search filtering & URL query serialization', () => {
  it('excludes items with undisclosed price or weight when those filters are active', () => {
    const under60k = filterAndSortItems(sampleEntries, {
      ...DEFAULT_SEARCH_FILTER,
      year: 2028,
      price: 'under-60000',
    });
    expect(under60k.map((i) => i.itemId)).toEqual(['item-b-light']);

    const band60to75k = filterAndSortItems(sampleEntries, {
      ...DEFAULT_SEARCH_FILTER,
      year: 2028,
      price: '60000-75000',
    });
    expect(band60to75k.map((i) => i.itemId)).toEqual(['item-a-air', 'item-a-classic']);
    expect(band60to75k.some((i) => i.itemId === 'item-c-undisclosed')).toBe(false);

    const under1300g = filterAndSortItems(sampleEntries, {
      ...DEFAULT_SEARCH_FILTER,
      year: 2028,
      weight: 'under-1300',
    });
    // item-a-air (weight: null) and item-c-undisclosed (weight: null) MUST be excluded
    expect(under1300g.map((i) => i.itemId)).toEqual(['item-a-classic', 'item-b-light']);
  });

  it('filters by color, brand, material, type, and keyword accurately', () => {
    const byColor = filterAndSortItems(sampleEntries, {
      ...DEFAULT_SEARCH_FILTER,
      color: 'brown',
    });
    expect(byColor.map((i) => i.itemId)).toEqual(['item-a-classic']);

    const byKeyword = filterAndSortItems(sampleEntries, {
      ...DEFAULT_SEARCH_FILTER,
      q: 'ローズピンク',
    });
    expect(byKeyword.map((i) => i.itemId)).toEqual(['item-b-light']);

    const byType = filterAndSortItems(sampleEntries, {
      ...DEFAULT_SEARCH_FILTER,
      type: 'half-cover',
    });
    expect(byType.map((i) => i.itemId)).toEqual(['item-c-undisclosed']);
  });

  it('sorts neutrally by default and puts null price/weight last when sorting numerically', () => {
    const neutral = filterAndSortItems(sampleEntries, DEFAULT_SEARCH_FILTER);
    expect(neutral.map((i) => i.itemId)).toEqual([
      'item-a-air',
      'item-a-classic',
      'item-b-light',
      'item-c-undisclosed',
    ]);

    const priceAsc = filterAndSortItems(sampleEntries, {
      ...DEFAULT_SEARCH_FILTER,
      sort: 'price-asc',
    });
    expect(priceAsc.map((i) => i.itemId)).toEqual([
      'item-b-light',
      'item-a-air',
      'item-a-classic',
      'item-c-undisclosed',
    ]);

    const weightAsc = filterAndSortItems(sampleEntries, {
      ...DEFAULT_SEARCH_FILTER,
      sort: 'weight-asc',
    });
    expect(weightAsc.slice(0, 2).map((i) => i.itemId)).toEqual(['item-b-light', 'item-a-classic']);
  });

  it('round-trips URL query parameters cleanly', () => {
    const qs = serializeSearchQueryParams(
      {
        year: 2027,
        color: 'brown',
        price: 'under-60000',
        weight: 'under-1200',
        brand: 'brand-a',
        material: '牛革',
        type: 'full-cover',
        q: 'キャメル',
        sort: 'price-asc',
      },
      2028,
    );
    const parsed = parseSearchQueryParams(new URLSearchParams(qs), 2028);
    expect(parsed).toEqual({
      year: 2027,
      color: 'brown',
      price: 'under-60000',
      weight: 'under-1200',
      brand: 'brand-a',
      material: '牛革',
      type: 'full-cover',
      q: 'キャメル',
      sort: 'price-asc',
    });

    const allYearQs = serializeSearchQueryParams({ ...DEFAULT_SEARCH_FILTER, year: null }, 2028);
    expect(allYearQs).toBe('?year=all');
    expect(parseSearchQueryParams(new URLSearchParams(allYearQs), 2028).year).toBeNull();
  });
});

describe('Structured data (JSON-LD) builders', () => {
  it('builds BreadcrumbList and Article JSON-LD', () => {
    const bc = buildBreadcrumbJsonLd(
      [{ label: 'TOP', href: '/' }, { label: '特集', href: '/feature/' }, { label: '記事タイトル' }],
      'https://rand.example.invalid',
    );
    expect(bc['@type']).toBe('BreadcrumbList');
    expect((bc.itemListElement as Array<Record<string, unknown>>)[0]?.item).toBe(
      'https://rand.example.invalid/',
    );

    const article: ArticleFrontmatter = {
      article_id: 'art-1',
      slug: 'art-1',
      publication_status: 'published',
      category: 'guide',
      layout: 'article',
      title: '選び方ガイド',
      description: 'テスト説明',
      is_pr: false,
      author_id: 'rand-editorial',
      published_at: '2026-12-01T10:00:00+09:00',
      updated_at: '2026-12-02T10:00:00+09:00',
      related_brand_ids: [],
      related_item_ids: [],
      tags: [],
    };
    const artLd = buildArticleJsonLd({
      article,
      url: 'https://rand.example.invalid/guide/art-1/',
      authorName: 'rand. 編集部',
      siteUrl: 'https://rand.example.invalid',
    });
    expect(artLd['@type']).toBe('Article');
    expect(artLd.headline).toBe('選び方ガイド');
  });

  it('omits Product offers when price_tax_in is null (never fabricates price or rating)', () => {
    const brand: Brand = {
      brand_id: 'b1',
      slug: 'b1',
      name: 'テストブランド',
      publication_status: 'published',
      brand_type: 'kobo',
      is_partner: false,
    };
    const item: Item = {
      item_id: 'i1',
      brand_id: 'b1',
      slug: 'i1',
      name: '未公表モデル',
      publication_status: 'published',
      versions: [
        {
          admission_year: 2028,
          price_tax_in: null,
          weight_gram: null,
          status: 'upcoming',
          variants: [{ variant_id: 'v1', color_category: 'brown', color_name: 'キャメル' }],
        },
      ],
    };

    const ld = buildProductJsonLd({
      item,
      brand,
      version: item.versions[0]!,
      url: 'https://rand.example.invalid/item/b1/i1/',
    });
    expect(ld['@type']).toBe('Product');
    expect(ld.offers).toBeUndefined();
    expect(ld.aggregateRating).toBeUndefined();
  });

  it('preserves date-only Event dates and maps cancelled status accurately', () => {
    const event: EventEntry = {
      event_id: 'ev-1',
      title: '東京展示会',
      publication_status: 'published',
      admission_year: 2028,
      prefecture_code: '13',
      prefecture_slug: 'tokyo',
      venue_name: 'テスト会場',
      start_date: '2027-03-20',
      end_date: '2027-03-21',
      start_at: null,
      end_at: null,
      status: 'cancelled',
      brand_ids: ['b1'],
    };

    const ld = buildEventJsonLd({
      event,
      prefectureName: '東京都',
      brandNames: ['テストブランド'],
      url: 'https://rand.example.invalid/event/detail/ev-1/',
    });
    expect(ld['@type']).toBe('Event');
    expect(ld.startDate).toBe('2027-03-20');
    expect(ld.endDate).toBe('2027-03-21');
    expect(ld.eventStatus).toBe('https://schema.org/EventCancelled');
  });
});

describe('MDX block parser & production fixture isolation guard', () => {
  const prevSiteEnv = process.env.PUBLIC_SITE_ENV;
  const prevUseFixtures = process.env.USE_TEST_FIXTURES;

  afterEach(() => {
    if (prevSiteEnv === undefined) delete process.env.PUBLIC_SITE_ENV;
    else process.env.PUBLIC_SITE_ENV = prevSiteEnv;
    if (prevUseFixtures === undefined) delete process.env.USE_TEST_FIXTURES;
    else process.env.USE_TEST_FIXTURES = prevUseFixtures;
  });

  it('ALWAYS forces src/content in production even if USE_TEST_FIXTURES=1 is passed', () => {
    process.env.PUBLIC_SITE_ENV = 'production';
    process.env.USE_TEST_FIXTURES = '1';
    expect(resolveActiveContentDir()).toBe(path.resolve(process.cwd(), 'src/content'));
  });

  it('allows tests/fixtures/content only in non-production when USE_TEST_FIXTURES=1', () => {
    process.env.PUBLIC_SITE_ENV = 'preview';
    process.env.USE_TEST_FIXTURES = '1';
    expect(resolveActiveContentDir()).toBe(path.resolve(process.cwd(), 'tests/fixtures/content'));
  });

  it('parses whitelisted MDX blocks and extracts TOC headings', () => {
    const mdx = `
## 選び方のポイント

本文テキストです。

<ItemCard itemId="fixture-kobo-a-classic" year={2028} variantId="camel" />

<CTA brandId="fixture-kobo-a" type="official" />
`;
    const { blocks, headings } = parseMdxToBlocks(mdx);
    expect(headings).toHaveLength(1);
    expect(headings[0]?.label).toBe('選び方のポイント');
    const itemCard = blocks.find((b) => b.type === 'component' && b.name === 'ItemCard');
    expect(itemCard?.type).toBe('component');
    if (itemCard?.type === 'component') {
      expect(itemCard.props.itemId).toBe('fixture-kobo-a-classic');
      expect(itemCard.props.year).toBe(2028);
      expect(itemCard.props.variantId).toBe('camel');
    }
    expect(blocks.some((b) => b.type === 'component' && b.name === 'CTA')).toBe(true);
  });
});
