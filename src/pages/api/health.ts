import type { APIRoute } from 'astro';
import { getSiteEnv, isAnalyticsEnabled, shouldNoIndex } from '@/lib/env';

export const prerender = false;

export const GET: APIRoute = async () => {
  const env = getSiteEnv();
  const payload = {
    ok: true,
    service: 'rand-media',
    phase: '1-A',
    env,
    runtime: 'cloudflare-workers',
    analyticsEnabled: isAnalyticsEnabled(),
    noIndex: shouldNoIndex(),
    timestampUtc: new Date().toISOString(),
  };

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
};
