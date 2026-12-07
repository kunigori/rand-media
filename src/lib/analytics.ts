import type { SiteEnv } from './env';

export interface AnalyticsEventMap {
  view_brand: {
    brand_id: string;
  };
  view_item: {
    brand_id: string;
    item_id: string;
    admission_year: number;
  };
  view_event: {
    event_id: string;
    prefecture_code: string;
    admission_year?: number;
  };
  select_item: {
    brand_id: string;
    item_id: string;
    admission_year: number;
    list_name: string;
  };
  filter_item: {
    admission_year: number | 'all';
    /** Comma-separated active filter key names only (e.g. "color,weight"). NEVER raw user query text. */
    filter_keys: string;
  };
  view_sponsored: {
    article_id: string;
    sponsor_brand_id: string;
    campaign_id: string;
  };
  view_ad: {
    campaign_id: string;
    placement_id: string;
    slot_name: string;
    sponsor_brand_id: string;
    creative_asset_id?: string;
  };
  click_ad: {
    campaign_id: string;
    placement_id: string;
    slot_name: string;
    sponsor_brand_id: string;
    viewed_before_click: boolean;
  };
  click_outbound: {
    outbound_type: 'official' | 'catalog' | 'event_reservation' | 'other';
    brand_id: string;
    item_id?: string;
    event_id?: string;
    campaign_id?: string;
  };
  article_scroll: {
    article_id: string;
    category: string;
    scroll_depth: 25 | 50 | 75 | 90;
  };
  click_line: {
    placement_location: string;
  };
}

export type AnalyticsEventName = keyof AnalyticsEventMap;

export type AnalyticsConsentState = 'granted' | 'denied';

export interface RecordedAnalyticsEvent<K extends AnalyticsEventName = AnalyticsEventName> {
  name: K;
  params: AnalyticsEventMap[K];
  sentToGa4: boolean;
  blockedReason?: 'non_production_env' | 'missing_measurement_id' | 'consent_denied' | 'duplicate' | 'pii_rejected';
  timestampIso: string;
}

const ALLOWED_KEYS: Record<AnalyticsEventName, ReadonlySet<string>> = {
  view_brand: new Set(['brand_id']),
  view_item: new Set(['brand_id', 'item_id', 'admission_year']),
  view_event: new Set(['event_id', 'prefecture_code', 'admission_year']),
  select_item: new Set(['brand_id', 'item_id', 'admission_year', 'list_name']),
  filter_item: new Set(['admission_year', 'filter_keys']),
  view_sponsored: new Set(['article_id', 'sponsor_brand_id', 'campaign_id']),
  view_ad: new Set(['campaign_id', 'placement_id', 'slot_name', 'sponsor_brand_id', 'creative_asset_id']),
  click_ad: new Set([
    'campaign_id',
    'placement_id',
    'slot_name',
    'sponsor_brand_id',
    'viewed_before_click',
  ]),
  click_outbound: new Set(['outbound_type', 'brand_id', 'item_id', 'event_id', 'campaign_id']),
  article_scroll: new Set(['article_id', 'category', 'scroll_depth']),
  click_line: new Set(['placement_location']),
};

const PII_PATTERNS: RegExp[] = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i, // email
  /\b0\d{1,4}-\d{2,4}-\d{3,4}\b/, // Japanese landline/mobile with hyphen
  /\b0[789]0\d{8}\b/, // Japanese mobile digits
  /(?:email|mail|tel|phone|address|password|token)=/i, // sensitive query fragments
];

export const ANALYTICS_CONSENT_STORAGE_KEY = 'rand_analytics_consent';

export function containsSuspectedPii(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  return PII_PATTERNS.some((re) => re.test(value));
}

/**
 * Strip any unknown keys and reject suspected PII values.
 */
export function sanitizeEventParams<K extends AnalyticsEventName>(
  name: K,
  params: AnalyticsEventMap[K],
): { ok: true; sanitized: AnalyticsEventMap[K] } | { ok: false } {
  const allow = ALLOWED_KEYS[name];
  const out: Record<string, string | number | boolean> = {};

  for (const [k, v] of Object.entries(params as Record<string, unknown>)) {
    if (!allow.has(k)) continue;
    if (v === undefined || v === null || v === '') continue;
    if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') continue;
    if (containsSuspectedPii(v)) {
      return { ok: false };
    }
    out[k] = v;
  }

  return { ok: true, sanitized: out as AnalyticsEventMap[K] };
}

