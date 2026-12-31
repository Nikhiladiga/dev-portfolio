import { readFileSync, statSync } from "node:fs";
import { load, type CheerioAPI } from "cheerio";
import { beforeAll, describe, expect, it } from "vitest";
import { buildSite } from "../helpers/build-site";

let html: string;
let $: CheerioAPI;
const articleSnapshot = JSON.parse(
  readFileSync("src/content/articles/snapshot.json", "utf8"),
) as Array<{ title: string; url: string }>;
// A cold build optimises every article image; on a CI runner that can take
// well past Vitest's 10-second default for hooks.
const BUILD_TIMEOUT_MS = 180_000;

beforeAll(() => {
  buildSite();
  html = readFileSync("dist/index.html", "utf8");
  $ = load(html);
}, BUILD_TIMEOUT_MS);

function pngDimensions(path: string): { width: number; height: number } {
  const bytes = readFileSync(path);
  expect([...bytes.subarray(0, 8)]).toEqual([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

it("emits a complete semantic portfolio shell", () => {
  expect($("h1")).toHaveLength(1);
  expect($("nav").length).toBeGreaterThan(0);
  expect($("main")).toHaveLength(1);
  expect($("footer")).toHaveLength(1);
  expect(
    $("main > section")
      .map((_index, node) => $(node).attr("id"))
      .get(),
  ).toEqual([
    "home",
    "stats",
    "stack",
    "experience",
    "projects",
    "recent-pull-requests",
    "patent",
    "writing",
  ]);
  expect(html).toContain("Nikhil Adiga");
  expect(html).toContain("US20240430231A1");
  expect(html).toContain("create-typesense-app");
  expect(html).toContain("webkitgtk-kiosk-app");
  const writingLinks = $("#writing ol a")
    .map((_index, node) => $(node).attr("href"))
    .get();
  expect(writingLinks).toHaveLength(6);
  for (const href of writingLinks) {
    expect(href).toMatch(/^\/articles\/[a-z0-9-]+\/$/);
    expect(statSync(`dist${href}index.html`).isFile()).toBe(true);
  }
  expect($("#writing ol a[target]")).toHaveLength(0);
  expect($("#writing").text()).toContain(articleSnapshot[0].title);
  expect($("#writing a").last().attr("href")).toBe("/articles/");
  expect($("#writing a").last().text()).toContain("See all articles");
});

it("renders the recent pull requests in the GitHub snapshot as links", () => {
  const [{ pullRequests }] = JSON.parse(readFileSync("src/content/github/snapshot.json", "utf8"));
  expect($('nav a[href="#recent-pull-requests"]')).toHaveLength(2);
  const rows = $("#recent-pull-requests li a");
  expect(rows).toHaveLength(pullRequests.length);
  for (const [index, pr] of pullRequests.entries()) {
    const row = rows.eq(index);
    expect(row.attr("href")).toBe(`https://github.com/${pr.repository}/pull/${pr.number}`);
    expect(row.text()).toContain(pr.title);
    expect(row.text().toLowerCase()).toContain(pr.status);
    expect(row.find("time").attr("datetime")).toBe(pr.openedAt);
  }
});

it("keeps navigation and statistics in sync with the remaining sections", () => {
  expect($('a[href="#open-source"]')).toHaveLength(0);
  expect($("#stats p:last-child").map((_, el) => $(el).text()).get()).toEqual([
    "Public repositories", "Patent", "Published articles",
  ]);
});

it("renders the career history as crawlable content", () => {
  const entries = $("#experience [data-career-entry]");
  expect(entries).toHaveLength(3);
  expect(entries.find(".year").map((_, el) => $(el).text().trim()).get()).toEqual([
    "2026", "2025", "2020",
  ]);
  expect(entries.eq(0).text()).toContain("Typesense");
  expect(entries.eq(0).text()).toContain("Nov 2026 – Present");
  expect(entries.eq(1).text()).toContain("Vinyl Equity");
  expect(entries.eq(1).text()).toContain("Jan 2025 – Nov 2026");
  expect(entries.eq(2).text()).toContain("Sclera");
  expect(entries.eq(2).text()).toContain("Jan 2020 – Dec 2024");
});

it("shows two featured websites and a compact Street View card with a live demo", () => {
  const projects = $("#projects article");
  expect(projects).toHaveLength(6);
  expect(projects.slice(0, 2).find("h3").map((_, el) => $(el).text()).get()).toEqual([
    "Create Typesense App", "Subtly",
  ]);
  expect(projects.text()).not.toMatch(/Stars|Forks|Watchers|React Speedtest/i);
  const streetView = projects.has('a[href="https://github.com/Nikhiladiga/google-street-view-clone"]');
  expect(streetView.find("img")).toHaveLength(0);
  expect(streetView.find('a[href="https://nikhiladiga.github.io/google-street-view-clone/"]').text()).toContain("Live demo");
  const store = projects.eq(1).find('a[href="https://chromewebstore.google.com/detail/subtly/bmghahodmkipfeoaiifgclbpghhlcbcm"]');
  expect(store.text()).toContain("Chrome Web Store");
  for (const [repo, site] of [
    ["typesense/create-typesense-app", "https://typesense.github.io/create-typesense-app/"],
    ["Nikhiladiga/subtly", "https://getsubtly.pages.dev/"],
  ]) {
    const project = projects.has(`a[href="https://github.com/${repo}"]`);
    expect(project.find(`a[href="${site}"]`)).toHaveLength(1);
    expect(statSync(`dist${project.find("img").attr("src")}`).isFile()).toBe(true);
  }
});

it("links both tutorials to their live demos", () => {
  for (const [post, repo] of [
    ["creating-a-google-street-view-clone-using-react-photo-sphere-viewer", "google-street-view-clone"],
    ["measure-your-internet-speed-programmatically", "react-speedtest"],
  ]) {
    const page = load(readFileSync(`dist/articles/${post}/index.html`, "utf8"));
    expect(page(`.article-body a[href="https://nikhiladiga.github.io/${repo}/"]`)).toHaveLength(1);
  }
});

it("uses crawlable links, local SVG icons, and optimized portraits", () => {
  expect($('a[href="#projects"]').length).toBeGreaterThan(0);
  expect($('a[href="#experience"]').length).toBeGreaterThan(0);
  expect($('a[href="/resume.pdf"]').length).toBeGreaterThan(0);
  expect(readFileSync("dist/resume.pdf")).toEqual(readFileSync("public/resume.pdf"));
  expect($('svg[data-external-link-icon="true"]').length).toBeGreaterThan(0);
  expect(html).not.toContain("↗");

  const portrait = $('img[src="/nikhil-320.webp"]');
  expect(portrait).toHaveLength(1);
  expect(portrait.attr("srcset")).toContain("/nikhil.webp 512w");
  expect(readFileSync("dist/nikhil-320.webp").byteLength).toBeLessThan(30_000);
  expect(readFileSync("dist/nikhil.webp").byteLength).toBeLessThan(100_000);
});

it("ships metadata and structured identity", () => {
  expect($("title").text()).toBe("Nikhil Adiga — Software Engineer");
  expect($('link[rel="canonical"]').attr("href")).toBe(
    "https://nikhiladiga.in/",
  );
  expect($('meta[property="og:image"]').attr("content")).toBe(
    "https://nikhiladiga.in/og.png",
  );
  expect($('meta[name="twitter:card"]').attr("content")).toBe(
    "summary_large_image",
  );
  expect($('link[type="application/rss+xml"]').attr("href")).toBe(
    "https://nikhiladiga.in/rss.xml",
  );

  const jsonLd = JSON.parse(
    $('script[type="application/ld+json"]').text(),
  ) as {
    "@graph": Array<{
      "@type": string;
      name?: string;
      alternateName?: string[];
      sameAs?: string[];
    }>;
  };
  expect(jsonLd["@graph"].map((node) => node["@type"])).toEqual(
    expect.arrayContaining(["Person", "WebSite"]),
  );
  expect(
    jsonLd["@graph"].find((node) => node["@type"] === "Person")?.sameAs,
  ).toContain("https://github.com/Nikhiladiga");
});

it("copies fixed crawl and sharing assets into the build", () => {
  expect($('link[rel="icon"]').attr("href")).toBe("/favicon.png");
  expect($('link[rel="icon"]').attr("sizes")).toBe("192x192");
  expect(pngDimensions("public/favicon.png")).toEqual({
    width: 192,
    height: 192,
  });
  expect(pngDimensions("public/og.png")).toEqual({
    width: 1200,
    height: 630,
  });
  expect(pngDimensions("dist/favicon.png")).toEqual({
    width: 192,
    height: 192,
  });
  expect(pngDimensions("dist/og.png")).toEqual({
    width: 1200,
    height: 630,
  });
  expect(readFileSync("dist/robots.txt", "utf8")).toContain(
    "Sitemap: https://nikhiladiga.in/sitemap-index.xml",
  );
  expect(readFileSync("dist/rss.xml", "utf8")).toContain("<rss");
  expect(readFileSync("dist/sitemap-index.xml", "utf8")).toContain(
    "https://nikhiladiga.in/",
  );
  expect(statSync("dist/og.png").size).toBeGreaterThan(10_000);
});

it("keeps generated site URLs on the custom domain", () => {
  for (const path of [
    "dist/index.html",
    "dist/robots.txt",
    "dist/rss.xml",
    "dist/sitemap-index.xml",
    "dist/sitemap-0.xml",
  ]) {
    expect(readFileSync(path, "utf8")).not.toMatch(
      /nikhiladiga\.pages\.dev|dev-portfolio\.nikhiladigaz\.workers\.dev/,
    );
  }
  expect($('meta[property="og:url"]').attr("content")).toBe(
    "https://nikhiladiga.in/",
  );
  expect($('link[rel="sitemap"]').attr("href")).toBe(
    "https://nikhiladiga.in/sitemap-index.xml",
  );
  expect(readFileSync("dist/sitemap-0.xml", "utf8")).toContain(
    "<loc>https://nikhiladiga.in/</loc>",
  );
});

it("starts in light and only goes dark when the visitor has chosen it", () => {
  const script = $("head script:not([src])")
    .filter((_index, node) => $(node).text().includes("portfolio-theme"))
    .text();
  const themeFor = (stored: string | null) => {
    const root = { dataset: {} as { theme?: string } };
    new Function("localStorage", "document", "window", script)(
      { getItem: () => stored },
      { documentElement: root },
      { matchMedia: () => ({ matches: true }) }, // a system set to dark
    );
    return root.dataset.theme;
  };
  expect(themeFor(null)).toBe("light");
  expect(themeFor("light")).toBe("light");
  expect(themeFor("dark")).toBe("dark");
});

it("ships a native theme control without framework islands", () => {
  expect($("astro-island")).toHaveLength(0);
  expect($("[data-theme-toggle]")).toHaveLength(1);
  expect($("canvas")).toHaveLength(0);
  expect(html).not.toContain("three");
});

describe("articles published on this site", () => {
  const slug = "goodbye-docker";
  let article: CheerioAPI;

  beforeAll(() => {
    article = load(readFileSync(`dist/articles/${slug}/index.html`, "utf8"));
  });

  it("lists every post on the writing index, newest first", () => {
    const index = load(readFileSync("dist/articles/index.html", "utf8"));
    expect(index("h1").text()).toBe("Writing");
    const links = index("main ol a")
      .map((_index, node) => index(node).attr("href"))
      .get();
    expect(links).toContain(`/articles/${slug}/`);
    const dates = index("main ol time")
      .map((_index, node) => Date.parse(index(node).attr("datetime")!))
      .get();
    expect(dates).toEqual([...dates].sort((left, right) => right - left));
  });

  it("is its own canonical page with article metadata", () => {
    const url = `https://nikhiladiga.in/articles/${slug}/`;
    expect(article('link[rel="canonical"]').attr("href")).toBe(url);
    expect(article('meta[property="og:url"]').attr("content")).toBe(url);
    expect(article('meta[property="og:type"]').attr("content")).toBe("article");
    expect(article('meta[property="og:image"]').attr("content")).toMatch(
      /^https:\/\/nikhiladiga\.in\/_astro\/.+\.jpe?g$/,
    );
    expect(article('meta[property="article:published_time"]').attr("content")).toBe(
      "2026-07-03T00:00:00.000Z",
    );
    expect(readFileSync("dist/sitemap-0.xml", "utf8")).toContain(`<loc>${url}</loc>`);
    expect(readFileSync("dist/rss.xml", "utf8")).toContain(`<link>${url}</link>`);

    const graph = (
      JSON.parse(article('script[type="application/ld+json"]').text()) as {
        "@graph": Array<Record<string, unknown>>;
      }
    )["@graph"];
    const posting = graph.find((node) => node["@type"] === "BlogPosting");
    expect(posting).toMatchObject({
      headline: "Goodbye Docker*",
      url,
      author: { "@id": "https://nikhiladiga.in/#person" },
      sameAs: ["https://nikhiladigaz.medium.com/goodbye-docker-c70415a4b144"],
    });
    expect(graph.map((node) => node["@type"])).toContain("BreadcrumbList");
  });

  it("renders the post as a readable article", () => {
    expect(article("h1")).toHaveLength(1);
    expect(article("h1").text().trim()).toBe("Goodbye Docker*");
    expect(article("main article .article-body h2, main article .article-body h3").length).toBeGreaterThan(0);
    const codeBlocks = article(".article-body pre.astro-code");
    expect(codeBlocks.length).toBeGreaterThan(0);
    // Every code block sits under a bar with its language and a Copy button.
    codeBlocks.each((_index, node) => {
      const wrapper = article(node).parent(".code-block");
      expect(wrapper).toHaveLength(1);
      expect(wrapper.children().first().is(".code-block-bar")).toBe(true);
      expect(wrapper.find("button[data-copy-code]")).toHaveLength(1);
    });
    expect(article(".code-block-language").first().text()).toBe("Shell");
    // Images are optimised locally rather than hot-linked from Medium.
    const images = article(".article-body img");
    expect(images.length).toBeGreaterThan(0);
    images.each((_index, node) => {
      expect(article(node).attr("src")).toMatch(/^\/_astro\//);
    });
    expect(article(".article-body p:has(> img) > em").first().text()).toContain(
      "Docker Desktop destroying my RAM",
    );
    expect(article('a[href="https://nikhiladigaz.medium.com/goodbye-docker-c70415a4b144"]').text()).toContain(
      "Also on Medium",
    );
  });

  it("lists an article's headings in a table of contents", () => {
    const headings = article(".article-body :is(h2, h3)")
      .toArray()
      .map((node) => `#${article(node).attr("id")}`);
    const links = article('nav[aria-labelledby="toc-title"] a')
      .toArray()
      .map((node) => article(node).attr("href"));
    expect(links.length).toBeGreaterThan(1);
    expect(links).toEqual(headings);
  });

  it("leaves out the table of contents when there is nothing to jump between", () => {
    for (const post of [
      "measure-your-internet-speed-programmatically", // no headings
      "creating-a-google-street-view-clone-using-react-photo-sphere-viewer", // one
    ]) {
      const page = load(readFileSync(`dist/articles/${post}/index.html`, "utf8"));
      expect(page(".article-body")).toHaveLength(1);
      expect(page(".article-toc")).toHaveLength(0);
    }
  });

  it("points back to top at something that scrolls away", () => {
    const target = article("footer a:contains('Back to top')").attr("href") ?? "";
    expect(target).toBe("#top");
    expect(article(target)).toHaveLength(1);
    // The browser won't scroll to a sticky element that is already in view.
    expect(article(target).closest(".sticky")).toHaveLength(0);
  });

  it("leaves drafts and the template out of the build", () => {
    expect(() => statSync("dist/articles/_template/index.html")).toThrow();
    expect(readFileSync("dist/sitemap-0.xml", "utf8")).not.toContain("_template");
  });
});

it("pairs every stack label with a local logo and omits tooling", () => {
  const stack = $("#stack");
  expect(stack.text()).toContain("Typesense");
  expect(stack.text()).not.toContain("Tooling");
  expect(stack.find("li")).toHaveLength(17);
  stack.find("li").each((_, item) => {
    const logo = $(item).find("img");
    expect(logo.attr("alt")).toBe("");
    expect(readFileSync(`dist${logo.attr("src")}`, "utf8")).toContain("<svg");
  });
});
