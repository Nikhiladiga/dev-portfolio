import { defineCollection } from "astro:content";
import { file, glob } from "astro/loaders";
import { globSync, readFileSync } from "node:fs";
import { parse } from "yaml";
import {
  articleSchema,
  createPostSchema,
  githubSnapshotSchema,
  patentSchema,
  projectSchema,
} from "./content.schema";

const projects = defineCollection({
  loader: file("src/content/projects/catalog.json"),
  schema: projectSchema,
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
  loader: {
    name: "portfolio-posts",
    async load(context) {
      const base = new URL("./src/content/posts/", context.config.root);
      const pattern = ["**/*.md", "!**/_*.md"];
      // Filtering pages alone still lets Astro emit a draft's images in dist/_astro.
      if (!context.watcher) {
        for (const entry of globSync("**/*.md", { cwd: base })) {
          const source = readFileSync(new URL(entry, base), "utf8");
          const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
          if (header && parse(header[1])?.draft === true) pattern.push("!" + entry);
        }
      }
      await glob({ base, pattern }).load(context);
    },
  },
  schema: ({ image }) => createPostSchema(image),
});

export const collections = { projects, patents, articles, github, posts };
