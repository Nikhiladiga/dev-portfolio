/**
 * Imports Medium stories from the RSS feed into `src/content/posts/<slug>/`
 * as Markdown, with their images downloaded next to them.
 *
 * Usage:
 *   npm run content:import-medium                         # stories in the RSS feed
 *   npm run content:import-medium -- --feed f.xml         # from a saved feed file
 *   npm run content:import-medium -- --export export.zip  # every story, from
 *                                                         # Medium's data export
 *   npm run content:import-medium -- --saved "dir"        # stories saved from the
 *                                                         # browser (Save Page As)
 *   npm run content:import-medium -- --force              # overwrite existing posts
 *
 * Medium's feed only carries the latest 10 stories; the export (Settings →
 * Security and apps → Download your information) has all of them. The output
 * is a starting draft: review each post before publishing it.
 */
import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { load } from "cheerio";
import { XMLParser } from "fast-xml-parser";
import TurndownService from "turndown";
import { parseSavedMediumPage } from "./medium-page";

export const MEDIUM_FEED_URL = "https://medium.com/feed/@nikhiladigaz";
export const MEDIUM_PROFILE_URL = "https://nikhiladigaz.medium.com";

export interface MediumStory {
  title: string;
  url: string;
  pubDate: Date;
  updated?: Date;
  categories: string[];
  html: string;
}

export interface ConvertedStory {
  markdown: string;
  subtitle?: string;
  cover?: { url: string; alt: string };
  imageUrls: string[];
}

function text(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") {
    return String(value).trim();
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return text(record["#cdata"] ?? record["#text"]);
  }
  return "";
}

export function parseMediumStories(xml: string): MediumStory[] {
  const parsed = new XMLParser({
    ignoreAttributes: false,
    parseTagValue: false,
    cdataPropName: "#cdata",
  }).parse(xml) as { rss?: { channel?: { item?: unknown } } };
  const rawItems = parsed.rss?.channel?.item;
  const items = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];

  return items.flatMap((raw) => {
    const item = raw as Record<string, unknown>;
    const link = text(item.link);
    const html = text(item["content:encoded"]);
    const pubDate = new Date(text(item.pubDate));
    if (!link || !html || Number.isNaN(pubDate.getTime())) return [];
    const url = new URL(link);
    url.search = "";
    url.hash = "";
    const updated = new Date(text(item["atom:updated"]));
    const categories = item.category;
    return [
      {
        title: text(item.title),
        url: url.href,
        pubDate,
        updated: Number.isNaN(updated.getTime()) ? undefined : updated,
        categories: (Array.isArray(categories) ? categories : [categories])
          .map(text)
          .filter(Boolean),
        html,
      },
    ];
  });
}

export type ExportResult =
  | { kind: "story"; story: MediumStory }
  | { kind: "skipped"; file: string; reason: string };

const KEEP_ATTRIBUTES: Record<string, string[]> = {
  a: ["href"],
  img: ["src", "alt"],
  iframe: ["src", "title"],
  pre: ["data-code-block-lang"],
};

/**
 * Reads one post from Medium's data export (`posts/*.html`) and reshapes its
 * body into the same plain HTML the RSS feed carries, so both go through
 * mediumHtmlToMarkdown. Drafts and responses (replies to other stories, which
 * have no title) are skipped.
 */
