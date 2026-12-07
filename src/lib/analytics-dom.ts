import {
  ANALYTICS_CONSENT_STORAGE_KEY,
  createAnalyticsClient,
  type AnalyticsClient,
  type AnalyticsConsentState,
  type RecordedAnalyticsEvent,
} from './analytics';
import type { SiteEnv } from './env';

declare global {
  interface Window {
    gtag?: (command: 'event', eventName: string, params: Record<string, unknown>) => void;
    __randAnalyticsLog?: RecordedAnalyticsEvent[];
    __randAnalyticsClient?: AnalyticsClient;
  }
}

export function readBrowserConsent(): AnalyticsConsentState {
  try {
    const stored = window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY);
    if (stored === 'denied') return 'denied';
    if (stored === 'granted') return 'granted';
  } catch {
    // Ignore storage access errors
  }
  if (typeof navigator !== 'undefined' && navigator.doNotTrack === '1') {
    return 'denied';
  }
  return 'granted';
}

export function setBrowserConsent(state: AnalyticsConsentState): void {
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, state);
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Boot lightweight DOM analytics hooks across all pages.
 * - Never sends network requests to GA4 outside production or when consent is denied.
 * - Observes active ad slots (including dynamically hydrated Server Islands) for 50% / 1000ms viewability.
 */
