import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import {
  brandSchema,
  eventSchema,
  itemSchema,
  type Brand,
  type EventEntry,
  type Item,
} from './schemas';
import { evaluateEventState } from './date';
import { resolveItemVariant, resolveItemVersion } from './content';
import type {
  ArticleCardData,
  BrandCardData,
  EventCardData,
  HeroFeatureData,
  ItemCardData,
  SnapCardData,
} from './ui-types';
import type { PublicReviewDTO } from './d1';

const COLOR_HEX_MAP: Record<string, string> = {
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

const PREF_NAME_MAP: Record<string, string> = {
  '13': '東京都',
  '27': '大阪府',
  '23': '愛知県',
};

/**
 * Load isolated fictional test fixtures from tests/fixtures/content/ strictly for
 * non-production /_preview/ design system verification.
 * NEVER imported into production content routes.
 */
export function loadPreviewDesignFixtures() {
  const fixtureDir = path.resolve(process.cwd(), 'tests/fixtures/content');
  const fixedNow = new Date('2026-12-07T12:00:00+09:00');

  const readYamls = <T>(sub: string, parser: { parse: (v: unknown) => T }): T[] => {
    const dir = path.join(fixtureDir, sub);
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.yaml') && !f.startsWith('.'))
      .sort()
      .map((f) => parser.parse(YAML.parse(fs.readFileSync(path.join(dir, f), 'utf8'))));
  };

  const brands: Brand[] = readYamls('brands', brandSchema);
  const items: Item[] = readYamls('items', itemSchema);
  const events: EventEntry[] = readYamls('events', eventSchema);

  const brandMap = new Map(brands.map((b) => [b.brand_id, b]));

  const heroFeatures: HeroFeatureData[] = [
    {
      id: 'hero-1',
      href: '/_preview/feature/',
      title: 'わたしたちらしい、ランドセルの選び方。',
      subtitle: '親子で見つける、6年間の相棒。',
      issueLabel: 'FEATURE / SPRING 2028',
      placeholderLabel: '親子のランドセル写真 4:5 / 表紙ビジュアル（架空サンプル）',
    },
    {
      id: 'hero-2',
      href: '/_preview/sponsored/',
      title: '6年間を、もっと自分らしく。',
      subtitle: '架空工房Aと考える、素材と背負い心地の話。',
      issueLabel: 'BRAND STORY / TIE-UP',
      placeholderLabel: 'タイアップ特集ビジュアル 4:5（架空サンプル）',
      isPr: true,
      sponsorName: '架空工房A（テスト専用）',
    },
  ];

  const newArticles: ArticleCardData[] = [
    {
      articleId: 'fixture-guide-choosing',
      href: '/_preview/article/',
      title: 'ランドセル選び、何から始める？親子で確認したい3つのこと。',
      category: 'guide',
      dateFormatted: '2026.12.03',
      placeholderLabel: 'ガイド写真 4:3',
    },
    {
      articleId: 'fixture-feature-color',
      href: '/_preview/feature/',
      title: 'キャメルを選んだ親子のラン活ストーリー（サンプル）',
      category: 'feature',
      dateFormatted: '2026.12.02',
      placeholderLabel: '親子写真 4:3',
    },
    {
      articleId: 'fixture-pr-kobo-a',
      href: '/_preview/sponsored/',
      title: '架空工房A ものづくり特集（テスト専用PR記事）',
      category: 'feature',
      dateFormatted: '2026.12.01',
      placeholderLabel: 'タイアップ写真 4:3',
      isPr: true,
      sponsorName: '架空工房A',
    },
    {
      articleId: 'fixture-news-storage',
      href: '/_preview/article/',
      title: '入学前に知っておきたいリビング収納のアイデア（サンプル）',
      category: 'news',
      dateFormatted: '2026.11.29',
      placeholderLabel: '収納写真 4:3',
    },
  ];

  const snaps: SnapCardData[] = [
    {
      id: 'snap-1',
      href: '/_preview/feature/',
      title: '毎日のコーデに馴染むキャメル',
      meta: '2028年入学予定・サンプル',
      placeholderLabel: '親子全身スナップ 3:4',
    },
    {
      id: 'snap-2',
      href: '/_preview/feature/',
      title: '自分で選んだお気に入りの一色',
      meta: '2028年入学予定・サンプル',
      placeholderLabel: '親子全身スナップ 3:4',
    },
    {
      id: 'snap-3',
      href: '/_preview/feature/',
      title: '軽さと背負いやすさで選んだモデル',
      meta: '2027年入学・サンプル',
      placeholderLabel: '通学コーデ 3:4',
    },
    {
      id: 'snap-4',
      href: '/_preview/feature/',
      title: '姉妹でおそろいのシンプルデザイン',
      meta: '2027年入学・サンプル',
      placeholderLabel: 'スナップ 3:4',
    },
  ];

  const itemCards: ItemCardData[] = items.map((item) => {
    const brandName = brandMap.get(item.brand_id)?.name ?? item.brand_id;
    const resolvedVer = resolveItemVersion(item, { currentAdmissionYear: 2028 });
    if (!resolvedVer.ok) {
      return {
        itemId: item.item_id,
        href: '/_preview/items/',
        brandName,
        name: item.name,
        admissionYear: 2028,
        priceTaxIn: null,
        weightGram: null,
        material: null,
        status: 'unknown',
        missingYearNotice: true,
      };
    }
    const ver = resolvedVer.version;
    const firstVariant = ver.variants[0];
    const resolvedFirst = firstVariant ? resolveItemVariant(ver, firstVariant) : null;

    return {
      itemId: item.item_id,
      href: '/_preview/items/',
      brandName,
      name: item.name,
      admissionYear: ver.admission_year,
      priceTaxIn: resolvedFirst ? resolvedFirst.price_tax_in : (ver.price_tax_in ?? null),
      weightGram: resolvedFirst ? resolvedFirst.weight_gram : (ver.weight_gram ?? null),
      material: ver.material ?? null,
      status: ver.status,
      bagPreviewColor: firstVariant ? COLOR_HEX_MAP[firstVariant.color_category] : '#a77553',
      swatches: ver.variants.map((v) => ({
        variantId: v.variant_id,
        colorName: v.color_name,
        hex: COLOR_HEX_MAP[v.color_category] ?? '#b5b2aa',
      })),
    };
  });

  // Add a 4th card demonstrating undisclosed weight/price explicitly
  itemCards.push({
    itemId: 'fixture-undisclosed-demo',
    href: '/_preview/items/',
    brandName: '架空工房A（テスト専用）',
    name: '先行予定グリーン（価格・重量未公表例）',
    admissionYear: 2028,
    priceTaxIn: null,
    weightGram: null,
    material: '牛革',
    status: 'upcoming',
    bagPreviewColor: '#8b9c83',
  });

  const brandCards: BrandCardData[] = brands.map((b) => ({
    brandId: b.brand_id,
    href: '/_preview/items/',
    name: b.name,
    brandTypeLabel: b.brand_type === 'kobo' ? '工房系' : 'メーカー系',
    priceRangeText:
      b.price_min && b.price_max
        ? `¥${b.price_min.toLocaleString('ja-JP')}〜¥${b.price_max.toLocaleString('ja-JP')}`
        : null,
    storyExcerpt: b.story ?? null,
  }));

  const eventCards: EventCardData[] = events.map((ev) => {
    const evalState = evaluateEventState(ev, fixedNow);
    return {
      eventId: ev.event_id,
      href: '/_preview/home/#event-heading',
      title: ev.title,
      prefectureName: PREF_NAME_MAP[ev.prefecture_code] ?? ev.prefecture_slug,
      venueName: ev.venue_name,
      dateText:
        ev.start_date === ev.end_date
          ? ev.start_date.replaceAll('-', '.')
          : `${ev.start_date.replaceAll('-', '.')}〜${ev.end_date.replaceAll('-', '.')}`,
      timeText: ev.start_at && ev.end_at ? '10:00〜17:00' : null,
      lifecycleState: evalState.state,
      reservationRequired: ev.reservation_required ?? null,
      brandNames: ev.brand_ids.map((id) => brandMap.get(id)?.name ?? id),
    };
  });

  const reviews: PublicReviewDTO[] = [
    {
      review_id: 'fixture-rev-approved',
      brand_id: 'fixture-kobo-a',
      item_id: 'fixture-kobo-a-classic',
      admission_year: 2028,
      model_year: 2028,
      rating_overall: 5,
      pros: '背負いやすく、落ち着いたキャメルが毎日の服に馴染みました（テスト用架空データ）。',
      cons: '人工皮革と比べるとやや重めに感じましたが、背負うと安定感がありました。',
      deciding_factor: '子どもが展示会で背負って一目で気に入ったこと',
      reviewer_attribute: '2028年入学予定・保護者（テストサンプル）',
      review_type: 'purchase',
      usage_months: 0,
      is_incentivized: false,
      photo_asset_ids: [],
      approved_at: '2026-12-02T10:00:00+09:00',
    },
  ];

  return {
    heroFeatures,
    newArticles,
    snaps,
    itemCards,
    brandCards,
    eventCards,
    reviews,
  };
}
