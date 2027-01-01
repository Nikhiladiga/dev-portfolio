import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { exportPKCS8, generateKeyPair, jwtVerify } from "jose";
import { expect, it, vi } from "vitest";
import { publication } from "../../studio/cloud/publish";
import { github, livePublishing } from "../../studio/cloud/github";
import { snapshot } from "../../studio/publication";

const id = "test-post";
const draft = {
  title: "Test: One",
  description: "A private draft",
  pubDate: "2020-01-01",
  draft: true,
  tags: [],
  topics: [],
  cover: "./cover.png",
  coverAlt: "A cover",
  body: "![Cover](./cover.png)\n\n![Photo][pic]\n\n[pic]: ./photo.jpg\n\n```md\n![](./private.png)\n```",
};
const images = ["cover.png", "photo.jpg", "private.png"];

// Keep the real D1 SQL and atomic update conditions in the test.
function database() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync("studio/cloud/schema.sql", "utf8"));
  sql.prepare("INSERT INTO drafts VALUES (?, ?, ?)").run(id, "v1", JSON.stringify(draft));
  for (const name of images)
    sql.prepare("INSERT INTO images VALUES (?, ?, 0, ?)").run(id, name, Buffer.from(name));
  return {
    sql,
    prepare(query: string) {
      const statement = sql.prepare(query);
      return {
        bind(...values: string[]) {
          return {
            first(key?: string) {
              const row = statement.get(...values);
              return key ? row?.[key] : row;
            },
            raw: () => statement.all(...values).map(Object.values),
            run: () => ({ meta: statement.run(...values) }),
          };
        },
      };
    },
  };
}

function repository() {
  const pr = {
    state: "open",
    merged: false,
    number: 42,
    node_id: "PR",
    head: { sha: "head" },
    base: { ref: "master" },
    merge_commit_sha: "merged",
  };
  const state = {
    branch: "",
    lostResponse: false,
    conclusion: "",
    existing: null as null | { name: string; sha: string }[],
  };
  const rest = vi.fn(async (path: string, body?: Record<string, unknown>) => {
    if (path === "/commits/master") return { sha: "base", commit: { tree: { sha: "tree" } } };
    if (path.startsWith("/contents/")) return state.existing;
    if (path === "/git/blobs") return { sha: body?.encoding === "utf-8" ? "article" : "asset" };
    if (path === "/git/trees") return { sha: "next" };
    if (path === "/git/commits") return { sha: "head" };
    if (path.startsWith("/git/ref/heads/")) return state.branch ? { object: { sha: "head" } } : null;
    if (path === "/git/refs") {
      state.branch = String(body?.ref).slice("refs/heads/".length);
      return {};
    }
    if (path === "/pulls" && state.lostResponse) throw new Error("Dropped response");
    if (path.startsWith("/pulls?")) return [{ ...pr, auto_merge: null }];
    if (path === "/pulls") return { ...pr, auto_merge: null };
    if (path === "/pulls/42") return pr;
    if (path.startsWith("/actions/"))
      return {
        workflow_runs: [
          {
            status: state.conclusion ? "completed" : "in_progress",
            conclusion: state.conclusion,
            head_sha: pr.merged ? "merged" : "head",
            head_branch: pr.merged ? "master" : state.branch,
          },
        ],
      };
    throw Error("Unexpected call " + path);
  });
  return { pr, state, rest };
}

it("builds a public copy with only referenced images and rejects missing or unsafe paths", () => {
  const plan = snapshot({ ...draft, id, revision: "v1" }, images);
  expect(plan.images).toEqual(images.slice(0, 2));
  expect(plan.source).toContain("draft: false");
  expect(plan.source).not.toContain("revision:");
  expect(plan.source).not.toContain(draft.pubDate);
  expect(() => snapshot({ ...draft, id }, ["cover.png"])).toThrow("Missing or invalid image");
  expect(() => snapshot({ ...draft, id: "../other" }, images)).toThrow();
  expect(() => snapshot({ ...draft, id, body: "![](../outside.png)" }, images)).toThrow();
});

