import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  parseMediumFeed,
  refreshContent,
} from "../../scripts/refresh-content";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  const { rm } = await import("node:fs/promises");
  await Promise.all(
    temporaryDirectories.splice(0).map((path) =>
      rm(path, { recursive: true, force: true }),
    ),
  );
});

it("keeps only safe unique Medium articles newest first", () => {
  const result = parseMediumFeed(`
    <rss><channel>
      <item><guid>old</guid><title>Old</title><link>https://medium.com/old</link><pubDate>2026-01-01</pubDate></item>
      <item><guid>new</guid><title><![CDATA[<b>New</b>]]></title><link>https://medium.com/new</link><pubDate>2026-02-01</pubDate></item>
      <item><guid>duplicate</guid><title>Duplicate</title><link>https://medium.com/new</link><pubDate>2026-03-01</pubDate></item>
      <item><guid>unsafe</guid><title>Unsafe</title><link>javascript:alert(1)</link><pubDate>2026-04-01</pubDate></item>
      <item><guid>invalid</guid><title>Invalid date</title><link>https://medium.com/invalid</link><pubDate>not-a-date</pubDate></item>
    </channel></rss>
  `);

  expect(result.map(({ id }) => id)).toEqual(["new", "old"]);
  expect(result[0].title).toBe("New");
});

it("preserves string values and normalizes XML entities and markup", () => {
  const result = parseMediumFeed(`
    <rss><channel><item>
      <guid>encoded</guid>
      <title>true</title>
      <link>https://medium.com/encoded?a=1&amp;b=2</link>
      <pubDate>2026-02-01</pubDate>
      <category><![CDATA[<b>AI</b> &amp; Search]]></category>
    </item></channel></rss>
  `);

  expect(result).toEqual([
    expect.objectContaining({
      id: "encoded",
      title: "true",
      url: "https://medium.com/encoded?a=1&b=2",
      tags: ["AI & Search"],
    }),
  ]);
});

describe("refreshContent", () => {
  const pullRequest = {
    repository_url: "https://api.github.com/repos/typesense/code-samples",
    number: 26,
    title: "Keep sync tests inside each Node.js sample",
    created_at: "2026-12-22T11:39:40Z",
    state: "open",
    draft: false,
    pull_request: { merged_at: null },
  };
  const search = { incomplete_results: false, items: [pullRequest] };

  async function fixture() {
    const directory = await mkdtemp(join(tmpdir(), "portfolio-refresh-"));
    temporaryDirectories.push(directory);
    const githubSnapshotPath = join(directory, "github.json");
    const articleSnapshotPath = join(directory, "articles.json");
    const originalGitHub = '[{"id":"profile","publicRepositories":1}]\n';
    const originalArticles = '[{"id":"old","title":"Old","url":"https://medium.com/old","pubDate":"2025-01-01","tags":[]}]\n';

    await Promise.all([
      writeFile(githubSnapshotPath, originalGitHub),
      writeFile(articleSnapshotPath, originalArticles),
    ]);

    return {
      githubSnapshotPath,
      articleSnapshotPath,
      originalGitHub,
      originalArticles,
    };
  }

  it("writes both validated snapshots", async () => {
    const paths = await fixture();
    const responses = [
      Response.json({ login: "Nikhiladiga", public_repos: 38 }),
      Response.json({
        ...search,
        items: [pullRequest, {
          ...pullRequest,
          number: 25,
          state: "closed",
          pull_request: { merged_at: "2026-12-23T01:00:00Z" },
        }],
      }),
      new Response(
        "<rss><channel><item><guid>new</guid><title>New</title><link>https://medium.com/new</link><pubDate>2026-02-01</pubDate></item></channel></rss>",
      ),
    ];

    await refreshContent({
      ...paths,
      fetchImpl: async (url) => {
        if (String(url).startsWith("https://api.github.com/search/issues?")) {
          const params = new URL(String(url)).searchParams;
          expect(params.get("q")).toBe("is:pr is:public author:Nikhiladiga -user:Nikhiladiga draft:false (is:open OR is:merged)");
          expect(params.get("sort")).toBe("created");
          expect(params.get("order")).toBe("desc");
          expect(params.get("per_page")).toBe("5");
        }
        return responses.shift()!;
      },
    });

    expect(JSON.parse(await readFile(paths.githubSnapshotPath, "utf8"))).toEqual([
      {
        id: "profile",
        publicRepositories: 38,
        pullRequests: [
          {
            repository: "typesense/code-samples",
            number: 26,
            title: pullRequest.title,
            status: "open",
            openedAt: pullRequest.created_at,
          },
          expect.objectContaining({ number: 25, status: "merged" }),
        ],
      },
    ]);
    expect(JSON.parse(await readFile(paths.articleSnapshotPath, "utf8"))).toEqual([
      {
        id: "new",
        title: "New",
        url: "https://medium.com/new",
        pubDate: "2026-02-01",
        tags: [],
        readingMinutes: 1,
      },
    ]);
  });

  it.each([
    { ...search, incomplete_results: true },
    { ...search, items: [{ ...pullRequest, repository_url: "https://api.github.com/repos/Nikhiladiga/subtly" }] },
    { ...search, items: [{ ...pullRequest, draft: true }] },
    { ...search, items: [{ ...pullRequest, state: "closed" }] },
    { ...search, items: [] },
  ])("preserves the last snapshot for incomplete or ineligible PR results %#", async (result) => {
    const paths = await fixture();
    const responses = [
      Response.json({ login: "Nikhiladiga", public_repos: 38 }),
      Response.json(result),
      new Response(await readFile("tests/fixtures/medium-feed.xml", "utf8")),
    ];
    await expect(refreshContent({
      ...paths,
      fetchImpl: async () => responses.shift()!,
    })).rejects.toThrow();
    expect(await readFile(paths.githubSnapshotPath, "utf8")).toBe(paths.originalGitHub);
    expect(await readFile(paths.articleSnapshotPath, "utf8")).toBe(paths.originalArticles);
  });

  it("leaves both snapshots untouched when a source is malformed", async () => {
    const paths = await fixture();
    const responses = [
      Response.json({ login: "Nikhiladiga", public_repos: 38 }),
      Response.json(search),
      new Response("<not-rss />"),
    ];

    await expect(
      refreshContent({
        ...paths,
        fetchImpl: async () => responses.shift()!,
      }),
    ).rejects.toThrow();

    expect(await readFile(paths.githubSnapshotPath, "utf8")).toBe(
      paths.originalGitHub,
    );
    expect(await readFile(paths.articleSnapshotPath, "utf8")).toBe(
      paths.originalArticles,
    );
  });

  it("leaves both snapshots untouched when the feed is truncated", async () => {
    const paths = await fixture();
    const responses = [
      Response.json({ login: "Nikhiladiga", public_repos: 38 }),
      Response.json(search),
      new Response(
        "<rss><channel><item><guid>new</guid><title>New</title><link>https://medium.com/new</link><pubDate>2026-02-01</pubDate></item>",
      ),
    ];

    await expect(
      refreshContent({
        ...paths,
        fetchImpl: async () => responses.shift()!,
      }),
    ).rejects.toThrow("Medium feed is not valid XML");

    expect(await readFile(paths.githubSnapshotPath, "utf8")).toBe(
      paths.originalGitHub,
    );
    expect(await readFile(paths.articleSnapshotPath, "utf8")).toBe(
      paths.originalArticles,
    );
  });
});
