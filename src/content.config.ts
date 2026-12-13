import { defineCollection } from "astro:content";
import { file, glob } from "astro/loaders";
import {
  articleSchema,
  createPostSchema,
  githubSnapshotSchema,
  ossSchema,
  patentSchema,
  projectSchema,
} from "./content.schema";

const projects = defineCollection({
  loader: file("src/content/projects/catalog.json"),
  schema: projectSchema,
});

const oss = defineCollection({
  loader: file("src/content/oss/catalog.json"),
  schema: ossSchema,
});

const patents = defineCollection({
  loader: file("src/content/patents/catalog.json"),
  schema: patentSchema,
});

const articles = defineCollection({
  loader: file("src/content/articles/snapshot.json"),
  schema: articleSchema,
});

const github = defineCollection({
  loader: file("src/content/github/snapshot.json"),
  schema: githubSnapshotSchema,
});

// Markdown articles published on this site. Files starting with "_" (such as
// the template) are ignored.
const posts = defineCollection({
  loader: glob({
    pattern: ["**/*.md", "!**/_*.md"],
    base: "./src/content/posts",
  }),
  schema: ({ image }) => createPostSchema(image),
});

export const collections = { projects, oss, patents, articles, github, posts };
