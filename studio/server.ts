import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "astro/zod";
import { createPostSchema } from "../src/content.schema";
import { TOPICS } from "../src/lib/topics";
import { slug, image, fields, edits } from "./fields";
import { snapshot } from "./publication.js";

const schema = createPostSchema(() => z.string());

function check(ok: unknown, message: string, status = 400): asserts ok {
  if (!ok) throw Object.assign(new Error(message), { status });
}

function read(root: string, id: string) {
  const dir = join(root, slug.parse(id));
  const path = join(dir, "index.md");
  check(lstatSync(dir).isDirectory() && lstatSync(path).isFile(), "Invalid article path.");
  const source = readFileSync(path, "utf8");
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(source);
  check(match, "Missing article metadata.");
  const metadata = parse(match[1]);
  const data = schema.parse(metadata);
  const revision = createHash("sha256").update(source).digest("hex");
  const post = {
    ...data,
    id,
    revision,
    pubDate: String(metadata.pubDate),
    body: source
      .slice(match[0].length)
      .replace(/^\r?\n/, "")
      .replace(/\r?\n$/, ""),
  };
  return { post, dir, path, header: match[1], newline: source.includes("\r\n") ? "\r\n" : "\n" };
}

function save(root: string, id: string, input: unknown) {
  const { revision, body, ...changes } = edits.parse(input);
  const article = read(root, id);
  const { post, dir, path, newline } = article;
  check(revision === post.revision, "This file changed on disk. Copy your edits before reloading.", 409);
  if (changes.cover) {
    const name = image.parse(changes.cover.replace(/^\.\//, ""));
    check(lstatSync(join(dir, name)).isFile(), "Cover image not found.");
  }
  // Leave untouched YAML, including comments, dates and unknown fields, verbatim.
  let header = article.header;
  for (const [key, value] of Object.entries(changes)) {
    if (JSON.stringify(post[key as keyof typeof post]) === JSON.stringify(value)) continue;
    const line = new RegExp("^" + key + ":.*$", "m");
    const replacement = key + ": " + JSON.stringify(value);
    header = line.test(header) ? header.replace(line, () => replacement) : header + newline + replacement;
  }
  const updated = schema.parse(parse(header));
  check(updated.draft === post.draft, "Cannot change publication status.");
  const source = ["---", header, "---", "", body.replace(/\r?\n/g, newline), ""].join(newline);
  const tmp = join(dir, "." + randomUUID() + ".tmp");
  try {
    writeFileSync(tmp, source, { flag: "wx" });
    renameSync(tmp, path);
  } finally {
    rmSync(tmp, { force: true });
  }
  return { revision: createHash("sha256").update(source).digest("hex") };
}

async function payload(req: IncomingMessage, limit: number) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    check(size <= limit, "File is too large.", 413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function studio({
  root = join(process.cwd(), "src/content/posts"),
  refreshContent,
}: {
  root?: string;
  refreshContent: () => Promise<void>;
}) {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const route = req.url?.split("?")[0] ?? "";
    if (route !== "/studio" && route !== "/studio/" && !route.startsWith("/studio/api/")) return next();
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    function json(value: unknown) {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(value));
    }
    try {
      const { host, origin } = req.headers;
      check(
        ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "") &&
          /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host ?? ""),
        "Local access only.",
        403,
      );
      const get = req.method === "GET";
      const base = "http://" + host;
      check(!origin || origin === base, "Local access only.", 403);
      if (get && !route.includes("/api/")) {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        return res.end(readFileSync("studio/index.html"));
      }
      const [, , , action, id, filename, ...extra] = route.split("/");
      check(!extra.length, "Unknown route.", 404);
      if (get && action === "image") {
        const { dir } = read(root, id);
        const path = join(dir, image.parse(filename));
        check(lstatSync(path).isFile(), "Invalid image.");
        res.setHeader(
          "Content-Type",
          "image/" + filename.split(".").pop()!.toLowerCase().replace(/^jpg$/, "jpeg"),
        );
        return res.end(readFileSync(path));
      }
      check(req.headers["x-studio"] === "1", "Missing studio header.", 403);
      if (get && action === "posts" && !id) {
        const posts = readdirSync(root, { withFileTypes: true })
          .filter((d) => d.isDirectory() && existsSync(join(root, d.name, "index.md")))
          .map((d) => {
            const { id, title, draft, pubDate } = read(root, d.name).post;
            return { id, title, draft, pubDate };
          })
          .sort((a, b) => Number(b.draft) - Number(a.draft) || b.pubDate.localeCompare(a.pubDate));
        return json({ posts, topics: TOPICS });
      }
      if (get && action === "posts" && id) return json(read(root, id).post);
      check(req.method === "POST" && origin === base, "Same-origin POST required.", 403);
      if (action === "preview") {
        // A save can finish before Astro's file watcher has seen the new content.
        await refreshContent();
        return json({ ready: true });
      }
      if (action === "image") {
        const bytes = await payload(req, 12 * 1024 * 1024);
        const { default: sharp } = await import("sharp");
        const { format } = await sharp(bytes).metadata();
        check(
          ["jpeg", "png", "webp", "gif", "heif"].includes(format),
          "Choose a PNG, JPEG, GIF, WebP or AVIF.",
        );
        const name = "image-" + randomUUID().slice(0, 12) + "." + (format === "heif" ? "avif" : format);
        writeFileSync(join(read(root, id).dir, name), bytes, { flag: "wx" });
        return json({ src: "./" + name });
      }
      const input = JSON.parse((await payload(req, 2 * 1024 * 1024)).toString());
      if (action === "review" && id) {
        const { post, dir } = read(root, id);
        check(input.revision === post.revision, "Draft changed. Reload before reviewing.", 409);
        const files = readdirSync(dir, { withFileTypes: true }).filter((file) => file.isFile());
        return json({ live: false, plan: snapshot(post, files.map((file) => file.name)) });
      }
      if (action === "create") {
        const id = slug.parse(input.id);
        const data = fields.parse(input);
        const dir = join(root, id);
        check(!existsSync(dir), "That article slug is taken. Choose another.", 409);
        const header = [
          "---",
          "title: " + JSON.stringify(data.title),
          "description: " + JSON.stringify(data.description),
          "pubDate: " + z.iso.date().parse(input.pubDate),
          "draft: true",
          "---",
          "",
          "",
        ];
        mkdirSync(dir);
        writeFileSync(join(dir, "index.md"), header.join("\n"), { flag: "wx" });
        return json(read(root, id).post);
      }
      if (action === "posts" && id) return json(save(root, id, input));
      check(false, "Unknown route.", 404);
    } catch (err: any) {
      res.statusCode = err.status ?? 400;
      const issue = err.issues?.[0];
      json({
        error: issue ? [issue.path.join("."), issue.message].filter(Boolean).join(" — ") : err.message,
      });
    }
  };
}