it("never calls GitHub for local reviews, disabled publishing or stale revisions", async () => {
  const env = {
    STUDIO_PUBLISH: "enabled",
    STUDIO_APP_ID: "1",
    STUDIO_INSTALLATION_ID: "2",
    STUDIO_PRIVATE_KEY: "test",
  };
  expect(livePublishing(new URL("http://localhost:8788"), env)).toBe(false);
  expect(livePublishing(new URL("https://nikhiladiga.in"), {})).toBe(false);
  const db = database(),
    connect = vi.fn();
  const review = await publication(db, id, "review", "v1", false, connect);
  expect(review.live).toBe(false);
  await expect(publication(db, id, "publish", "v1", false, connect)).rejects.toMatchObject({ status: 403 });
  await expect(publication(db, id, "publish", "old", true, connect)).rejects.toMatchObject({ status: 409 });
  expect(connect).not.toHaveBeenCalled();
  db.sql.close();
});

it("creates one isolated PR, waits for a manual merge and tracks deployment", async () => {
  const db = database(),
    client = repository();
  const run = (action: string, revision = "v1") =>
    publication(db, id, action, revision, true, async () => client);
  const attempts = await Promise.allSettled([run("publish"), run("publish")]);
  expect(attempts.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect((await run("publish")).job).toMatchObject({ phase: "building", pr: 42 });
  const calls = client.rest.mock.calls;
  expect(calls.filter(([path]) => path === "/pulls")).toHaveLength(1);
  expect(calls.find(([path]) => path === "/git/refs")?.[1]?.ref).toMatch(/^refs\/heads\/studio\/test-post-/);
  expect(calls.find(([path]) => path === "/pulls")?.[1]).toMatchObject({
    base: "master",
    head: client.state.branch,
  });
  const tree = calls.find(([path]) => path === "/git/trees")?.[1];
  expect(tree?.base_tree).toBe("tree");
  expect((tree?.tree as { path: string }[]).map((x) => x.path)).toEqual(
    ["index.md", ...images.slice(0, 2)].map((n) => "src/content/posts/test-post/" + n),
  );
  client.state.conclusion = "success";
  expect((await run("track")).job?.phase).toBe("ready");
  expect(calls.some(([path]) => path.includes("/merge"))).toBe(false);
  expect(
    calls
      .filter(([path]) => path === "/git/blobs")
      .slice(1)
      .map(([, b]) => b?.content),
  ).toEqual(images.slice(0, 2).map(btoa));
  client.state.conclusion = "failure";
  expect((await run("track")).job?.phase).toBe("failed");
  db.sql.prepare("UPDATE drafts SET revision='v2'").run();
  await expect(run("publish", "v2")).rejects.toMatchObject({ status: 409 });
  client.pr.merged = true;
  client.state.conclusion = "";
  expect((await run("track")).job?.phase).toBe("deploying");
  client.state.conclusion = "success";
  expect((await run("track")).job).toMatchObject({ phase: "published", current: false });
  expect(JSON.parse(String(db.sql.prepare("SELECT data FROM drafts").get()?.data))).toEqual(draft);
  client.state.existing = [{ name: "index.md", sha: "external-change" }];
  expect((await run("publish", "v2")).job?.message).toContain("changed on master");
  expect(calls.filter(([path]) => path === "/pulls")).toHaveLength(1);
  db.sql.close();
});

it("refuses to write when a new slug already exists", async () => {
  const db = database(),
    client = repository();
  const run = () => publication(db, id, "publish", "v1", true, async () => client);
  client.state.existing = [{ name: "index.md", sha: "someone-else" }];
  expect((await run()).job?.message).toContain("already exists");
  expect(client.rest.mock.calls.every(([, body]) => !body)).toBe(true);
  db.sql.close();
});

it("recovers a lost PR response without sending another branch or PR", async () => {
  const db = database(),
    client = repository();
  client.state.lostResponse = true;
  const run = () => publication(db, id, "publish", "v1", true, async () => client);
  expect((await run()).job?.phase).toBe("retry");
  expect((await run()).job?.phase).toBe("building");
  for (const path of ["/git/commits", "/git/refs", "/pulls"]) {
    expect(client.rest.mock.calls.filter(([target]) => target === path)).toHaveLength(1);
  }
  db.sql.close();
});

it("uses an installation token scoped to the portfolio and keeps the signing key server-side", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256", { extractable: true });
  const pem = await exportPKCS8(privateKey);
  const fake = vi.fn(async (url: string, init: RequestInit) => {
    // Workers reject "error", and following a redirect could forward credentials.
    expect(init.redirect).toBe("manual");
    const authorization = new Headers(init.headers).get("Authorization");
    expect(JSON.stringify(init)).not.toContain("PRIVATE KEY");
    if (url === "https://api.github.com/app/installations/123/access_tokens") {
      const { payload } = await jwtVerify(authorization!.slice(7), publicKey, { issuer: "456" });
      expect(payload.exp! - payload.iat!).toBeLessThanOrEqual(600);
      expect(JSON.parse(String(init.body))).toEqual({
        repositories: ["dev-portfolio"],
        permissions: { contents: "write", pull_requests: "write", actions: "read" },
      });
      return Response.json({ token: "unit-test-token" });
    }
    expect(url).toBe("https://api.github.com/repos/Nikhiladiga/dev-portfolio/pulls/42");
    expect(authorization).toBe("Bearer unit-test-token");
    return Response.json({ number: 42 });
  });
  vi.stubGlobal("fetch", fake);
  try {
    const api = await github({
      STUDIO_INSTALLATION_ID: "123",
      STUDIO_APP_ID: "456",
      STUDIO_PRIVATE_KEY: pem,
    });
    expect((await api.rest("/pulls/42", undefined, false)).number).toBe(42);
    fake.mockResolvedValueOnce(Response.redirect("https://example.org/", 302));
    await expect(api.rest("/pulls/42", undefined, false)).rejects.toThrow("GitHub request failed (302)");
    expect(fake).toHaveBeenCalledTimes(3);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("keeps a failed PR attempt visible and lets the author retry the reviewed revision", async () => {
  const { publishing } = await import("../../studio/publishing");
  const elements = new Map();
  function element(name: string) {
    if (!elements.has(name))
      elements.set(name, { replaceChildren() {}, append() {}, showModal() {}, close: vi.fn() });
    return elements.get(name);
  }
  vi.stubGlobal("document", { getElementById: element, createElement: () => ({}) });
  const plan = snapshot({ ...draft, id, revision: "v1" }, images);
  const failure = { phase: "retry", message: "GitHub request failed (503)." };
  const api = vi.fn()
    .mockResolvedValueOnce({ plan, live: true, job: null })
    .mockResolvedValueOnce({ job: failure })
    .mockResolvedValueOnce({ plan, live: true, job: failure })
    .mockResolvedValueOnce({ job: { phase: "ready", pr: 42 } });
  try {
    publishing({ ...draft, id, revision: "v1" }, false, api, vi.fn(), vi.fn());
    await element("review").onclick();
    await element("publish").onclick();
    expect(element("release").close).not.toHaveBeenCalled();
    expect(element("release-error")).toMatchObject({ hidden: false, textContent: failure.message });
    expect(element("publish")).toMatchObject({ disabled: false, textContent: "Retry creating PR" });
    await element("review").onclick();
    expect(element("release-error").hidden).toBe(false);
    await element("publish").onclick();
    expect(api).toHaveBeenLastCalledWith("publish/" + id, { revision: "v1" });
    expect(element("release").close).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});