export function parseMediumExport(html: string, file: string): ExportResult {
  const name = basename(file);
  if (name.startsWith("draft_")) return { kind: "skipped", file: name, reason: "draft" };

  const $ = load(html);
  const body = $('section[data-field="body"]').first();
  if (!body.length) return { kind: "skipped", file: name, reason: "no story body" };
  if (!body.find(".graf--title").length) {
    return { kind: "skipped", file: name, reason: "response, not an article" };
  }

  const title = ($("h1.p-name").first().text() || $("title").text()).trim();
  const published = new Date($("time.dt-published").attr("datetime") ?? "");
  const canonical = $("a.p-canonical").attr("href") ?? "";
  const storySlug = canonical ? new URL(canonical).pathname.split("/").filter(Boolean).at(-1) : undefined;
  if (!title || Number.isNaN(published.getTime()) || !storySlug) {
    return { kind: "skipped", file: name, reason: "missing title, date or link" };
  }

  // Link cards become a plain link to the story they point at.
  body.find(".graf--mixtapeEmbed").each((_index, node) => {
    const card = $(node);
    const link = card.find("a.markup--mixtapeEmbed-anchor").first();
    const href = link.attr("href") ?? card.find("a[href]").first().attr("href");
    const label = (link.find("strong").first().text() || link.text() || href || "").trim();
    card.replaceWith(href ? `<p><a href="${href}">${$("<i>").text(label).html()}</a></p>` : "");
  });

  // Medium guesses a language for code blocks it wasn't told about, often
  // wrongly for one-line shell commands; trust the guess only for real code.
  body.find("pre").each((_index, node) => {
    const pre = $(node);
    const mode = pre.attr("data-code-block-mode");
    const lines = pre.html()?.split(/<br\s*\/?>/).length ?? 1;
    if (mode !== "2" && lines < 3) pre.removeAttr("data-code-block-lang");
  });

  // Section breaks: drop the divider before the first section, keep the rest.
  body.find("hr.section-divider").first().remove();
  body.find("hr").each((_index, node) => {
    $(node).replaceWith("<hr>");
  });

  // Unwrap layout containers and strip Medium's classes and ids.
  let previous = -1;
  while (body.find("section, div, span").length !== previous) {
    previous = body.find("section, div, span").length;
    body.find("section, div, span").each((_index, node) => {
      $(node).replaceWith($(node).contents());
    });
  }
  body.find("*").each((_index, node) => {
    if (node.type !== "tag") return;
    const keep = KEEP_ATTRIBUTES[node.name] ?? [];
    for (const attribute of Object.keys(node.attribs)) {
      if (!keep.includes(attribute)) delete node.attribs[attribute];
    }
  });
  body.find("a:empty").remove();

  return {
    kind: "story",
    story: {
      title,
      url: `${MEDIUM_PROFILE_URL}/${storySlug}`,
      pubDate: published,
      categories: [],
      html: (body.html() ?? "").trim(),
    },
  };
}

/** Story files from an export .zip or an already unzipped export folder. */
export async function readExport(path: string): Promise<Array<{ file: string; html: string }>> {
  let root = path;
  let cleanup: string | undefined;
  if (statSync(path).isFile()) {
    cleanup = await mkdtemp(join(tmpdir(), "medium-export-"));
    execFileSync("unzip", ["-q", path, "-d", cleanup]);
    root = cleanup;
  }
  try {
    const postsDir = existsSync(join(root, "posts")) ? join(root, "posts") : root;
    const files = (await readdir(postsDir)).filter((file) => file.endsWith(".html")).sort();
    return await Promise.all(
      files.map(async (file) => ({ file, html: await readFile(join(postsDir, file), "utf8") })),
    );
  } finally {
    if (cleanup) await rm(cleanup, { recursive: true, force: true });
  }
}

/** Pages saved from the browser: one .html file, or a folder of them. */
export async function readSavedPages(
  path: string,
): Promise<Array<{ file: string; source: string }>> {
  const files = statSync(path).isFile()
    ? [path]
    : (await readdir(path))
        .filter((file) => /\.(html?|json)$/i.test(file))
        .sort()
        .map((file) => join(path, file));
  return Promise.all(
    files.map(async (file) => ({ file: basename(file), source: await readFile(file, "utf8") })),
  );
}

/** `goodbye-docker-c70415a4b144` → `goodbye-docker` */
export function slugFromMediumUrl(url: string): string {
  const last = new URL(url).pathname.split("/").filter(Boolean).at(-1) ?? "";
  return last.replace(/-[0-9a-f]{8,16}$/, "");
}

/** Ask Medium's CDN for a 1400px rendition: 2x the reading column. */
export function largeImageUrl(url: string): string {
  return url.replace(
    /^(https:\/\/cdn-images-\d+\.medium\.com\/)max\/\d+\//,
    "$1max/1400/",
  );
}

function isTrackingPixel(src: string): boolean {
  return src.includes("medium.com/_/stat");
}

