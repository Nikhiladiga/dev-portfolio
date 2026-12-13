import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mediumHtmlToMarkdown } from "../../scripts/import-medium";
import { parseSavedMediumPage, renderMarkups } from "../../scripts/medium-page";

describe("renderMarkups", () => {
  it("nests overlapping markups and escapes text", () => {
    expect(
      renderMarkups("bold link <x>", [
        { type: "STRONG", start: 0, end: 9 },
        { type: "A", start: 5, end: 13, href: "https://e.x", anchorType: "LINK" },
      ]),
    ).toBe('<strong>bold <a href="https://e.x">link</a></strong><a href="https://e.x"> &lt;x&gt;</a>');
  });

  it("ignores unknown markups and links without a target", () => {
    expect(
      renderMarkups("hi", [
        { type: "COMMENT", start: 0, end: 2 },
        { type: "A", start: 0, end: 2, href: null, anchorType: "LINK" },
      ]),
    ).toBe("hi");
  });
});

describe("parseSavedMediumPage", () => {
  const page = readFileSync("tests/fixtures/medium-saved-page.html", "utf8");
  const result = parseSavedMediumPage(page);
  if (result.kind !== "story") throw new Error("expected a story");
  const { story } = result;
  const converted = mediumHtmlToMarkdown(story.html, story.title);

  it("reads the story's metadata and tags", () => {
    expect(story.title).toBe("Running an HTTP server inside your iOS app");
    expect(story.url).toBe(
      "https://nikhiladigaz.medium.com/running-an-http-server-inside-your-ios-app-abc123def456",
    );
    expect(story.pubDate.toISOString()).toBe("2024-02-13T04:53:20.000Z");
    expect(story.categories).toEqual(["iOS", "Swift"]);
  });

  it("converts the body with inline formatting, lists, code and embeds", () => {
    expect(converted.cover).toEqual({
      url: "https://cdn-images-1.medium.com/max/1400/1*cover.png",
      alt: "An iPhone serving a web page",
    });
    expect(converted.markdown).toContain(
      "**Use [Telegraph](https://github.com/Building42/Telegraph)** to serve `<html>` from Swift.",
    );
    expect(converted.markdown).toContain("-   Fast\n-   Small");
    // A one-line command loses Medium's guessed language; real code keeps it.
    expect(converted.markdown).toContain("```\npod install\n```");
    expect(converted.markdown).toContain('```swift\nlet server = Server()\nserver.start(port: 9000)\nprint("ok")\n```');
    expect(converted.markdown).toContain("> [View on gist.github.com](https://gist.github.com/someone/abc)");
    expect(converted.markdown).toContain("[Telegraph on GitHub](https://github.com/Building42/Telegraph)");
    expect(converted.markdown).toContain("> Ship it.");
  });

  it("skips responses and pages without story data", () => {
    const response = page.replace('"inResponseToPostResult":null', '"inResponseToPostResult":{"__typename":"Post"}');
    expect(parseSavedMediumPage(response)).toEqual({
      kind: "skipped",
      reason: "response, not an article",
    });
    expect(parseSavedMediumPage("<html><body>Just a moment...</body></html>")).toMatchObject({
      kind: "skipped",
    });
  });
});
