import type { MediaRight, MediaScope } from './schemas';
import { isWithinWindow, parseIsoInstant } from './date';

export type MediaBlockReason =
  | 'missing_metadata'
  | 'not_approved'
  | 'revoked'
  | 'outside_window'
  | 'scope_mismatch'
  | 'guardian_consent_unconfirmed'
  | 'delivery_blocked'
  | 'no_variant';

export interface MediaEvaluationOptions {
  now?: Date;
  requiredScope?: MediaScope;
  blockedAssetIds?: ReadonlySet<string>;
}

export interface MediaEvaluationResult {
  allowed: boolean;
  reason?: MediaBlockReason;
  deliveryMode: 'public_r2' | 'gated_worker' | 'blocked';
  cacheControl: string;
}

/**
 * Determine whether an asset MUST be served through the gated Worker (MEDIA_PRIVATE)
 * rather than direct MEDIA_PUBLIC.
 * Time-limited or UGC assets must NEVER be placed on MEDIA_PUBLIC.
 */
export function requiresGatedDelivery(right: MediaRight): boolean {
  if (right.source_type === 'ugc') return true;
  if (right.expires_at !== null && right.expires_at !== undefined) return true;
  if (right.starts_at !== null && right.starts_at !== undefined) return true;
  return right.public_variants.some((v) => v.delivery_mode === 'gated_worker');
}

/**
 * Compute safe Cache-Control header that NEVER exceeds expires_at and uses no-store
 * for UGC / strict-withdrawal assets.
 */
export function computeMediaCacheControl(right: MediaRight, now: Date = new Date()): string {
  if (right.source_type === 'ugc') {
    return 'private, no-store, max-age=0';
  }
  if (right.expires_at) {
    const remainingSec = Math.floor((parseIsoInstant(right.expires_at).getTime() - now.getTime()) / 1000);
    if (remainingSec <= 0) {
      return 'no-store';
    }
    const maxAge = Math.min(remainingSec, 3600);
    return `public, max-age=${maxAge}, s-maxage=${maxAge}, must-revalidate`;
  }
  return 'public, max-age=86400, s-maxage=604800';
}

/**
 * Fail-closed rights check for rendering or serving any image asset.
 */
export function evaluateMediaRights(
  right: MediaRight | null | undefined,
  options: MediaEvaluationOptions = {},
): MediaEvaluationResult {
  const now = options.now ?? new Date();
  const requiredScope = options.requiredScope ?? 'web';
  const blocked = options.blockedAssetIds;

  if (!right) {
    return { allowed: false, reason: 'missing_metadata', deliveryMode: 'blocked', cacheControl: 'no-store' };
  }
  if (blocked?.has(right.asset_id)) {
    return { allowed: false, reason: 'delivery_blocked', deliveryMode: 'blocked', cacheControl: 'no-store' };
  }
  if (right.permission_status === 'revoked' || right.revoked_at) {
    return { allowed: false, reason: 'revoked', deliveryMode: 'blocked', cacheControl: 'no-store' };
  }
  if (right.permission_status !== 'approved') {
    return { allowed: false, reason: 'not_approved', deliveryMode: 'blocked', cacheControl: 'no-store' };
  }
  if (right.guardian_consent_required && !right.guardian_consent_confirmed) {
    return {
      allowed: false,
      reason: 'guardian_consent_unconfirmed',
      deliveryMode: 'blocked',
      cacheControl: 'no-store',
    };
  }
  if (!right.allowed_scope.includes(requiredScope)) {
    return { allowed: false, reason: 'scope_mismatch', deliveryMode: 'blocked', cacheControl: 'no-store' };
  }
  if (!isWithinWindow(now, right.starts_at, right.expires_at)) {
    return { allowed: false, reason: 'outside_window', deliveryMode: 'blocked', cacheControl: 'no-store' };
  }

  const gated = requiresGatedDelivery(right);
  return {
    allowed: true,
    deliveryMode: gated ? 'gated_worker' : 'public_r2',
    cacheControl: computeMediaCacheControl(right, now),
  };
}

export interface ResolveMediaUrlOptions extends MediaEvaluationOptions {
  r2PublicBaseUrl?: string;
  preferredWidth?: number;
}

/**
 * Unified URL resolver for all media assets (Photo, OGP, AdSlot, etc.).
 * Returns null (fail closed) whenever rights check fails.
 */
export function resolveMediaUrl(
  right: MediaRight | null | undefined,
  options: ResolveMediaUrlOptions = {},
): { url: string | null; evaluation: MediaEvaluationResult; variantKey?: string } {
  const evaluation = evaluateMediaRights(right, options);
  if (!evaluation.allowed || !right) {
    return { url: null, evaluation };
  }

  const variants = right.public_variants;
  if (variants.length === 0) {
    return {
      url: null,
      evaluation: { allowed: false, reason: 'no_variant', deliveryMode: 'blocked', cacheControl: 'no-store' },
    };
  }

  const targetWidth = options.preferredWidth ?? 768;
  const sorted = [...variants].sort((a, b) => a.width - b.width);
  const chosen = sorted.find((v) => v.width >= targetWidth) ?? sorted[sorted.length - 1]!;

  if (evaluation.deliveryMode === 'gated_worker' || chosen.delivery_mode === 'gated_worker') {
    return {
      url: `/media/${right.asset_id}/${chosen.width}-${chosen.format}/`,
      evaluation: { ...evaluation, deliveryMode: 'gated_worker' },
      variantKey: chosen.key,
    };
  }

  const base = (options.r2PublicBaseUrl ?? '').trim().replace(/\/+$/, '');
  const cleanKey = chosen.key.replace(/^\/+/, '');
  const url = base ? `${base}/${cleanKey}` : `/media/${right.asset_id}/${chosen.width}-${chosen.format}/`;
  return { url, evaluation, variantKey: chosen.key };
}
