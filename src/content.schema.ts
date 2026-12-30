import { z } from "astro/zod";

const httpsUrl = z
  .url()
  .refine((value) => value.startsWith("https://"), "URL must use HTTPS");

export const projectSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  repositoryUrl: httpsUrl,
  demoUrl: httpsUrl.optional(),
  technologies: z.array(z.string().min(1)).min(1),
});

export const ossSchema = z.object({
  title: z.string().min(1),
  role: z.string().min(1),
  description: z.string().min(1),
  url: httpsUrl,
});

export const patentSchema = z.object({
  title: z.string().min(1),
  number: z.string().min(1),
  description: z.string().min(1),
  url: httpsUrl,
});

export const repositoryStatsSchema = z.object({
  id: z.string().min(1),
  stars: z.number().int().nonnegative(),
  forks: z.number().int().nonnegative(),
  watchers: z.number().int().nonnegative(),
});

export const githubSnapshotSchema = z.object({
  publicRepositories: z.number().int().nonnegative(),
  repositories: z.array(repositoryStatsSchema),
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
