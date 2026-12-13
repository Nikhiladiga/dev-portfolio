import { getCollection, type CollectionEntry } from "astro:content";
import { mergeWriting, type WritingItem } from "./writing";

export type Post = CollectionEntry<"posts">;

/** Published posts, newest first. Drafts show up only in `astro dev`. */
export async function getPublishedPosts(): Promise<Post[]> {
  const posts = await getCollection(
    "posts",
    ({ data }) => import.meta.env.DEV || !data.draft,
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
      tags: data.tags,
      body: body ?? "",
      mediumUrl: data.mediumUrl,
    })),
    medium.map(({ data }) => data),
  );
}
