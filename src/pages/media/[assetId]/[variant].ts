import type { APIRoute } from 'astro';
import type { MediaRight } from '@/lib/schemas';
import { evaluateMediaRights } from '@/lib/media';
import { isResourceBlockedInD1, type D1DatabaseLike } from '@/lib/d1';

export const prerender = false;

export interface R2ObjectBodyLike {
  body: ReadableStream | ArrayBuffer | Uint8Array | string;
  httpMetadata?: { contentType?: string };
}

export interface R2BucketLike {
  get(key: string): Promise<R2ObjectBodyLike | null>;
}

export interface GatedMediaDeps {
  getMediaRight: (assetId: string) => Promise<MediaRight | null>;
  db?: D1DatabaseLike | null;
  mediaPrivateBucket?: R2BucketLike | null;
  now?: Date;
}

const VARIANT_FILE_RE = /^(\d{2,4})[.-](webp|avif|jpeg|png)$/;

const CONTENT_TYPE_MAP: Record<string, string> = {
  webp: 'image/webp',
  avif: 'image/avif',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

/**
 * Testable fail-closed media delivery handler for time-limited / UGC / gated assets.
 * Serves from MEDIA_PRIVATE only when:
 * 1. media_rights metadata exists & is approved & scope includes "web" & within [starts_at, expires_at) & guardian consent OK
 * 2. D1 delivery_blocks does NOT block this asset (if D1 check fails, fail closed -> 403/503)
 * 3. Target variant exists in MEDIA_PRIVATE
 */
export async function handleGatedMediaRequest(
  assetId: string,
  variantParam: string,
  deps: GatedMediaDeps,
): Promise<Response> {
  const now = deps.now ?? new Date();
  const match = VARIANT_FILE_RE.exec(variantParam);
  if (!match) {
    return new Response('Invalid media variant', {
      status: 400,
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
    });
  }

  const requestedWidth = Number(match[1]);
  const requestedFormat = match[2] as 'webp' | 'avif' | 'jpeg' | 'png';

  const right = await deps.getMediaRight(assetId);
  if (!right) {
    return new Response('Media not found', {
      status: 404,
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
    });
  }

  // Fail closed when checking delivery_blocks in D1
  const blockedAssetIds = new Set<string>();
  if (deps.db) {
    try {
      const blocked = await isResourceBlockedInD1(deps.db, 'asset', assetId);
      if (blocked) {
        blockedAssetIds.add(assetId);
      }
    } catch {
      return new Response('Media delivery gate unavailable', {
        status: 503,
        headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
      });
    }
  } else {
    // Without a configured delivery_blocks store, gated delivery fails closed
    return new Response('Media delivery gate not configured', {
      status: 503,
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
    });
  }

  const evalResult = evaluateMediaRights(right, {
    now,
    requiredScope: 'web',
    blockedAssetIds,
  });

  if (!evalResult.allowed) {
    return new Response(`Media unavailable (${evalResult.reason ?? 'blocked'})`, {
      status: 403,
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
    });
  }

  const variant = right.public_variants.find(
    (v) => v.width === requestedWidth && v.format === requestedFormat,
  );
  if (!variant) {
    return new Response('Variant not found', {
      status: 404,
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
    });
  }

  if (!deps.mediaPrivateBucket) {
    return new Response('Private media storage unavailable', {
      status: 503,
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
    });
  }

  const obj = await deps.mediaPrivateBucket.get(variant.key);
  if (!obj) {
    return new Response('Media object missing', {
      status: 404,
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
    });
  }

  return new Response(obj.body as BodyInit, {
    status: 200,
    headers: {
      'Content-Type': obj.httpMetadata?.contentType ?? CONTENT_TYPE_MAP[requestedFormat] ?? 'application/octet-stream',
      'Cache-Control': evalResult.cacheControl,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export const GET: APIRoute = async ({ params }) => {
  const assetId = params.assetId ?? '';
  const variant = params.variant ?? '';

  let runtimeEnv: { DB?: D1DatabaseLike; MEDIA_PRIVATE?: R2BucketLike } | undefined;
  try {
    const cfWorkers = await import('cloudflare:workers');
    runtimeEnv = cfWorkers.env as { DB?: D1DatabaseLike; MEDIA_PRIVATE?: R2BucketLike } | undefined;
  } catch {
    runtimeEnv = undefined;
  }

  const { getEntry } = await import('astro:content');

  return handleGatedMediaRequest(assetId, variant, {
    getMediaRight: async (id) => {
      const entry = await getEntry('media_rights', id);
      return (entry?.data as MediaRight | undefined) ?? null;
    },
    db: runtimeEnv?.DB ?? null,
    mediaPrivateBucket: runtimeEnv?.MEDIA_PRIVATE ?? null,
  });
};
