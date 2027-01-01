import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterAll, beforeAll, expect, it } from "vitest";
import { studio } from "../../studio/server";

const root = mkdtempSync(join(tmpdir(), "studio-test-"));
const handler = studio({ root, refreshContent: async () => {} });
const server = createServer((req, res) => handler(req, res, () => res.end()));
let origin: string;
beforeAll(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address && typeof address !== "string") origin = "http://127.0.0.1:" + address.port;
});
afterAll(() => {
  server.close();
  rmSync(root, { recursive: true, force: true });
});

const draft = { id: "writing", title: "Writing", description: "A test", pubDate: "2026-01-12" };
function request(path: string, data?: unknown, from = origin) {
  return fetch(origin + "/studio/api/" + path, {
    method: data ? "POST" : "GET",
    headers: { origin: from, "x-studio": "1", "content-type": "application/json" },
    body: JSON.stringify(data),
  });
}

it("creates drafts only and refuses duplicate slugs, invalid paths and cross-origin writes", async () => {
  expect((await request("create", draft, "https://example.com")).status).toBe(403);
  expect((await request("create", { ...draft, id: "../outside" })).status).toBe(400);
  const post = await (await request("create", { ...draft, draft: false })).json();
  expect(post.draft).toBe(true);
  expect((await request("create", draft)).status).toBe(409);
});

it("preserves article metadata and Markdown, and never overwrites newer edits", async () => {
  await request("create", { ...draft, id: "second" });
  const file = join(root, "second/index.md");
  const source =
    "---\ntitle: Example\ndescription: An example\npubDate: 2026-01-01\n# Keep this comment\ncustom: 3\n---\n\n<iframe></iframe>\n\n~~~js\nfoo()\n~~~\n";
  writeFileSync(file, source);
  const post = await (await request("posts/second")).json();
  const update = { ...post, title: "Changed", body: post.body + "\n\nMore text.", draft: true };
  expect((await request("posts/second", update)).status).toBe(200);
  const expected = source.replace("title: Example", 'title: "Changed"') + "\nMore text.\n";
  expect(readFileSync(file, "utf8")).toBe(expected);
  expect((await request("posts/second", post)).status).toBe(409);
  expect(readFileSync(file, "utf8")).toBe(expected);
});
