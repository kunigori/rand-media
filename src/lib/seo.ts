import type { BreadcrumbItem } from '@/lib/ui-types';
import type { ArticleFrontmatter, Brand, EventEntry, Item, ItemVersion } from './schemas';
import { getEffectiveEventBounds } from './date';

export function buildBreadcrumbJsonLd(
  items: BreadcrumbItem[],
  siteUrl: string,
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.label,
      ...(item.href ? { item: new URL(item.href, siteUrl).toString() } : {}),
    })),
  };
}

export function buildArticleJsonLd(params: {
  article: ArticleFrontmatter;
  url: string;
  authorName: string;
  siteUrl: string;
  imageUrl?: string | null;
}): Record<string, unknown> {
  const { article, url, authorName, siteUrl, imageUrl } = params;
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.description,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
    },
    ...(article.published_at ? { datePublished: article.published_at } : {}),
    ...(article.updated_at ? { dateModified: article.updated_at } : {}),
    author: {
      '@type': 'Organization',
      name: authorName,
      url: siteUrl,
    },
    publisher: {
      '@type': 'Organization',
      name: 'rand.',
      url: siteUrl,
    },
    ...(imageUrl ? { image: [imageUrl] } : {}),
  };
}

/**
 * Product JSON-LD:
 * MASTER_SPEC §10: Never fabricate prices, offers, or AggregateRating.
 * Only emit Offer when an actual verified price_tax_in exists.
 */
export function buildProductJsonLd(params: {
  item: Item;
  brand: Brand;
  version: ItemVersion;
  url: string;
  imageUrl?: string | null;
}): Record<string, unknown> {
  const { item, brand, version, url, imageUrl } = params;
  const availabilityMap: Record<ItemVersion['status'], string> = {
    available: 'https://schema.org/InStock',
    upcoming: 'https://schema.org/PreOrder',
    sold_out: 'https://schema.org/SoldOut',
    discontinued: 'https://schema.org/Discontinued',
    unknown: 'https://schema.org/InStock',
  };

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: `${brand.name} ${item.name}（${version.admission_year}年度）`,
    brand: {
      '@type': 'Brand',
      name: brand.name,
    },
    sku: `${item.item_id}-${version.admission_year}`,
    url,
    ...(version.material ? { material: version.material } : {}),
    ...(imageUrl ? { image: [imageUrl] } : {}),
  };

  if (version.price_tax_in !== null && version.price_tax_in !== undefined) {
    jsonLd.offers = {
      '@type': 'Offer',
      priceCurrency: 'JPY',
      price: version.price_tax_in,
      availability: availabilityMap[version.status],
      url: version.official_url ?? url,
    };
  }

  return jsonLd;
}

/**
 * Event JSON-LD:
 * Only emits time-precision when start_at/end_at exist (never fabricates 18:00).
 */
export function buildEventJsonLd(params: {
  event: EventEntry;
  prefectureName: string;
  brandNames: string[];
  url: string;
}): Record<string, unknown> {
  const { event, prefectureName, brandNames, url } = params;
  const statusMap: Record<EventEntry['status'], string> = {
    scheduled: 'https://schema.org/EventScheduled',
    postponed: 'https://schema.org/EventPostponed',
    cancelled: 'https://schema.org/EventCancelled',
    completed: 'https://schema.org/EventScheduled',
  };

  const bounds = getEffectiveEventBounds(event);
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: event.title,
    startDate: event.start_at ?? event.start_date,
    endDate: event.end_at ?? event.end_date,
    eventStatus: statusMap[event.status],
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: {
      '@type': 'Place',
      name: event.venue_name,
      address: {
        '@type': 'PostalAddress',
        addressRegion: prefectureName,
        ...(event.address ? { streetAddress: event.address } : {}),
        addressCountry: 'JP',
      },
    },
    ...(brandNames.length > 0
      ? {
          organizer: brandNames.map((name) => ({
            '@type': 'Organization',
            name,
          })),
        }
      : {}),
    url,
    ...(bounds ? {} : {}),
  };
}
