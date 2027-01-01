import MarkdownIt from "markdown-it";
import { image, slug } from "./fields";
import { markdown } from "./article.js";

const parser = new MarkdownIt();
export function requirePublish(condition, message, status = 409) {
  if (!condition) throw Object.assign(new Error(message), { publishError: true, status });
}

// Use Markdown tokens so code samples and discarded uploads stay out of the commit.
export function snapshot(post, available, published = null) {
  slug.parse(post.id);
  requirePublish(post.body.trim(), "Write something before publishing.", 400);
  const files = new Set();
  function add(src) {
    const name = src.replace(/^\.\//, "");
    requirePublish(
      image.safeParse(name).success && available.includes(name),
      "Missing or invalid image: " + src,
      400,
    );
    files.add(name);
  }
  if (post.cover) add(post.cover);
  for (const token of parser.parse(post.body, {})) {
    for (const child of token.children ?? []) {
      if (child.type !== "image") continue;
      const src = child.attrGet("src");
      if (!/^https:\/\//i.test(src)) add(src);
    }
  }
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
  const pubDate = published?.date ?? (post.draft ? today : post.pubDate);
  const source = markdown({
    ...post,
    pubDate,
    ...(published || !post.draft ? { updatedDate: today } : {}),
    draft: false,
  });
  return {
    id: post.id,
    revision: post.revision,
    pubDate,
    source,
    images: [...files],
    directory: "src/content/posts/" + post.id,
    url: "https://nikhiladiga.in/articles/" + post.id + "/",
  };
}