export function getDedupeKey<K extends AnalyticsEventName>(
  name: K,
  params: AnalyticsEventMap[K],
): string | null {
  switch (name) {
    case 'view_brand':
      return `view_brand:${(params as AnalyticsEventMap['view_brand']).brand_id}`;
    case 'view_item': {
      const p = params as AnalyticsEventMap['view_item'];
      return `view_item:${p.item_id}:${p.admission_year}`;
    }
    case 'view_event':
      return `view_event:${(params as AnalyticsEventMap['view_event']).event_id}`;
    case 'view_sponsored':
      return `view_sponsored:${(params as AnalyticsEventMap['view_sponsored']).article_id}`;
    case 'view_ad': {
      const p = params as AnalyticsEventMap['view_ad'];
      return `view_ad:${p.placement_id}:${p.creative_asset_id ?? 'none'}`;
    }
    case 'article_scroll': {
      const p = params as AnalyticsEventMap['article_scroll'];
      return `article_scroll:${p.article_id}:${p.scroll_depth}`;
    }
    default:
      return null;
  }
}

export interface AnalyticsClientOptions {
  siteEnv: SiteEnv;
  measurementId: string | null;
  getConsent: () => AnalyticsConsentState;
  sendGtag?: (command: 'event', eventName: string, params: Record<string, unknown>) => void;
  onRecord?: (record: RecordedAnalyticsEvent) => void;
}

export interface AnalyticsClient {
  track<K extends AnalyticsEventName>(
    name: K,
    params: AnalyticsEventMap[K],
  ): RecordedAnalyticsEvent<K>;
  hasViewedAd(placementId: string, creativeAssetId?: string): boolean;
  resetSessionForTests(): void;
}

/**
 * Create a typed, deduplicating, PII-guarded GA4 analytics client.
 * - Strictly blocks GA4 dispatch in local/preview/test environments or when consent is denied.
 * - Never logs or dispatches PII.
 */
export function createAnalyticsClient(options: AnalyticsClientOptions): AnalyticsClient {
  const seenKeys = new Set<string>();

  return {
    track<K extends AnalyticsEventName>(
      name: K,
      params: AnalyticsEventMap[K],
    ): RecordedAnalyticsEvent<K> {
      const nowIso = new Date().toISOString();
      const sanitizedRes = sanitizeEventParams(name, params);

      if (!sanitizedRes.ok) {
        const rec: RecordedAnalyticsEvent<K> = {
          name,
          params,
          sentToGa4: false,
          blockedReason: 'pii_rejected',
          timestampIso: nowIso,
        };
        return rec;
      }

      const dedupeKey = getDedupeKey(name, sanitizedRes.sanitized);
      if (dedupeKey && seenKeys.has(dedupeKey)) {
        return {
          name,
          params: sanitizedRes.sanitized,
          sentToGa4: false,
          blockedReason: 'duplicate',
          timestampIso: nowIso,
        };
      }
      if (dedupeKey) {
        seenKeys.add(dedupeKey);
      }

      let blockedReason: RecordedAnalyticsEvent['blockedReason'];
      let sentToGa4 = false;

      if (options.siteEnv !== 'production') {
        blockedReason = 'non_production_env';
      } else if (!options.measurementId) {
        blockedReason = 'missing_measurement_id';
      } else if (options.getConsent() !== 'granted') {
        blockedReason = 'consent_denied';
      } else {
        if (options.sendGtag) {
          options.sendGtag('event', name, sanitizedRes.sanitized as Record<string, unknown>);
          sentToGa4 = true;
        }
      }

      const record: RecordedAnalyticsEvent<K> = {
        name,
        params: sanitizedRes.sanitized,
        sentToGa4,
        ...(blockedReason ? { blockedReason } : {}),
        timestampIso: nowIso,
      };
      options.onRecord?.(record);
      return record;
    },

    hasViewedAd(placementId: string, creativeAssetId?: string): boolean {
      return seenKeys.has(`view_ad:${placementId}:${creativeAssetId ?? 'none'}`);
    },

    resetSessionForTests(): void {
      seenKeys.clear();
    },
  };
}
