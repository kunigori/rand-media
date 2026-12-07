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
const activeContentRoot = path.resolve(
  process.cwd(),
  useTestFixtures ? 'tests/fixtures/content' : 'src/content',
);

/**
 * Load YAML files from a directory cleanly for build-time runtime manifests (no fs needed in workerd).
 * @param {string} dirPath
 */
function loadYamlDir(dirPath) {
  if (!fs.existsSync(dirPath)) return [];
  const items = [];
  for (const name of fs.readdirSync(dirPath).sort()) {
    if (name.startsWith('.') || (!name.endsWith('.yaml') && !name.endsWith('.yml'))) continue;
    try {
      const parsed = YAML.parse(fs.readFileSync(path.join(dirPath, name), 'utf8'));
      if (parsed && typeof parsed === 'object') items.push(parsed);
    } catch {
      // Invalid schemas are rejected by validate:content in CI
    }
  }
  return items;
}

/**
 * Vite virtual module providing validated Git-managed ad manifest to Cloudflare Workers Server Islands.
 * CRITICAL: In production builds, ALWAYS reads src/content (never tests/fixtures/content).
 */
function randAdManifestPlugin() {
  const virtualId = 'virtual:rand-ad-manifest';
  const resolvedId = '\0' + virtualId;
  return {
    name: 'rand-ad-manifest',
    /** @param {string} id */
    resolveId(id) {
      if (id === virtualId) return resolvedId;
      return null;
    },
    /** @param {string} id */
    load(id) {
      if (id !== resolvedId) return null;
      const placements = loadYamlDir(path.join(activeContentRoot, 'ad_placements'));
      const campaigns = loadYamlDir(path.join(activeContentRoot, 'campaigns'));
      const mediaRights = loadYamlDir(path.join(activeContentRoot, 'media_rights'));
      const brands = loadYamlDir(path.join(activeContentRoot, 'brands'));
      /** @type {Record<string, string>} */
      const brandNames = {};
      for (const b of brands) {
        if (b?.brand_id && b?.name) brandNames[b.brand_id] = b.name;
      }
      const manifest = { placements, campaigns, mediaRights, brandNames };
      return `export const AD_MANIFEST = ${JSON.stringify(manifest)};`;
    },
  };
}

// Load 301 redirects from editorial/redirects.yaml (emitted to Cloudflare _redirects automatically)
/** @type {Record<string, { status: 301; destination: string }>} */
const redirects = {};
try {
  const redirectsPath = path.join(activeContentRoot, 'editorial/redirects.yaml');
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
    plugins: [tailwindcss(), randAdManifestPlugin()],
  },
});
