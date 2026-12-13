/**
 * Reads a Medium story from a page saved in the browser (File → Save Page As).
 * Medium embeds the whole story as Apollo GraphQL cache data in the page; this
 * module turns that data into the same plain HTML the RSS feed carries, so it
 * goes through the same Markdown conversion as every other import.
 */
import type { MediumStory } from "./import-medium";

type ApolloState = Record<string, Record<string, unknown>>;
type Ref = { __ref: string };

interface Markup {
  type: string;
  start: number;
  end: number;
  href?: string | null;
  anchorType?: string | null;
  userId?: string | null;
}

interface Paragraph {
  type: string;
  text?: string | null;
  markups?: Markup[] | null;
  metadata?: { id: string; alt?: string | null } | null;
  codeBlockMetadata?: { mode?: string | null; lang?: string | null } | null;
  iframe?: { mediaResource?: Ref | null } | null;
  mixtapeMetadata?: { href?: string | null } | null;
}

export type SavedPageResult =
  | { kind: "story"; story: MediumStory }
  | { kind: "skipped"; reason: string };

const STATE_MARKER = "window.__APOLLO_STATE__ = ";

/** The Apollo cache from a saved page's HTML (or a JSON dump of it). */
export function apolloStateFromPage(source: string): ApolloState | undefined {
  const trimmed = source.trimStart();
  if (trimmed.startsWith("{")) return JSON.parse(trimmed) as ApolloState;
  const start = source.indexOf(STATE_MARKER);
  if (start === -1) return undefined;
  const end = source.indexOf("</script>", start);
  const json = source.slice(start + STATE_MARKER.length, end).trim().replace(/;$/, "");
  return JSON.parse(json) as ApolloState;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function markupHref(markup: Markup): string | undefined {
  if (markup.href) return markup.href;
  if (markup.anchorType === "USER" && markup.userId) {
    return `https://medium.com/u/${markup.userId}`;
  }
  return undefined;
}

const TAGS: Record<string, string> = { STRONG: "strong", EM: "em", CODE: "code" };

function openTag(markup: Markup): string {
  if (markup.type === "A") return `<a href="${escapeHtml(markupHref(markup)!)}">`;
  return `<${TAGS[markup.type]}>`;
}

function closeTag(markup: Markup): string {
  return markup.type === "A" ? "</a>" : `</${TAGS[markup.type]}>`;
}

/**
 * Renders text with Medium's markups (character ranges that may overlap) as
 * properly nested HTML: a tag that would cross another is closed and reopened.
 */
export function renderMarkups(text: string, markups: Markup[] = []): string {
  const usable = markups
    .filter((markup) => (markup.type === "A" ? Boolean(markupHref(markup)) : markup.type in TAGS))
    .filter((markup) => markup.start < markup.end)
    .sort((left, right) => left.start - right.start || right.end - left.end);
  const positions = [
    ...new Set([0, text.length, ...usable.flatMap(({ start, end }) => [start, end])]),
  ]
    .filter((position) => position <= text.length)
    .sort((left, right) => left - right);

  let html = "";
  const stack: Markup[] = [];
  positions.forEach((position, index) => {
    if (stack.some((markup) => markup.end <= position)) {
      const reopen: Markup[] = [];
      while (stack.some((markup) => markup.end <= position)) {
        const markup = stack.pop()!;
        html += closeTag(markup);
        if (markup.end > position) reopen.unshift(markup);
      }
      for (const markup of reopen) {
        html += openTag(markup);
        stack.push(markup);
      }
    }
    for (const markup of usable.filter(({ start }) => start === position)) {
      html += openTag(markup);
      stack.push(markup);
    }
    const next = positions[index + 1];
    if (next !== undefined) {
      html += escapeHtml(text.slice(position, next)).replace(/\n/g, "<br>");
    }
  });
  while (stack.length) html += closeTag(stack.pop()!);
  return html;
}

function resolve<T>(state: ApolloState, value: unknown): T {
  if (value && typeof value === "object" && "__ref" in value) {
    return state[(value as Ref).__ref] as T;
  }
  return value as T;
}

function codeLanguage(paragraph: Paragraph): string | undefined {
  const { mode, lang } = paragraph.codeBlockMetadata ?? {};
  if (!lang) return undefined;
  // Medium guesses a language when the author didn't pick one, often wrongly
  // for one-line shell commands; trust the guess only for real code.
  if (mode === "EXPLICIT") return lang;
  return (paragraph.text ?? "").split("\n").length >= 3 ? lang : undefined;
}

function paragraphHtml(state: ApolloState, paragraph: Paragraph): string {
  const text = paragraph.text ?? "";
  const inline = renderMarkups(text, paragraph.markups ?? []);
  switch (paragraph.type) {
    case "H2":
    case "H3":
      return `<h3>${inline}</h3>`;
    case "H4":
      return `<h4>${inline}</h4>`;
    case "P":
      return text.trim() ? `<p>${inline}</p>` : "";
    case "BQ":
    case "PQ":
      return `<blockquote><p>${inline}</p></blockquote>`;
    case "PRE": {
      const language = codeLanguage(paragraph);
      const attribute = language ? ` data-code-block-lang="${escapeHtml(language)}"` : "";
      return `<pre${attribute}>${escapeHtml(text)}</pre>`;
    }
    case "IMG": {
      const id = paragraph.metadata?.id;
      if (!id) return "";
      const alt = escapeHtml(paragraph.metadata?.alt ?? "");
      const caption = text.trim() ? `<figcaption>${inline}</figcaption>` : "";
      return `<figure><img alt="${alt}" src="https://cdn-images-1.medium.com/max/1400/${id}" />${caption}</figure>`;
    }
    case "IFRAME": {
      const media = resolve<Record<string, unknown> | undefined>(
        state,
        paragraph.iframe?.mediaResource,
      );
      const src = String(media?.href ?? media?.iframeSrc ?? "");
      if (!src) return "";
      return `<iframe src="${escapeHtml(src)}" title="${escapeHtml(String(media?.title ?? ""))}"></iframe>`;
    }
    case "MIXTAPE_EMBED": {
      const href = paragraph.mixtapeMetadata?.href;
      if (!href) return text ? `<p>${inline}</p>` : "";
      const strong = (paragraph.markups ?? []).find(({ type }) => type === "STRONG");
      const label = strong ? text.slice(strong.start, strong.end) : text.split("\n")[0];
      return `<p><a href="${escapeHtml(href)}">${escapeHtml(label.trim() || href)}</a></p>`;
    }
    default:
      return text.trim() ? `<p>${inline}</p>` : "";
  }
}

/** Groups consecutive list items into <ul>/<ol>. */
function bodyHtml(state: ApolloState, paragraphs: Paragraph[]): string {
  let html = "";
  let list: "ul" | "ol" | undefined;
  for (const paragraph of paragraphs) {
    const itemList = paragraph.type === "ULI" ? "ul" : paragraph.type === "OLI" ? "ol" : undefined;
    if (list && itemList !== list) {
      html += `</${list}>`;
      list = undefined;
    }
    if (itemList) {
      if (!list) {
        html += `<${itemList}>`;
        list = itemList;
      }
      html += `<li>${renderMarkups(paragraph.text ?? "", paragraph.markups ?? [])}</li>`;
      continue;
    }
    html += paragraphHtml(state, paragraph);
  }
  if (list) html += `</${list}>`;
  return html;
}

export function parseSavedMediumPage(source: string): SavedPageResult {
  const state = apolloStateFromPage(source);
  if (!state) return { kind: "skipped", reason: "no Medium story data in the page" };

  const post = Object.entries(state).find(([key]) => key.startsWith("Post:"))?.[1];
  if (!post) return { kind: "skipped", reason: "no story in the page" };
  if (post.inResponseToPostResult) {
    return { kind: "skipped", reason: "response, not an article" };
  }

  const contentKey = Object.keys(post).find((key) => key.startsWith("content("));
  const content = contentKey
    ? (post[contentKey] as { isLockedPreviewOnly?: boolean; bodyModel?: { paragraphs?: unknown[] } })
    : undefined;
  if (!content?.bodyModel?.paragraphs?.length) {
    return { kind: "skipped", reason: "the page has no story text" };
  }
  if (content.isLockedPreviewOnly) {
    return { kind: "skipped", reason: "only a member preview was saved; save it while signed in" };
  }

  const paragraphs = content.bodyModel.paragraphs.map((value) => resolve<Paragraph>(state, value));
  const tags = ((post.tags as Ref[] | undefined) ?? [])
    .map((tag) => resolve<{ displayTitle?: string }>(state, tag)?.displayTitle)
    .filter((tag): tag is string => Boolean(tag));
  const url = new URL(String(post.mediumUrl));
  url.search = "";
  url.hash = "";
  const published = new Date(Number(post.firstPublishedAt));
  const updated = new Date(Number(post.latestPublishedAt));

  return {
    kind: "story",
    story: {
      title: String(post.title),
      url: url.href,
      pubDate: published,
      updated: Number.isNaN(updated.getTime()) ? undefined : updated,
      categories: tags,
      html: bodyHtml(state, paragraphs),
    },
  };
}
