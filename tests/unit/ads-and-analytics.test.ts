import { describe, expect, it, vi } from 'vitest';
import {
  computeAdCacheSeconds,
  fetchDeliveryBlocksFromD1,
  resolveActiveAdForSlot,
  type AdRuntimeManifest,
} from '../../src/lib/ad-runtime';
import { createAnalyticsClient } from '../../src/lib/analytics';

const baseManifest: AdRuntimeManifest = {
  brandNames: {
    'brand-a': '架空工房A',
    'brand-b': '架空メーカーB',
  },
  campaigns: [
    {
      campaign_id: 'camp-a',
      sponsor_brand_id: 'brand-a',
      title: '工房A 春キャンペーン',
      status: 'approved',
      start_at: '2026-12-01T00:00:00+09:00',
      end_at: '2027-01-31T23:59:59+09:00',
      related_article_ids: [],
    },
    {
      campaign_id: 'camp-draft',
      sponsor_brand_id: 'brand-b',
      title: '未承認キャンペーン',
      status: 'draft',
      start_at: '2026-12-01T00:00:00+09:00',
      end_at: '2027-01-31T23:59:59+09:00',
      related_article_ids: [],
    },
  ],
  mediaRights: [
    {
      asset_id: 'asset-ad-ok',
      r2_key: 'private/asset-ad-ok.jpg',
      public_variants: [
        { width: 768, format: 'webp', key: 'public/asset-ad-ok-768.webp', delivery_mode: 'gated_worker' },
      ],
      width: 1200,
      height: 900,
      focal_point: { x: 0.5, y: 0.5 },
      source_type: 'official',
      rights_holder_ref: 'holder-a',
      consent_evidence_ref: 'ev-a',
      permission_status: 'approved',
      allowed_scope: ['web', 'ad'],
      expires_at: '2027-02-15T00:00:00+09:00',
      guardian_consent_required: false,
      guardian_consent_confirmed: false,
      crop_allowed: false,
      edit_allowed: false,
      starts_at: '2026-12-01T00:00:00+09:00',
      revoked_at: null,
      alt: '広告素材',
    },
    {
      asset_id: 'asset-web-only',
      r2_key: 'private/asset-web-only.jpg',
      public_variants: [
        { width: 768, format: 'webp', key: 'public/asset-web-only-768.webp', delivery_mode: 'public_r2' },
      ],
      width: 1200,
      height: 900,
      focal_point: { x: 0.5, y: 0.5 },
      source_type: 'official',
      rights_holder_ref: 'holder-a',
      consent_evidence_ref: 'ev-b',
      permission_status: 'approved',
      allowed_scope: ['web'],
      expires_at: '2027-02-15T00:00:00+09:00',
      guardian_consent_required: false,
      guardian_consent_confirmed: false,
      crop_allowed: false,
      edit_allowed: false,
      starts_at: '2026-12-01T00:00:00+09:00',
      revoked_at: null,
      alt: 'Webのみ素材',
    },
  ],
  placements: [
    {
      placement_id: 'pl-a',
      campaign_id: 'camp-a',
      slot_name: 'top_primary',
      creative_asset_id: 'asset-ad-ok',
      target_url: 'https://example.invalid/brand-a',
      utm_campaign: 'spring2028',
      start_at: '2026-12-01T00:00:00+09:00',
      end_at: '2027-01-31T23:59:59+09:00',
      priority: 100,
      format: 'native',
      status: 'active',
    },
    {
      placement_id: 'pl-draft',
      campaign_id: 'camp-draft',
      slot_name: 'article_mid',
      creative_asset_id: 'asset-ad-ok',
      target_url: 'https://example.invalid/brand-b',
      start_at: '2026-12-01T00:00:00+09:00',
      end_at: '2027-01-31T23:59:59+09:00',
      priority: 100,
      format: 'banner',
      status: 'active',
    },
    {
      placement_id: 'pl-wrong-scope',
      campaign_id: 'camp-a',
      slot_name: 'article_end',
      creative_asset_id: 'asset-web-only',
      target_url: 'https://example.invalid/brand-a-end',
      start_at: '2026-12-01T00:00:00+09:00',
      end_at: '2027-01-31T23:59:59+09:00',
      priority: 100,
      format: 'native',
      status: 'active',
    },
  ],
};

