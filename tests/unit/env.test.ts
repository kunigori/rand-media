import { describe, expect, it } from 'vitest';
import {
  buildCanonicalUrl,
  getSiteEnv,
  getSiteUrl,
  isAnalyticsEnabled,
  isPreviewEnv,
  shouldNoIndex,
} from '../../src/lib/env';

describe('src/lib/env', () => {
  it('defaults safely to local environment with noindex and analytics disabled', () => {
    expect(getSiteEnv({})).toBe('local');
    expect(isPreviewEnv({})).toBe(false);
    expect(shouldNoIndex({})).toBe(true);
    expect(isAnalyticsEnabled({ PUBLIC_GA4_MEASUREMENT_ID: 'G-TEST1234' })).toBe(false);
  });

  it('enforces noindex and disables GA4 in preview environment even if measurement ID is passed', () => {
    const env = {
      PUBLIC_SITE_ENV: 'preview',
      PUBLIC_SITE_URL: 'https://preview.example.invalid',
      PUBLIC_GA4_MEASUREMENT_ID: 'G-TEST1234',
    };
    expect(getSiteEnv(env)).toBe('preview');
    expect(isPreviewEnv(env)).toBe(true);
    expect(shouldNoIndex(env)).toBe(true);
    expect(isAnalyticsEnabled(env)).toBe(false);
  });

  it('allows indexing and GA4 only in production with valid measurement ID', () => {
    const prodWithoutId = {
      PUBLIC_SITE_ENV: 'production',
      PUBLIC_SITE_URL: 'https://rand.example.invalid',
    };
    expect(shouldNoIndex(prodWithoutId)).toBe(false);
    expect(isAnalyticsEnabled(prodWithoutId)).toBe(false);

    const prodWithId = {
      ...prodWithoutId,
      PUBLIC_GA4_MEASUREMENT_ID: 'G-ABC12345',
    };
    expect(isAnalyticsEnabled(prodWithId)).toBe(true);
  });

  it('rejects non-http(s) URLs and normalizes canonical URLs with trailing slash', () => {
    expect(getSiteUrl({ PUBLIC_SITE_URL: 'javascript:alert(1)' })).toBe('https://example.invalid');
    expect(
      buildCanonicalUrl('/item/demo/basic', { PUBLIC_SITE_URL: 'https://rand.example.invalid/' }),
    ).toBe('https://rand.example.invalid/item/demo/basic/');
  });
});
