import { z } from "astro/zod";
import { edits, fields, image, slug } from "../fields";
import { TOPICS } from "../../src/lib/topics";

const json = (data, status = 200) => Response.json(data, { status });
const missing = () => json({ error: "Draft or image not found." }, 404);
const conflict = () => json({ error: "This draft has changed. Copy your edits before reloading." }, 409);
const create = fields.extend({ id: slug, pubDate: z.iso.date() });
const formats = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
};

function format(bytes) {
  const prefix = String.fromCharCode(...bytes.subarray(0, 16));
  if (prefix.startsWith("\x89PNG\r\n\x1a\n")) return "png";
  if (prefix.startsWith("\xff\xd8\xff")) return "jpeg";
  if (/^GIF8[79]a/.test(prefix)) return "gif";
  if (prefix.startsWith("RIFF") && prefix.slice(8, 12) === "WEBP") return "webp";
  if (/^ftypavi[fs]/.test(prefix.slice(4))) return "avif";
}

async function upload(request, db, id) {
  const bytes = new Uint8Array(await request.arrayBuffer());
  const type = format(bytes);
  if (!type) return json({ error: "Choose a PNG, JPEG, GIF, WebP or AVIF." }, 400);
  if (!(await db.prepare("SELECT 1 FROM drafts WHERE id = ?").bind(id).first())) return missing();
  const name = crypto.randomUUID() + "." + type;
  // Each D1 row must fit under 2 MB. The batch commits all pieces together.
  const parts = [];
  const size = 1_000_000;
  for (let i = 0; i < bytes.length; i += size) {
    parts.push(
      db
        .prepare("INSERT INTO images VALUES (?, ?, ?, ?)")
        .bind(id, name, parts.length, bytes.slice(i, i + size).buffer),
    );
  }
  await db.batch(parts);
  return json({ src: "./" + name });
}

export async function getImage(db, id, name) {
  image.parse(name);
  const parts = await db
    .prepare("SELECT bytes FROM images WHERE draft = ? AND name = ? ORDER BY part")
    .bind(id, name)
    .raw();
  if (!parts.length) return missing();
  return new Response(new Blob(parts.map(([bytes]) => new Uint8Array(bytes))), {
    headers: { "Content-Type": formats[name.split(".").pop().toLowerCase()] },
  });
}

export async function imageNames(db, id) {
  const rows = await db.prepare("SELECT name FROM images WHERE draft = ? AND part = 0").bind(id).raw();
  return rows.map(([name]) => name);
}

export async function draftAPI(request, db, path) {
  const get = request.method === "GET";
  const [action, id, name, ...extra] = path.split("/");
  if (extra.length || (id !== undefined && !slug.safeParse(id).success)) return missing();
  if (get && action === "image" && id && name) return getImage(db, id, name);
  if (name !== undefined) return missing();
  if (request.headers.get("X-Studio") !== "1") return json({ error: "Missing studio header." }, 403);

  if (get && path === "posts") {
    const { results } = await db
      .prepare(
        `SELECT id, json_extract(data,'$.title') AS title,
      json_extract(data,'$.pubDate') AS pubDate FROM drafts ORDER BY pubDate DESC, id`,
      )
      .all();
    return json({ posts: results.map((post) => ({ ...post, draft: true })), topics: TOPICS, hosted: true });
  }
  if (get && action === "posts" && id) {
    const row = await db.prepare("SELECT * FROM drafts WHERE id = ?").bind(id).first();
    return row ? json({ ...JSON.parse(row.data), id, revision: row.revision }) : missing();
  }
  if (get && action === "images" && id) {
    return json(await imageNames(db, id));
  }
  if (get) return missing();
  const limit = action === "image" ? 12 * 1024 * 1024 : 1_900_000;
  const length = request.headers.get("Content-Length");
  if (!length || Number(length) > limit) return json({ error: "File or draft is too large." }, 413);
  if (action === "image" && id) return upload(request, db, id);

  const revision = crypto.randomUUID();
  if (path === "create") {
    const { id, ...meta } = create.parse(await request.json());
    const post = { ...meta, draft: true, tags: [], topics: [], body: "" };
    const result = await db
      .prepare("INSERT OR IGNORE INTO drafts VALUES (?, ?, ?)")
      .bind(id, revision, JSON.stringify(post))
      .run();
    return result.meta.changes
      ? json({ ...post, revision, id })
      : json({ error: "That slug is taken." }, 409);
  }
  if (action === "posts" && id) {
    const { revision: previous, ...data } = edits.parse(await request.json());
    if (data.cover) {
      const name = image.parse(data.cover.replace(/^\.\//, ""));
      if (
        !(await db
          .prepare("SELECT 1 FROM images WHERE draft = ? AND name = ? AND part = 0")
          .bind(id, name)
          .first())
      )
        return missing();
      data.coverAlt ??= "";
    }
    const result = await db
      .prepare(
        `UPDATE drafts SET revision = ?, data = json_set(?, '$.pubDate', json_extract(data, '$.pubDate'))
      WHERE id = ? AND revision = ?`,
      )
      .bind(revision, JSON.stringify({ ...data, draft: true }), id, previous)
      .run();
    return result.meta.changes ? json({ revision }) : conflict();
  }
  return missing();
}
