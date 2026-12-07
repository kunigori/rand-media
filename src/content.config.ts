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

const articles = defineCollection({
  loader: glob({ pattern: '**/*.mdx', base: './src/content/articles' }),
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