export function bootAnalyticsDom(config: { siteEnv: SiteEnv; measurementId: string | null }): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  if (config.siteEnv !== 'production') {
    window.__randAnalyticsLog = window.__randAnalyticsLog ?? [];
  }

  const client = createAnalyticsClient({
    siteEnv: config.siteEnv,
    measurementId: config.measurementId,
    getConsent: readBrowserConsent,
    sendGtag: (cmd, name, params) => {
      if (typeof window.gtag === 'function') {
        window.gtag(cmd, name, params);
      }
    },
    onRecord: (record) => {
      if (config.siteEnv !== 'production' && window.__randAnalyticsLog) {
        window.__randAnalyticsLog.push(record);
      }
    },
  });

  window.__randAnalyticsClient = client;

  // 1. Page-level views
  const brandEl = document.querySelector<HTMLElement>('[data-view-brand]');
  if (brandEl?.dataset.viewBrand) {
    client.track('view_brand', { brand_id: brandEl.dataset.viewBrand });
  }

  const productEl = document.querySelector<HTMLElement>('[data-product-root]');
  if (productEl?.dataset.itemId && productEl.dataset.brandId) {
    const activeYearBtn = productEl.querySelector<HTMLButtonElement>(
      '[data-year-btn][aria-pressed="true"]',
    );
    const yr = Number(activeYearBtn?.dataset.yearBtn);
    if (yr) {
      client.track('view_item', {
        brand_id: productEl.dataset.brandId,
        item_id: productEl.dataset.itemId,
        admission_year: yr,
      });
    }
  }

  const eventEl = document.querySelector<HTMLElement>('[data-view-event]');
  if (eventEl?.dataset.viewEvent && eventEl.dataset.eventPrefecture) {
    const yrRaw = eventEl.dataset.eventYear;
    client.track('view_event', {
      event_id: eventEl.dataset.viewEvent,
      prefecture_code: eventEl.dataset.eventPrefecture,
      ...(yrRaw && /^\d{4}$/.test(yrRaw) ? { admission_year: Number(yrRaw) } : {}),
    });
  }

  const sponsoredEl = document.querySelector<HTMLElement>('[data-sponsored-article]');
  if (
    sponsoredEl?.dataset.articleId &&
    sponsoredEl.dataset.sponsorBrandId &&
    sponsoredEl.dataset.campaignId
  ) {
    client.track('view_sponsored', {
      article_id: sponsoredEl.dataset.articleId,
      sponsor_brand_id: sponsoredEl.dataset.sponsorBrandId,
      campaign_id: sponsoredEl.dataset.campaignId,
    });
  }

  // 2. Custom events from product year switcher & search filter
  window.addEventListener('rand:view-item', (ev) => {
    const detail = (ev as CustomEvent<{ brandId: string; itemId: string; admissionYear: number }>)
      .detail;
    if (detail?.brandId && detail.itemId && detail.admissionYear) {
      client.track('view_item', {
        brand_id: detail.brandId,
        item_id: detail.itemId,
        admission_year: detail.admissionYear,
      });
    }
  });

  window.addEventListener('rand:filter-item', (ev) => {
    const detail = (
      ev as CustomEvent<{ admissionYear: number | 'all'; filterKeys: string[] }>
    ).detail;
    if (detail && Array.isArray(detail.filterKeys) && detail.filterKeys.length > 0) {
      client.track('filter_item', {
        admission_year: detail.admissionYear,
        filter_keys: [...new Set(detail.filterKeys)].sort().join(','),
      });
    }
  });

  // 3. Delegated click listeners (select_item, click_outbound, click_ad, click_line)
  document.addEventListener('click', (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;

    const adLink = target.closest<HTMLAnchorElement>('[data-ad-link]');
    if (adLink) {
      const slotEl = adLink.closest<HTMLElement>('[data-ad-slot][data-ad-state="active"]');
      if (
        slotEl?.dataset.campaignId &&
        slotEl.dataset.placementId &&
        slotEl.dataset.adSlot &&
        slotEl.dataset.sponsorBrandId
      ) {
        const viewed = client.hasViewedAd(
          slotEl.dataset.placementId,
          slotEl.dataset.creativeAssetId,
        );
        client.track('click_ad', {
          campaign_id: slotEl.dataset.campaignId,
          placement_id: slotEl.dataset.placementId,
          slot_name: slotEl.dataset.adSlot,
          sponsor_brand_id: slotEl.dataset.sponsorBrandId,
          viewed_before_click: viewed,
        });
      }
      return;
    }

    const outboundEl = target.closest<HTMLElement>('[data-outbound-type]');
    if (outboundEl?.dataset.outboundType && outboundEl.dataset.brandId) {
      const ot = outboundEl.dataset.outboundType;
      const validType =
        ot === 'official' || ot === 'catalog' || ot === 'event_reservation' ? ot : 'other';
      client.track('click_outbound', {
        outbound_type: validType,
        brand_id: outboundEl.dataset.brandId,
        ...(outboundEl.dataset.itemId ? { item_id: outboundEl.dataset.itemId } : {}),
        ...(outboundEl.dataset.eventId ? { event_id: outboundEl.dataset.eventId } : {}),
        ...(outboundEl.dataset.campaignId ? { campaign_id: outboundEl.dataset.campaignId } : {}),
      });
      return;
    }

    const itemCardLink = target.closest<HTMLElement>('[data-select-item]');
    if (itemCardLink?.dataset.itemId && itemCardLink.dataset.admissionYear) {
      client.track('select_item', {
        brand_id: itemCardLink.dataset.brandId || 'unknown',
        item_id: itemCardLink.dataset.itemId,
        admission_year: Number(itemCardLink.dataset.admissionYear),
        list_name: itemCardLink.dataset.listName || 'item_list',
      });
      return;
    }

    const lineLink = target.closest<HTMLElement>('[data-line-placement]');
    if (lineLink?.dataset.linePlacement) {
      client.track('click_line', {
        placement_location: lineLink.dataset.linePlacement,
      });
    }
  });

  // 4. Ad viewability observer (>= 50% visible continuously for >= 1000ms)
  // Uses MutationObserver so Server Islands hydrated after initial paint are observed immediately.
  if (typeof IntersectionObserver !== 'undefined') {
    const timers = new WeakMap<Element, number>();
    const observed = new WeakSet<Element>();

    const clearTimer = (el: Element) => {
      const existing = timers.get(el);
      if (existing !== undefined) {
        window.clearTimeout(existing);
        timers.delete(el);
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (
            entry.isIntersecting &&
            entry.intersectionRatio >= 0.5 &&
            document.visibilityState === 'visible'
          ) {
            if (!timers.has(el)) {
              const id = window.setTimeout(() => {
                timers.delete(el);
                if (
                  document.visibilityState === 'visible' &&
                  el.dataset.campaignId &&
                  el.dataset.placementId &&
                  el.dataset.adSlot &&
                  el.dataset.sponsorBrandId
                ) {
                  client.track('view_ad', {
                    campaign_id: el.dataset.campaignId,
                    placement_id: el.dataset.placementId,
                    slot_name: el.dataset.adSlot,
                    sponsor_brand_id: el.dataset.sponsorBrandId,
                    ...(el.dataset.creativeAssetId
                      ? { creative_asset_id: el.dataset.creativeAssetId }
                      : {}),
                  });
                }
              }, 1000);
              timers.set(el, id);
            }
          } else {
            clearTimer(el);
          }
        }
      },
      { threshold: [0, 0.5, 1] },
    );

    const scanAds = () => {
      document.querySelectorAll<HTMLElement>('[data-ad-slot][data-ad-state="active"]').forEach((el) => {
        if (!observed.has(el)) {
          observed.add(el);
          io.observe(el);
        }
      });
    };

    scanAds();
    if (typeof MutationObserver !== 'undefined') {
      const mo = new MutationObserver(scanAds);
      mo.observe(document.body, { childList: true, subtree: true });
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') {
        document
          .querySelectorAll<HTMLElement>('[data-ad-slot][data-ad-state="active"]')
          .forEach(clearTimer);
      }
    });
  }

  // 5. Article scroll depth tracker (25 / 50 / 75 / 90%)
  const articleEl = document.querySelector<HTMLElement>('[data-article-root]');
  if (articleEl?.dataset.articleId && articleEl.dataset.articleCategory) {
    const articleId = articleEl.dataset.articleId;
    const category = articleEl.dataset.articleCategory;
    const thresholds: Array<25 | 50 | 75 | 90> = [25, 50, 75, 90];

    const checkScroll = () => {
      const rect = articleEl.getBoundingClientRect();
      const total = Math.max(1, articleEl.scrollHeight);
      const reached = Math.min(total, window.innerHeight - rect.top);
      const pct = Math.round((reached / total) * 100);
      for (const t of thresholds) {
        if (pct >= t) {
          client.track('article_scroll', {
            article_id: articleId,
            category,
            scroll_depth: t,
          });
        }
      }
    };

    window.addEventListener('scroll', checkScroll, { passive: true });
  }
}
