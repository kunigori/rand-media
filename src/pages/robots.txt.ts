import type { APIRoute } from 'astro';
import { getSiteUrl, shouldNoIndex } from '@/lib/env';

export const prerender = true;

export const GET: APIRoute = () => {
  if (shouldNoIndex()) {
    return new Response('User-agent: *\nDisallow: /\n', {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
      },
    });
  }

  const sitemapUrl = new URL('/sitemap-index.xml', getSiteUrl()).toString();
  const body = `User-agent: *\nAllow: /\nDisallow: /_preview/\nDisallow: /api/\n\nSitemap: ${sitemapUrl}\n`;

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
