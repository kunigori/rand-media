// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

const siteUrl = process.env.PUBLIC_SITE_URL?.trim() || 'https://example.invalid';
const isPreviewOrLocal = (process.env.PUBLIC_SITE_ENV?.trim().toLowerCase() || 'local') !== 'production';

export default defineConfig({
  site: siteUrl,
  output: 'static',
  trailingSlash: 'always',
  session: false,
  adapter: cloudflare({
    imageService: 'passthrough',
    prerenderEnvironment: 'node',
  }),
  integrations: [
    mdx(),
    sitemap({
      filter: (page) => {
        if (isPreviewOrLocal) {
          return false;
        }
        const pathname = new URL(page).pathname;
        return !pathname.startsWith('/_preview/') && !pathname.startsWith('/api/') && pathname !== '/search/';
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