describe('Ad runtime resolution, boundaries, competitor exclusion & cache TTL', () => {
  it('enforces half-open [start_at, end_at) time boundaries strictly', () => {
    const beforeStart = resolveActiveAdForSlot(baseManifest, {
      slotName: 'top_primary',
      now: new Date('2026-11-30T23:59:59.999+09:00'),
    });
    expect(beforeStart).toBeNull();

    const exactStart = resolveActiveAdForSlot(baseManifest, {
      slotName: 'top_primary',
      now: new Date('2026-12-01T00:00:00.000+09:00'),
    });
    expect(exactStart?.placementId).toBe('pl-a');
    expect(exactStart?.targetUrl).toContain('utm_campaign=spring2028');

    const beforeEnd = resolveActiveAdForSlot(baseManifest, {
      slotName: 'top_primary',
      now: new Date('2027-01-31T23:59:58.999+09:00'),
    });
    expect(beforeEnd?.placementId).toBe('pl-a');

    const exactEnd = resolveActiveAdForSlot(baseManifest, {
      slotName: 'top_primary',
      now: new Date('2027-01-31T23:59:59.000+09:00'),
    });
    expect(exactEnd).toBeNull();
  });

  it('rejects unapproved campaigns, missing ad rights scope, delivery blocks, and competitor sponsors', () => {
    const now = new Date('2026-12-15T12:00:00+09:00');

    expect(resolveActiveAdForSlot(baseManifest, { slotName: 'article_mid', now })).toBeNull();
    expect(resolveActiveAdForSlot(baseManifest, { slotName: 'article_end', now })).toBeNull();

    // Emergency stop via delivery_blocks
    expect(
      resolveActiveAdForSlot(baseManifest, {
        slotName: 'top_primary',
        now,
        blocks: {
          campaignIds: new Set(['camp-a']),
          placementIds: new Set(),
          assetIds: new Set(),
        },
      }),
    ).toBeNull();

    // Competitor sponsor excluded inside SponsoredLayout
    expect(
      resolveActiveAdForSlot(baseManifest, {
        slotName: 'top_primary',
        now,
        contextSponsorBrandId: 'brand-b',
      }),
    ).toBeNull();

    // Same sponsor permitted
    expect(
      resolveActiveAdForSlot(baseManifest, {
        slotName: 'top_primary',
        now,
        contextSponsorBrandId: 'brand-a',
      })?.placementId,
    ).toBe('pl-a');
  });

  it('caps edge cache TTL so it never crosses upcoming start_at or end_at boundaries', () => {
    // 15 seconds before start_at
    const secBeforeStart = computeAdCacheSeconds(
      baseManifest,
      'top_primary',
      new Date('2026-11-30T23:59:45+09:00'),
      60,
    );
    expect(secBeforeStart).toBe(15);

    // 12 seconds before end_at
    const secBeforeEnd = computeAdCacheSeconds(
      baseManifest,
      'top_primary',
      new Date('2027-01-31T23:59:47+09:00'),
      60,
    );
    expect(secBeforeEnd).toBe(12);

    // Far from boundary -> capped at 60s
    const secMid = computeAdCacheSeconds(
      baseManifest,
      'top_primary',
      new Date('2026-12-15T12:00:00+09:00'),
      60,
    );
    expect(secMid).toBe(60);
  });

  it('fails closed when D1 delivery_blocks query throws', async () => {
    const failingDb = {
      prepare() {
        return {
          async all() {
            throw new Error('D1 unavailable');
          },
        };
      },
    };
    const res = await fetchDeliveryBlocksFromD1(failingDb);
    expect(res.ok).toBe(false);
  });
});

