import readingTime from "reading-time";
import type { Article } from "./types";
import type { Topic } from "./topics";

/** One entry in a list of writing: a post on this site or a Medium story. */
export interface WritingItem {
  id: string;
  title: string;
  description?: string;
  href: string;
  external: boolean;
  topics: Topic[];
  body?: string;
  pubDate: Date;
  tags: string[];
  readingMinutes?: number;
}

export interface LocalPostSummary {
  id: string;
  topics: Topic[];
  title: string;
  description: string;
  pubDate: Date;
  tags: string[];
  body: string;
  mediumUrl?: string;
}

export function postPath(id: string): string {
  return `/articles/${id}/`;
}

export function minutesToRead(markdown: string): number {
  return Math.max(1, Math.ceil(readingTime(markdown).minutes));
}

/** Medium story id: the hex suffix of the URL's last path segment. */
function mediumKey(url: string): string {
  const last = new URL(url).pathname.split("/").filter(Boolean).at(-1) ?? url;
  return last.match(/-([0-9a-f]{8,16})$/)?.[1] ?? last;
}

/**
 * Merges both sources, newest first. Medium stories that also exist here are
 * dropped so each piece of writing is listed once, linking to this site.
 */
export function mergeWriting(
  posts: LocalPostSummary[],
  mediumArticles: Article[],
): WritingItem[] {
  const onSite = new Set(
    posts.flatMap((post) => (post.mediumUrl ? [mediumKey(post.mediumUrl)] : [])),
  );
  const local: WritingItem[] = posts.map((post) => ({
    id: post.id,
    title: post.title,
    description: post.description,
    href: postPath(post.id),
    external: false,
    topics: post.topics,
    body: post.body,
    pubDate: post.pubDate,
    tags: post.tags,
    readingMinutes: minutesToRead(post.body),
  }));
  const remote: WritingItem[] = mediumArticles
    .filter((article) => !onSite.has(mediumKey(article.url)))
    .map((article) => ({
      id: article.id,
      title: article.title,
      href: article.url,
      external: true,
      topics: [],
      pubDate: article.pubDate,
      tags: article.tags,
      readingMinutes: article.readingMinutes,
    }));
  return [...local, ...remote].sort(
    (left, right) => right.pubDate.getTime() - left.pubDate.getTime(),
  );
}
