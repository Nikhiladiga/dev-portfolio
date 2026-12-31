import { z } from "astro/zod";
import { TOPICS } from "./lib/topics";

const httpsUrl = z
  .url()
  .refine((value) => value.startsWith("https://"), "URL must use HTTPS");

export const projectSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  repositoryUrl: httpsUrl,
  articleId: z.string().regex(/^[a-z0-9-]+$/).optional(),
  websiteUrl: httpsUrl.optional(),
  demoUrl: httpsUrl.optional(),
  npmUrl: httpsUrl.optional(),
  chromeWebStoreUrl: httpsUrl.optional(),
  technologies: z.array(z.string().min(1)).min(1),
});

export const patentSchema = z.object({
  title: z.string().min(1),
  number: z.string().min(1),
  granted: z.iso.date(),
  description: z.string().min(1),
  url: httpsUrl,
});

export const githubSnapshotSchema = z.object({
  publicRepositories: z.number().int().nonnegative(),
  pullRequests: z.array(z.object({
    repository: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
    number: z.number().int().positive(),
    title: z.string().trim().min(1),
    status: z.enum(["open", "merged"]),
    openedAt: z.iso.datetime(),
  })).min(1).max(5),
});

export const articleSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  url: httpsUrl,
  pubDate: z.coerce.date(),
  tags: z.array(z.string().min(1)).default([]),
  readingMinutes: z.number().int().positive().optional(),
});

/**
 * Frontmatter for a Markdown post in `src/content/posts/`. `image` is Astro's
 * image() schema helper, so covers are optimised like any other local image.
 */
export function createPostSchema<Image extends z.ZodType>(image: () => Image) {
  return z
    .object({
      title: z.string().min(1).max(120),
      description: z.string().min(1).max(200),
      pubDate: z.coerce.date(),
      updatedDate: z.coerce.date().optional(),
      topics: z.array(z.enum(TOPICS)).default([]),
      tags: z.array(z.string().min(1)).max(6).default([]),
      cover: image().optional(),
      coverAlt: z.string().optional(),
      // For a transparent cover that only reads on one theme.
      coverBackdrop: z.enum(["light", "dark"]).optional(),
      draft: z.boolean().default(false),
      mediumUrl: httpsUrl.optional(),
    })
    .refine((post) => !post.cover || post.coverAlt !== undefined, {
      message: "Give coverAlt alongside cover (an empty string marks it decorative)",
      path: ["coverAlt"],
    });
}
