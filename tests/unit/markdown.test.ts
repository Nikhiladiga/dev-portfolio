import { satteri } from "@astrojs/markdown-satteri";
import { expect, it } from "vitest";
import config from "../../astro.config.mjs";

// The site's own Markdown setup, so these also cover how the plugins are wired.
async function render(markdown: string) {
  const { processor, shikiConfig } = config.markdown as {
    processor: ReturnType<typeof satteri>;
    shikiConfig: object;
  };
  const renderer = await processor.createRenderer({
    syntaxHighlight: "shiki",
    shikiConfig,
  } as Parameters<typeof processor.createRenderer>[0]);
  return (await renderer.render(markdown)).code;
}

it("turns a backdrop title into an attribute and drops the tooltip", async () => {
  const html = await render('![A diagram](/a.png "backdrop-light")');
  expect(html).toContain('data-backdrop="light"');
  expect(html).toContain('alt="A diagram"');
  expect(html).not.toContain("backdrop-light");
  expect(await render('![A](/a.png "backdrop-dark")')).toContain('data-backdrop="dark"');
});

it("leaves other images and titles alone", async () => {
  expect(await render('![A](/a.png "A real title")')).toContain('title="A real title"');
  expect(await render("![A](/a.png)")).not.toContain("data-backdrop");
});

it("replaces syntax colors that fail contrast, one palette at a time", async () => {
  const html = (await render("```js\n// a comment\n```\n\n```markdown\n- an item\n```")).toLowerCase();
  // Comments: fine on white, too dim on the dark code background.
  expect(html).toContain("color:#6a737d;--shiki-dark:#9da7b3");
  // List markers: too light on white, fine on dark.
  expect(html).toContain("color:#b04a00;--shiki-dark:#ffab70");
});
