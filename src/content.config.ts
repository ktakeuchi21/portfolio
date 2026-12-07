import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const shared = z.object({
  title: z.string(),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  summary: z.string(),
  featured: z.boolean().default(false),
  order: z.number().default(99),
  date: z.coerce.date().optional(),
  image: z.object({
    src: z.string().startsWith('/images/'),
    alt: z.string().min(1),
    width: z.number().positive(),
    height: z.number().positive(),
    caption: z.string().optional(),
  }).optional(),
  liveDemo: z.union([z.url(), z.string().regex(/^\/(?!\/)[a-z0-9/-]+\/$/)]).optional(),
  github: z.url().optional(),
  caseStudy: z.url().optional(),
  tags: z.array(z.string()).default([]),
  // Draft bodies are not built; their intentional summaries still appear in listings.
  draft: z.boolean().default(true),
});

const work = defineCollection({
  loader: glob({ base: './src/content/work', pattern: '**/*.{md,mdx}' }),
  schema: shared.extend({
    type: z.literal('professional'),
    organization: z.string(),
    role: z.string(),
    website: z.url().optional(),
  }),
});

const projects = defineCollection({
  loader: glob({ base: './src/content/projects', pattern: '**/*.{md,mdx}' }),
  schema: shared.extend({
    category: z.enum(['professional', 'personal']),
    ownership: z.literal('independent'),
    status: z.enum(['public-demo', 'private-app', 'in-development']),
    role: z.string().min(1),
    audience: z.string().min(1),
    demoVideo: z.object({
      src: z.string().startsWith('/videos/'),
      poster: z.string().startsWith('/images/'),
      captions: z.string().startsWith('/videos/'),
      duration: z.string().regex(/^\d+:\d{2}$/),
      width: z.number().positive(),
      height: z.number().positive(),
      transcript: z.array(z.string().min(1)).min(1),
    }).optional(),
  }),
});

export const collections = { work, projects };
