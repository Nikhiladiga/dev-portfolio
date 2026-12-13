import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  describe as describePost,
  largeImageUrl,
  mediumHtmlToMarkdown,
  parseMediumExport,
  parseMediumStories,
  readExport,
  slugFromMediumUrl,
  titleCaseTag,
} from "../../scripts/import-medium";

describe("mediumHtmlToMarkdown", () => {
  const html = [
    "<h3>My title</h3>",
    '<figure><img alt="" src="https://cdn-images-1.medium.com/max/1024/1*cover.png" /><figcaption>Cover caption</figcaption></figure>',
    "<h4>A subtitle</h4>",
    "<p>Intro with <strong>bold</strong> and a <a href=\"https://example.com\">link</a>.</p>",
    "<h3>Section</h3>",
    "<h4>Subsection</h4>",
    "<pre>line one<br>  line &lt;two&gt;</pre>",
    '<figure><img alt="Diagram" src="https://cdn-images-1.medium.com/max/1024/1*diagram.png" /><figcaption>How it fits together</figcaption></figure>',
    '<iframe src="https://cdn.embedly.com/widgets/media.html?src=https%3A%2F%2Fdatawrapper.dwcdn.net%2Fabc%2F1%2F&amp;display_name=Datawrapper&amp;url=https%3A%2F%2Fdatawrapper.dwcdn.net%2Fabc%2F1%2F" width="600" height="400"></iframe>',
    '<iframe src="https://cdn.embedly.com/widgets/media.html?type=text%2Fhtml&amp;schema=twitter&amp;url=https%3A//x.com/someone/status/1"></iframe>',
    '<img src="https://medium.com/_/stat?event=post.clientViewed" width="1" height="1" alt="">',
  ].join("");

  const result = mediumHtmlToMarkdown(html, "My title", (url) =>
    url.endsWith("diagram.png") ? "./image-02.png" : url,
  );

  it("lifts the title, cover and subtitle out of the body", () => {
    expect(result.markdown).not.toContain("My title");
    expect(result.subtitle).toBe("A subtitle");
    expect(result.cover).toEqual({
      url: "https://cdn-images-1.medium.com/max/1400/1*cover.png",
      alt: "Cover caption",
    });
  });

  it("keeps the page h1 as the only top-level heading", () => {
    expect(result.markdown).toContain("## Section");
    expect(result.markdown).toContain("### Subsection");
    expect(result.markdown).not.toMatch(/^# /m);
  });

  it("turns Medium code blocks into fenced blocks with real newlines", () => {
    expect(result.markdown).toContain("```\nline one\n  line <two>\n```");
  });

  it("writes captions as an italic line under the image", () => {
    expect(result.markdown).toContain("![Diagram](./image-02.png)\n_How it fits together_");
  });

  it("keeps chart embeds, links other embeds and drops tracking pixels", () => {
    expect(result.markdown).toContain('<iframe src="https://datawrapper.dwcdn.net/abc/1/"');
    expect(result.markdown).toContain("> [View on x.com](https://x.com/someone/status/1)");
    expect(result.markdown).not.toContain("_/stat");
    expect(result.imageUrls).toEqual([
      "https://cdn-images-1.medium.com/max/1400/1*cover.png",
      "https://cdn-images-1.medium.com/max/1400/1*diagram.png",
    ]);
  });
});

describe("Medium feed helpers", () => {
  it("parses stories with canonical URLs and full HTML", () => {
    const [story] = parseMediumStories(`
      <rss><channel><item>
        <title><![CDATA[Goodbye Docker*]]></title>
        <link>https://nikhiladigaz.medium.com/goodbye-docker-c70415a4b144?source=rss-abc</link>
        <category><![CDATA[developer-tools]]></category>
        <pubDate>Fri, 03 Jul 2026 05:08:17 GMT</pubDate>
        <atom:updated>2026-07-03T18:24:00.361Z</atom:updated>
        <content:encoded><![CDATA[<p>Hello</p>]]></content:encoded>
      </item></channel></rss>
    `);
    expect(story.url).toBe("https://nikhiladigaz.medium.com/goodbye-docker-c70415a4b144");
    expect(story.title).toBe("Goodbye Docker*");
    expect(story.categories).toEqual(["developer-tools"]);
    expect(story.html).toBe("<p>Hello</p>");
  });

  it("derives slugs, tags, image sizes and descriptions", () => {
    expect(slugFromMediumUrl("https://nikhiladigaz.medium.com/goodbye-docker-c70415a4b144")).toBe(
      "goodbye-docker",
    );
    expect(titleCaseTag("developer-tools")).toBe("Developer Tools");
    expect(largeImageUrl("https://cdn-images-1.medium.com/max/686/0*abc")).toBe(
      "https://cdn-images-1.medium.com/max/1400/0*abc",
    );
    expect(describePost("![x](./a.png)\n\nSay goodbye to Docker\\* and **hello** to [this](https://x.y).")).toBe(
      "Say goodbye to Docker* and hello to this.",
    );
    expect(describePost(`${"word ".repeat(60)}end`).length).toBeLessThanOrEqual(160);
  });
});

describe("Medium data export", () => {
  const read = (name: string) =>
    readFileSync(`tests/fixtures/medium-export/${name}`, "utf8");
  const storyFile = "2024-10-11_Measure-your-internet-speed-programmatically--aad49f3f4738.html";

  it("reads the story's title, date and Medium URL", () => {
    const result = parseMediumExport(read(storyFile), storyFile);
    expect(result.kind).toBe("story");
    if (result.kind !== "story") return;
    expect(result.story.title).toBe("Measure your internet speed programmatically.");
    expect(result.story.pubDate.toISOString()).toBe("2024-10-11T12:16:36.283Z");
    expect(result.story.url).toBe(
      "https://nikhiladigaz.medium.com/measure-your-internet-speed-programmatically-aad49f3f4738",
    );
  });

  it("converts the export body like a feed story, keeping inline code", () => {
    const result = parseMediumExport(read(storyFile), storyFile);
    if (result.kind !== "story") throw new Error("expected a story");
    const converted = mediumHtmlToMarkdown(result.story.html, result.story.title);

    expect(converted.cover).toEqual({
      url: "https://cdn-images-1.medium.com/max/1400/1*85yRY67nudakl4fdbJtpgA.png",
      alt: "A speed test dial",
    });
    expect(converted.markdown.startsWith("You may have used tools like [Ookla](https://www.speedtest.net/)")).toBe(true);
    expect(converted.markdown).toContain("`@m-lab/ndt7` uses **Web Workers**.");
    // A shell command is labelled bash whatever Medium guessed; an explicit
    // language is kept.
    expect(converted.markdown).toContain("```bash\nnpm create vite@latest\n```");
    expect(converted.markdown).toContain('```javascript\nimport ndt7 from "@m-lab/ndt7";\n\nndt7.test({});\n```');
    expect(converted.markdown).toContain(
      "[GitHub - Nikhiladiga/react-speedtest](https://github.com/Nikhiladiga/react-speedtest)",
    );
    expect(converted.markdown).toMatch(/\n\* \* \*\n/);
    expect(converted.markdown).toContain("[Embedded content on Medium](https://medium.com/media/0123456789abcdef");
    expect(converted.markdown).not.toMatch(/class=|graf|section-/);
  });

  it("skips drafts and responses", () => {
    const response = "2026-04-23_You-could-still-do-all-of-this--d5c211624d91.html";
    expect(parseMediumExport(read(response), response)).toEqual({
      kind: "skipped",
      file: response,
      reason: "response, not an article",
    });
    expect(parseMediumExport(read(storyFile), `draft_${storyFile}`)).toMatchObject({
      kind: "skipped",
      reason: "draft",
    });
  });
});

it("reads posts from a Medium export zip", async () => {
  const directory = mkdtempSync(join(tmpdir(), "export-test-"));
  try {
    const zip = join(directory, "medium-export.zip");
    // Medium's zip keeps stories under posts/.
    cpSync(resolve("tests/fixtures/medium-export"), join(directory, "export", "posts"), {
      recursive: true,
    });
    execFileSync("zip", ["-qr", zip, "posts"], { cwd: join(directory, "export") });

    const files = await readExport(zip);
    expect(files.map(({ file }) => file)).toEqual([
      "2024-10-11_Measure-your-internet-speed-programmatically--aad49f3f4738.html",
      "2026-04-23_You-could-still-do-all-of-this--d5c211624d91.html",
    ]);
    expect(files[0].html).toContain('class="p-name"');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
