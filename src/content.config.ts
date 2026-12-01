import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const projects = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    category: z.enum(['robotics', 'ai', 'simulation', 'apps']),
    status: z.enum(['working', 'experimental', 'in progress']),
    year: z.number(),
    stack: z.array(z.string()),
    repo: z.string().default(''),
    repoPrivate: z.boolean().default(false),
    live: z.string().default(''),
    play: z.string().default(''),
    /** Heavy files the demo fetches on start. They are prefetched so the embed opens faster. */
    warm: z.array(z.string()).default([]),
    /** featured: big card on the home page; more: compact grid; archive: collapsed list. */
    tier: z.enum(['featured', 'more', 'archive']).default('more'),
    /** Not shown anywhere and no page built, e.g. a project that hasn't been built yet. */
    hidden: z.boolean().default(false),
    order: z.number().default(100),
  }),
});

export const collections = { projects };
