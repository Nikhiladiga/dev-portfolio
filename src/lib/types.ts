import type { z } from "astro/zod";
import type {
  articleSchema,
  githubSnapshotSchema,
  patentSchema,
  projectSchema,
} from "../content.schema";

export type Project = z.infer<typeof projectSchema> & { id: string };
export type Article = z.infer<typeof articleSchema>;
export type Patent = z.infer<typeof patentSchema> & { id: string };
export type GitHubSnapshot = z.infer<typeof githubSnapshotSchema>;

export interface PortfolioStats {
  publicRepositories: number;
  patents: number;
  articles: number;
}
