import type { EventLifecycleState } from './date';
import type { MediaRight } from './schemas';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export interface TocHeading {
  id: string;
  label: string;
  number?: string;
}

export interface ArticleCardData {
  articleId: string;
  href: string;
  title: string;
  category: 'feature' | 'guide' | 'news' | 'voice' | 'snap';
  dateFormatted: string;
  assetId?: string | null;
  mediaRight?: MediaRight | null;
  placeholderLabel?: string;
  isPr?: boolean;
  sponsorName?: string | null;
}

export interface SnapCardData {
  id: string;
  href: string;
  title: string;
  meta?: string;
  assetId?: string | null;
  mediaRight?: MediaRight | null;
  placeholderLabel?: string;
}

export interface ItemSwatch {
  variantId: string;
  colorName: string;
  hex: string;
}

export interface ItemCardData {
  itemId: string;
  brandId?: string;
  href: string;
  brandName: string;
  name: string;
  admissionYear: number;
  priceTaxIn: number | null;
  weightGram: number | null;
  material: string | null;
  status: 'upcoming' | 'available' | 'sold_out' | 'discontinued' | 'unknown';
  assetId?: string | null;
  mediaRight?: MediaRight | null;
  bagPreviewColor?: string;
  swatches?: ItemSwatch[];
  missingYearNotice?: boolean;
}

export interface BrandCardData {
  brandId: string;
  href: string;
  name: string;
  brandTypeLabel: string;
  priceRangeText?: string | null;
  storyExcerpt?: string | null;
  assetId?: string | null;
  mediaRight?: MediaRight | null;
}

export interface EventCardData {
  eventId: string;
  href: string;
  title: string;
  prefectureName: string;
  venueName: string;
  dateText: string;
  timeText?: string | null;
  lifecycleState: EventLifecycleState;
  reservationRequired?: boolean | null;
  brandNames: string[];
  isPr?: boolean;
}

export interface HeroFeatureData {
  id: string;
  href: string;
  title: string;
  subtitle: string;
  issueLabel: string;
  assetId?: string | null;
  mediaRight?: MediaRight | null;
  placeholderLabel?: string;
  isPr?: boolean;
  sponsorName?: string | null;
}

export type AdSlotId = 'top_primary' | 'article_mid' | 'article_end' | 'event_featured';

export interface ActiveAdData {
  campaignId: string;
  placementId: string;
  sponsorBrandId: string;
  sponsorName: string;
  title: string;
  targetUrl: string;
  format: 'banner' | 'native';
  creativeAssetId?: string | null;
  creativeRight?: MediaRight | null;
}
