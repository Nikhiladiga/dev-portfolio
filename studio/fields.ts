import { z } from "astro/zod";
import { TOPICS } from "../src/lib/topics";

export const slug = z
  .string()
  .max(150)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens for the slug.");
export const image = z.string().regex(/^[\w.-]+\.(?:png|jpe?g|webp|gif|avif)$/i);
export const fields = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(200),
});
export const edits = fields.extend({
  tags: z.array(z.string().trim().min(1)).max(6),
  topics: z.array(z.enum(TOPICS)),
  cover: z.string().optional(),
  coverAlt: z.string().optional(),
  body: z.string(),
  revision: z.string(),
});
