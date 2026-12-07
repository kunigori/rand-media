// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

const siteUrl = process.env.PUBLIC_SITE_URL?.trim() || 'https://example.invalid';
const isPreviewOrLocal = (process.env.PUBLIC_SITE_ENV?.trim().toLowerCase() || 'local') !== 'production';

const useTestFixtures = isPreviewOrLocal && process.env.USE_TEST_FIXTURES === '1';

// Load 301 redirects from editorial/redirects.yaml (emitted to Cloudflare _redirects automatically)
/** @type {Record<string, { status: 301; destination: string }>} */
const redirects = {};
try {
  const redirectsPath = path.resolve(
    process.cwd(),
    useTestFixtures
      ? 'tests/fixtures/content/editorial/redirects.yaml'
      : 'src/content/editorial/redirects.yaml',
  );
  if (fs.existsSync(redirectsPath)) {
    const parsed = YAML.parse(fs.readFileSync(redirectsPath, 'utf8'));
    if (Array.isArray(parsed?.redirects)) {
      for (const entry of parsed.redirects) {
        if (entry?.from && entry?.to) {
          redirects[entry.from] = { status: 301, destination: entry.to };
        }
      }
    }
  }
} catch {
  // Ignore invalid redirects here; validate-content.ts fails CI if schema is invalid
}

export default defineConfig({
  site: siteUrl,
  output: 'static',
  trailingSlash: 'always',
  session: false,
  redirects,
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
