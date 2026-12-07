import type { APIRoute } from 'astro';
import { buildSearchIndexPayload, getPublishedSiteData } from '@/lib/site-data';

export const prerender = true;

export const GET: APIRoute = () => {
  const data = getPublishedSiteData();
  const payload = buildSearchIndexPayload(data);
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