describe('Typed GA4 analytics client (env, consent, dedupe, PII guards)', () => {
  it('sends gtag event ONLY in production with valid measurementId and granted consent', () => {
    const sendGtag = vi.fn();
    const prodClient = createAnalyticsClient({
      siteEnv: 'production',
      measurementId: 'G-TEST12345',
      getConsent: () => 'granted',
      sendGtag,
    });

    const rec = prodClient.track('view_item', {
      brand_id: 'brand-a',
      item_id: 'item-1',
      admission_year: 2028,
    });
    expect(rec.sentToGa4).toBe(true);
    expect(sendGtag).toHaveBeenCalledTimes(1);
    expect(sendGtag).toHaveBeenCalledWith('event', 'view_item', {
      brand_id: 'brand-a',
      item_id: 'item-1',
      admission_year: 2028,
    });
  });

  it('blocks GA4 dispatch in preview/local environments and when consent is denied', () => {
    const sendGtag = vi.fn();

    const previewClient = createAnalyticsClient({
      siteEnv: 'preview',
      measurementId: 'G-TEST12345',
      getConsent: () => 'granted',
      sendGtag,
    });
    expect(previewClient.track('view_brand', { brand_id: 'brand-a' }).blockedReason).toBe(
      'non_production_env',
    );

    const deniedClient = createAnalyticsClient({
      siteEnv: 'production',
      measurementId: 'G-TEST12345',
      getConsent: () => 'denied',
      sendGtag,
    });
    expect(deniedClient.track('view_brand', { brand_id: 'brand-a' }).blockedReason).toBe(
      'consent_denied',
    );

    expect(sendGtag).not.toHaveBeenCalled();
  });

  it('deduplicates view_item per (item_id, admission_year) and view_ad per (placement_id, asset)', () => {
    const sendGtag = vi.fn();
    const client = createAnalyticsClient({
      siteEnv: 'production',
      measurementId: 'G-TEST12345',
      getConsent: () => 'granted',
      sendGtag,
    });

    expect(
      client.track('view_item', { brand_id: 'b', item_id: 'i1', admission_year: 2028 }).sentToGa4,
    ).toBe(true);
    // Same item & year -> duplicate
    expect(
      client.track('view_item', { brand_id: 'b', item_id: 'i1', admission_year: 2028 })
        .blockedReason,
    ).toBe('duplicate');
    // Different year -> allowed
    expect(
      client.track('view_item', { brand_id: 'b', item_id: 'i1', admission_year: 2027 }).sentToGa4,
    ).toBe(true);

    // view_ad dedupe + hasViewedAd tracking
    expect(client.hasViewedAd('pl-a', 'asset-1')).toBe(false);
    expect(
      client.track('view_ad', {
        campaign_id: 'c1',
        placement_id: 'pl-a',
        slot_name: 'top_primary',
        sponsor_brand_id: 'b',
        creative_asset_id: 'asset-1',
      }).sentToGa4,
    ).toBe(true);
    expect(client.hasViewedAd('pl-a', 'asset-1')).toBe(true);
    expect(
      client.track('view_ad', {
        campaign_id: 'c1',
        placement_id: 'pl-a',
        slot_name: 'top_primary',
        sponsor_brand_id: 'b',
        creative_asset_id: 'asset-1',
      }).blockedReason,
    ).toBe('duplicate');
  });

  it('rejects suspected PII payloads (email, phone) and never dispatches them', () => {
    const sendGtag = vi.fn();
    const client = createAnalyticsClient({
      siteEnv: 'production',
      measurementId: 'G-TEST12345',
      getConsent: () => 'granted',
      sendGtag,
    });

    const emailAttempt = client.track('view_brand', {
      brand_id: 'user@example.com',
    });
    expect(emailAttempt.sentToGa4).toBe(false);
    expect(emailAttempt.blockedReason).toBe('pii_rejected');

    const phoneAttempt = client.track('click_line', {
      placement_location: '090-1234-5678',
    });
    expect(phoneAttempt.sentToGa4).toBe(false);
    expect(phoneAttempt.blockedReason).toBe('pii_rejected');
    expect(sendGtag).not.toHaveBeenCalled();
  });
});
