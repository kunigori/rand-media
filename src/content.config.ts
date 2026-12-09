import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import {
  adPlacementSchema,
  articleFrontmatterSchema,
  brandSchema,
  campaignSchema,
  eventSchema,
  itemSchema,
  mediaRightSchema,
} from './lib/schemas';
import { z } from 'zod';

const brands = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/brands' }),
  schema: brandSchema,
});

const items = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/items' }),
  schema: itemSchema,
});

const events = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/events' }),
  schema: eventSchema,
});

// Custom loader avoids @astrojs/mdx treating MASTER_SPEC frontmatter `layout: article|feature|sponsored`
// as an Astro layout file import path, while preserving strict Zod validation via parseData().
const articles = defineCollection({
  loader: {
    name: 'rand-mdx-articles',
    async load({ store, parseData, generateDigest }) {
      store.clear();
      const dir = path.resolve(process.cwd(), 'src/content/articles');
      if (!fs.existsSync(dir)) return;
      for (const name of fs.readdirSync(dir).sort()) {
        if (name.startsWith('.') || !name.endsWith('.mdx')) continue;
        const raw = fs.readFileSync(path.join(dir, name), 'utf8');
        const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
        if (!match) continue;
        const rawData = YAML.parse(match[1] ?? '');
        const body = match[2] ?? '';
        const id = name.replace(/\.mdx$/, '');
        const data = await parseData({ id, data: rawData });
        store.set({ id, data, body, digest: generateDigest(raw) });
      }
    },
  },
  schema: articleFrontmatterSchema,
});

const media_rights = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/media_rights' }),
  schema: mediaRightSchema,
});

const campaigns = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/campaigns' }),
  schema: campaignSchema,
});

const ad_placements = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/ad_placements' }),
  schema: adPlacementSchema,
});

const editorial = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/editorial' }),
  schema: z.record(z.string(), z.unknown()),
});

export const collections = {
  brands,
  items,
  events,
  articles,
  media_rights,
  campaigns,
  ad_placements,
  editorial,
};
