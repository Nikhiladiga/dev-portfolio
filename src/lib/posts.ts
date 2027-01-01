import { getCollection, type CollectionEntry } from "astro:content";
import { mergeWriting, type WritingItem } from "./writing";

export type Post = CollectionEntry<"posts">;

/** Published posts, newest first. Drafts show up only in `astro dev`. */
export async function getPublishedPosts(): Promise<Post[]> {
  // Vitest builds the deployable site with NODE_ENV=test, where Vite also sets DEV.
  const previewDrafts = import.meta.env.DEV && import.meta.env.MODE === "development";
  const posts = await getCollection(
    "posts",
    ({ data }) => previewDrafts || !data.draft,
  );
  return posts.sort(
    (left, right) => right.data.pubDate.getTime() - left.data.pubDate.getTime(),
  );
}

/** Every piece of writing: posts on this site plus Medium-only stories. */
export async function getWriting(): Promise<WritingItem[]> {
  const [posts, medium] = await Promise.all([
    getPublishedPosts(),
    getCollection("articles"),
  ]);
  return mergeWriting(
    posts.map(({ id, data, body }) => ({
      id,
      title: data.title,
      description: data.description,
      pubDate: data.pubDate,
      topics: data.topics,
      tags: data.tags,
      body: body ?? "",
      mediumUrl: data.mediumUrl,
    })),
    medium.map(({ data }) => data),
  );
}

/** Prefer specific shared tags, then shared topics. Newest wins ties. */
export function relatedPosts(post: Post, posts: Post[]): Post[] {
  return posts
    .filter((other) => other.id !== post.id)
    .map((other) => ({
      other,
      score: other.data.tags.filter((tag) => post.data.tags.includes(tag)).length * 3
        + other.data.topics.filter((topic) => post.data.topics.includes(topic)).length,
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ other }) => other);
}
