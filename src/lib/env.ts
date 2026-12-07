export type SiteEnv = 'local' | 'preview' | 'production';

export interface EnvSource {
  PUBLIC_SITE_ENV?: string;
  PUBLIC_SITE_URL?: string;
  PUBLIC_R2_BASE_URL?: string;
  PUBLIC_GA4_MEASUREMENT_ID?: string;
}

const DEFAULT_FALLBACK_SITE_URL = 'https://example.invalid';

function readDefaultEnv(): EnvSource {
  const procEnv = typeof process !== 'undefined' ? process.env : undefined;
  return {
    PUBLIC_SITE_ENV: import.meta.env.PUBLIC_SITE_ENV ?? procEnv?.PUBLIC_SITE_ENV,
    PUBLIC_SITE_URL:
      import.meta.env.PUBLIC_SITE_URL ?? import.meta.env.SITE ?? procEnv?.PUBLIC_SITE_URL,
    PUBLIC_R2_BASE_URL: import.meta.env.PUBLIC_R2_BASE_URL ?? procEnv?.PUBLIC_R2_BASE_URL,
    PUBLIC_GA4_MEASUREMENT_ID:
      import.meta.env.PUBLIC_GA4_MEASUREMENT_ID ?? procEnv?.PUBLIC_GA4_MEASUREMENT_ID,
  };
}

export function getSiteEnv(source: EnvSource = readDefaultEnv()): SiteEnv {
  const raw = (source.PUBLIC_SITE_ENV ?? 'local').trim().toLowerCase();
  if (raw === 'production' || raw === 'preview' || raw === 'local') {
    return raw;
  }
  return 'local';
}

export function isPreviewEnv(source: EnvSource = readDefaultEnv()): boolean {
  return getSiteEnv(source) === 'preview';
}

export function shouldNoIndex(source: EnvSource = readDefaultEnv()): boolean {
  return getSiteEnv(source) !== 'production';
}

export function isAnalyticsEnabled(source: EnvSource = readDefaultEnv()): boolean {
  if (getSiteEnv(source) !== 'production') {
    return false;
  }
  const id = source.PUBLIC_GA4_MEASUREMENT_ID?.trim() ?? '';
  return /^G-[A-Z0-9]+$/i.test(id);
}

export function getGa4MeasurementId(source: EnvSource = readDefaultEnv()): string | null {
  if (!isAnalyticsEnabled(source)) {
    return null;
  }
  return source.PUBLIC_GA4_MEASUREMENT_ID?.trim() ?? null;
}

export function getSiteUrl(source: EnvSource = readDefaultEnv()): string {
  const raw = source.PUBLIC_SITE_URL?.trim();
  if (!raw) {
    return DEFAULT_FALLBACK_SITE_URL;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_FALLBACK_SITE_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_FALLBACK_SITE_URL;
  }
}

export function buildCanonicalUrl(pathname: string, source: EnvSource = readDefaultEnv()): string {
  const normalizedPath = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return new URL(normalizedPath, getSiteUrl(source)).toString();
}
