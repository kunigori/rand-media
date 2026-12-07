import type { APIRoute } from 'astro';

export const prerender = false;

function disabledResponse(): Response {
  return new Response(
    JSON.stringify({
      ok: false,
      error: 'Direct review submission API is disabled in Phase 1. Use the approved external form.',
    }),
    {
      status: 405,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
        Allow: '',
      },
    },
  );
}

export const GET: APIRoute = () => disabledResponse();
export const POST: APIRoute = () => disabledResponse();
export const PUT: APIRoute = () => disabledResponse();
export const PATCH: APIRoute = () => disabledResponse();
export const DELETE: APIRoute = () => disabledResponse();