function embedFromIframe(src: string, title: string): string {
  let embed: URL;
  try {
    embed = new URL(src);
  } catch {
    return "";
  }
  const target =
    embed.hostname === "cdn.embedly.com"
      ? (embed.searchParams.get("url") ?? embed.searchParams.get("src"))
      : src;
  if (!target) return "";
  const provider = embed.searchParams.get("display_name") ?? "";

  if (/datawrapper\.dwcdn\.net/.test(target)) {
    return `<iframe src="${target}" title="${title || "Chart"}" loading="lazy" class="article-embed" height="420"></iframe>`;
  }
  const youtube = target.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/);
  if (youtube) {
    return `<iframe src="https://www.youtube-nocookie.com/embed/${youtube[1]}" title="${title || "YouTube video"}" loading="lazy" class="article-embed article-embed--video" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
  }
  const tenor = target.match(/tenor\.com\/view\/[\w-]*?(\d+)$/);
  if (tenor) {
    return `<iframe src="https://tenor.com/embed/${tenor[1]}" title="${title || "Animated GIF"}" loading="lazy" class="article-embed article-embed--video"></iframe>`;
  }
  if (/\.(gif|webp|png|jpe?g)(\?|$)/i.test(target) || provider === "Giphy") {
    return `![${title || "Animated GIF"}](${target})`;
  }
  if (/^https:\/\/medium\.com\/media\//.test(target)) {
    // The export only keeps Medium's own embed proxy, not the original URL.
    return `> [Embedded content on Medium](${target}) <!-- TODO: replace with the original embed -->`;
  }
  const label = provider || new URL(target).hostname.replace(/^www\./, "");
  return `> [View on ${label}](${target})`;
}

const SHELL_COMMANDS =
  /^(\$\s+)?(npm|npx|yarn|pnpm|bun|pip3?|pipx|uv|poetry|brew|git|docker|kubectl|curl|wget|cd|ls|mkdir|rm|cp|mv|cat|echo|export\s+[A-Za-z_]\w*=|sudo|apt(-get)?|chmod|touch|aws|awslocal|localstack|python3?|node|go|cargo|make|container|ssh|scp)\b/;

/**
 * True when every line is a shell command, or a continuation (\) of one.
 * Medium labels these with whatever it guesses, often CSS or SQL.
 */
export function isShellCommands(code: string): boolean {
  const lines = code.split("\n").map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return false;
  let continued = false;
  for (const line of lines) {
    if (!continued && !SHELL_COMMANDS.test(line) && !line.startsWith("#")) return false;
    continued = line.endsWith("\\");
  }
  return true;
}

/** True when the block is nothing but a Markdown (GFM) table. */
export function isMarkdownTable(code: string): boolean {
  const lines = code.trim().split("\n").map((line) => line.trim());
  return (
    lines.length >= 2 &&
    lines.every((line) => line.startsWith("|") && line.endsWith("|")) &&
    /^\|(\s*:?-{3,}:?\s*\|)+$/.test(lines[1])
  );
}

/**
 * Converts the HTML of a Medium story to Markdown. Medium's "title" and
 * "subtitle" styles (h3/h4) are shifted down so the page's own <h1> stays the
 * only top-level heading. A leading figure becomes the cover image and a
 * leading subtitle becomes the description.
 */
export function mediumHtmlToMarkdown(
  html: string,
  title: string,
  resolveImage: (url: string) => string = (url) => url,
): ConvertedStory {
  // Medium separates code lines with <br>; turn them into real newlines.
  let body = html.replace(/<pre([^>]*)>([\s\S]*?)<\/pre>/g, (_match, attributes, code) =>
    `<pre${attributes}>${String(code).replace(/<br\s*\/?>/g, "\n")}</pre>`,
  );

  const leading = () => body.trimStart();
  const titleMatch = leading().match(/^<h3>([\s\S]*?)<\/h3>/);
  if (titleMatch && stripTags(titleMatch[1]) === title.trim()) {
    body = leading().slice(titleMatch[0].length);
  }

  let cover: ConvertedStory["cover"];
  const figureMatch = leading().match(/^<figure>([\s\S]*?)<\/figure>/);
  if (figureMatch) {
    const src = figureMatch[1].match(/<img[^>]*src="([^"]+)"/)?.[1];
    if (src) {
      const alt = decodeEntities(figureMatch[1].match(/<img[^>]*alt="([^"]*)"/)?.[1] ?? "");
      const caption = stripTags(figureMatch[1].match(/<figcaption>([\s\S]*?)<\/figcaption>/)?.[1] ?? "");
      cover = { url: largeImageUrl(decodeEntities(src)), alt: alt || caption || title };
      body = leading().slice(figureMatch[0].length);
    }
  }

  let subtitle: string | undefined;
  const subtitleMatch = leading().match(/^<h4>([\s\S]*?)<\/h4>/);
  if (subtitleMatch) {
    subtitle = stripTags(subtitleMatch[1]);
    body = leading().slice(subtitleMatch[0].length);
  }

  const imageUrls: string[] = [];
  const turndown = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
    emDelimiter: "_",
    strongDelimiter: "**",
  });

  turndown.addRule("mediumHeadings", {
    filter: ["h3", "h4"],
    replacement: (content, node) =>
      `\n\n${node.nodeName === "H3" ? "##" : "###"} ${content.trim()}\n\n`,
  });

  turndown.addRule("codeBlocks", {
    filter: "pre",
    replacement: (_content, node) => {
      const element = node as HTMLElement;
      const code = (element.textContent ?? "").replace(/\n+$/, "");
      // Medium has no tables, so authors paste Markdown tables into code
      // blocks. Markdown renders them, so unwrap them into real tables.
      if (isMarkdownTable(code)) return `\n\n${code.trim()}\n\n`;
      const language = isShellCommands(code)
        ? "bash"
        : (element.getAttribute("data-code-block-lang") ?? "");
      const fence = code.includes("```") ? "````" : "```";
      return `\n\n${fence}${language}\n${code}\n${fence}\n\n`;
    },
  });

  turndown.addRule("images", {
    filter: "img",
    replacement: (_content, node) => {
      const element = node as HTMLElement;
      const src = element.getAttribute("src") ?? "";
      if (!src || isTrackingPixel(src)) return "";
      const url = largeImageUrl(src);
      imageUrls.push(url);
      const alt = (element.getAttribute("alt") ?? "").replace(/[[\]]/g, "");
      return `![${alt}](${resolveImage(url)})`;
    },
  });

  // A figure becomes the image line followed directly by an italic caption
  // line. The article styles render that italic line as the caption.
  turndown.addRule("figures", {
    filter: "figure",
    replacement: (content, node) => {
      const caption = (node as HTMLElement).querySelector("figcaption");
      const captionText = caption ? (caption.textContent ?? "").trim() : "";
      const media = content.replace(/\n+/g, "\n").trim();
      if (!media) return "";
      if (!captionText) return `\n\n${media}\n\n`;
      // The caption's own text was already rendered into `content` by the
      // figcaption rule below, so only the italic line is added here.
      return `\n\n${media.split("\n")[0]}\n_${captionText.replace(/_/g, "\\_")}_\n\n`;
    },
  });
  turndown.addRule("figcaption", {
    filter: "figcaption",
    replacement: () => "",
  });

  turndown.addRule("embeds", {
    filter: "iframe",
    replacement: (_content, node) => {
      const element = node as HTMLElement;
      const embed = embedFromIframe(
        element.getAttribute("src") ?? "",
        element.getAttribute("title") ?? "",
      );
      return embed ? `\n\n${embed}\n\n` : "";
    },
  });

  const markdown = turndown
    .turndown(body)
    // Medium sprinkles non-breaking spaces through its prose.
    .replace(/\u00a0/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return {
    markdown: `${markdown}\n`,
    subtitle: subtitle || undefined,
    cover,
    imageUrls: cover ? [cover.url, ...imageUrls] : imageUrls,
  };
}

function decodeEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function stripTags(value: string): string {
  return decodeEntities(value.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
}

/** First paragraph, cut at a word boundary to suit a meta description. */
export function describe(markdownBody: string, limit = 160): string {
  const paragraph =
    markdownBody
      .split(/\n{2,}/)
      .map((block) => block.trim())
      .find((block) => block && !/^(#|!\[|>|```|<|-\s|\d+\.\s)/.test(block)) ?? "";
  const plain = paragraph
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    // Keep escaped characters (Docker\* → Docker*), drop formatting marks.
    .replace(/\\(.)/g, (_match, char: string) => `\u0000${char.charCodeAt(0)}\u0000`)
    .replace(/[*_`]/g, "")
    .replace(/\u0000(\d+)\u0000/g, (_match, code: string) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= limit) return plain;
  const cut = plain.slice(0, limit - 1);
  return `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

/** Names Medium's tags get wrong when title-cased word by word. */
const TAG_WORDS: Record<string, string> = {
  ai: "AI",
  aws: "AWS",
  ci: "CI",
  javascript: "JavaScript",
  javafx: "JavaFX",
  typescript: "TypeScript",
  nodejs: "Node.js",
  postgresql: "PostgreSQL",
  openai: "OpenAI",
  openfeature: "OpenFeature",
  readyset: "ReadySet",
  websocket: "WebSocket",
  github: "GitHub",
  ios: "iOS",
  macos: "macOS",
  reactjs: "React",
  vitejs: "Vite",
  mcp: "MCP",
  ndt: "NDT",
  flagd: "flagd",
  http: "HTTP",
  cloudwatch: "CloudWatch",
  langchain: "LangChain",
  launch4j: "launch4j",
};

export function titleCaseTag(category: string): string {
  return category
    .split(/[-\s]+/)
    .filter(Boolean)
    .map((word) => TAG_WORDS[word.toLowerCase()] ?? word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/avif": "avif",
};

async function download(url: string): Promise<{ bytes: Buffer; extension: string }> {
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (portfolio content importer)" },
  });
  if (!response.ok) throw new Error(`Downloading ${url} failed: ${response.status}`);
  const type = (response.headers.get("content-type") ?? "").split(";")[0].trim();
  const extension = EXTENSIONS[type] ?? url.match(/\.(\w{3,4})(\?|$)/)?.[1] ?? "jpg";
  return { bytes: Buffer.from(await response.arrayBuffer()), extension };
}

function yamlString(value: string): string {
  return JSON.stringify(value);
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

interface SnapshotArticle {
  id: string;
  url: string;
  tags: string[];
}

export async function importStory(
  story: MediumStory,
  options: { outDir: string; snapshot: SnapshotArticle[]; force: boolean },
): Promise<string | undefined> {
  const known = options.snapshot.find(
    (article) => slugFromMediumUrl(article.url) === slugFromMediumUrl(story.url),
  );
  const slug = known?.id ?? slugFromMediumUrl(story.url);
  const postDir = join(options.outDir, slug);
  if (existsSync(join(postDir, "index.md")) && !options.force) return undefined;

  // First pass collects the image URLs, second pass writes local paths.
  const { imageUrls } = mediumHtmlToMarkdown(story.html, story.title);
  await mkdir(postDir, { recursive: true });
  const localNames = new Map<string, string>();
  let counter = 0;
  for (const url of new Set(imageUrls)) {
    if (!/^https:\/\/cdn-images-\d+\.medium\.com\//.test(url)) continue;
    const { bytes, extension } = await download(url);
    counter += 1;
    const name = `image-${String(counter).padStart(2, "0")}.${extension}`;
    await writeFile(join(postDir, name), bytes);
    localNames.set(url, `./${name}`);
  }

  const converted = mediumHtmlToMarkdown(
    story.html,
    story.title,
    (url) => localNames.get(url) ?? url,
  );
  const tags = known?.tags.length
    ? known.tags
    : story.categories.slice(0, 4).map(titleCaseTag);
  const description = converted.subtitle ?? describe(converted.markdown);
  const coverPath = converted.cover ? localNames.get(converted.cover.url) : undefined;

  const frontmatter = [
    "---",
    `title: ${yamlString(story.title)}`,
    `description: ${yamlString(description)}`,
    `pubDate: ${isoDate(story.pubDate)}`,
    story.updated && isoDate(story.updated) !== isoDate(story.pubDate)
      ? `updatedDate: ${isoDate(story.updated)}`
      : undefined,
    `tags: [${tags.map(yamlString).join(", ")}]`,
    coverPath ? `cover: ${yamlString(coverPath)}` : undefined,
    coverPath && converted.cover ? `coverAlt: ${yamlString(converted.cover.alt)}` : undefined,
    `mediumUrl: ${yamlString(story.url)}`,
    "---",
  ].filter((line) => line !== undefined);

  await writeFile(
    join(postDir, "index.md"),
    `${frontmatter.join("\n")}\n\n${converted.markdown}`,
  );
  return slug;
}

async function main(argv: string[]) {
  const option = (name: string) =>
    argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined;
  const feedArgument = option("--feed");
  const exportArgument = option("--export");
  const savedArgument = option("--saved");
  const force = argv.includes("--force");
  const snapshot = JSON.parse(
    await readFile(resolve("src/content/articles/snapshot.json"), "utf8"),
  ) as SnapshotArticle[];
  const outDir = resolve("src/content/posts");

  let stories: MediumStory[];
  if (savedArgument) {
    stories = [];
    for (const { file, source } of await readSavedPages(resolve(savedArgument))) {
      const result = parseSavedMediumPage(source);
      if (result.kind === "story") stories.push(result.story);
      else console.log(`skipped   ${file} (${result.reason})`);
    }
  } else if (exportArgument) {
    stories = [];
    for (const { file, html } of await readExport(resolve(exportArgument))) {
      const result = parseMediumExport(html, file);
      if (result.kind === "story") stories.push(result.story);
      else console.log(`skipped   ${result.file} (${result.reason})`);
    }
  } else {
    const xml = feedArgument
      ? await readFile(resolve(feedArgument), "utf8")
      : await (await fetch(MEDIUM_FEED_URL)).text();
    stories = parseMediumStories(xml);
  }

  for (const story of stories) {
    const slug = await importStory(story, { outDir, snapshot, force });
    console.log(slug ? `imported  ${slug}` : `skipped   ${slugFromMediumUrl(story.url)} (exists; pass --force)`);
    if (slug && story.html.includes("medium.com/media/")) {
      console.log(`          ${slug} has embeds Medium's export can't resolve; search it for TODO`);
    }
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url;

if (isDirectExecution) {
  await main(process.argv.slice(2));
}
