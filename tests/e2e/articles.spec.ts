import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const ARTICLE = "/articles/goodbye-docker/";

for (const theme of ["light", "dark"] as const) {
  for (const path of ["/articles/", ARTICLE]) {
    test(`${path} in the ${theme} theme has no serious accessibility violations`, async ({
      page,
    }) => {
      await page.addInitScript(
        (value) => localStorage.setItem("portfolio-theme", value),
        theme,
      );
      await page.goto(path);
      const results = await new AxeBuilder({ page }).analyze();
      expect(
        results.violations
          .filter(({ impact }) => impact === "serious" || impact === "critical")
          .map(({ id, nodes }) => ({ id, targets: nodes.flatMap(({ target }) => target) })),
      ).toEqual([]);
    });
  }
}

for (const width of [320, 768, 1440]) {
  test(`an article has no page overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ARTICLE);
    const dimensions = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
    }));
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
  });
}

test("code blocks follow the site theme", async ({ page }) => {
  await page.goto(ARTICLE);
  const code = page.locator(".article-body pre.astro-code").first();
  const light = await code.evaluate((element) => getComputedStyle(element).backgroundColor);
  await page.locator("[data-theme-toggle]").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const dark = await code.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(light).toBe("rgb(255, 255, 255)");
  expect(dark).toBe("rgb(36, 41, 46)");
});

test("the homepage Writing section opens articles on this site", async ({ page }) => {
  await page.goto("/");
  await page.locator("#writing ol a").first().click();
  await expect(page).toHaveURL(/\/articles\/[a-z0-9-]+\/$/);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator(".article-body p").first()).toBeVisible();
});

test.describe("image zoom", () => {
  test("clicking an image enlarges it and clicking again closes it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(ARTICLE);
    const image = page.locator(".article-body img[data-zoomable]").first();
    await image.scrollIntoViewIfNeeded();
    const before = await image.boundingBox();
    await image.click();

    const overlay = page.locator(".image-zoom-overlay");
    await expect(overlay).toBeFocused();
    const clone = overlay.locator("img");
    expect(await clone.evaluate((node: HTMLImageElement) => node.src)).toBe(
      await image.evaluate((node: HTMLImageElement) => node.currentSrc),
    );
    await expect
      .poll(async () => (await clone.boundingBox())!.width)
      .toBeGreaterThan(before!.width);
    await expect(image).toHaveCSS("visibility", "hidden");

    await overlay.click();
    await expect(overlay).toHaveCount(0);
    await expect(image).toHaveCSS("visibility", "visible");
    await expect(image).toBeFocused();
  });

  test("works from the keyboard and closes with Escape", async ({ page }) => {
    await page.goto(ARTICLE);
    const image = page.locator(".article-body img[data-zoomable]").first();
    await expect(image).toHaveAttribute("role", "button");
    await image.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".image-zoom-overlay")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator(".image-zoom-overlay")).toHaveCount(0);
    await expect(image).toBeFocused();
  });

  test("closes when the reader scrolls away", async ({ page }) => {
    await page.goto(ARTICLE);
    const image = page.locator(".article-body img[data-zoomable]").first();
    await image.scrollIntoViewIfNeeded();
    await image.click();
    await expect(page.locator(".image-zoom-overlay")).toHaveCount(1);
    await page.mouse.wheel(0, 400);
    await expect(page.locator(".image-zoom-overlay")).toHaveCount(0);
  });

  test("the cover image is zoomable too", async ({ page }) => {
    await page.goto(ARTICLE);
    await expect(page.locator(".article-cover img")).toHaveAttribute("data-zoomable", "");
  });
});

test("code blocks copy their code to the clipboard", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(ARTICLE);
  const block = page.locator(".code-block").first();
  await expect(block.locator(".code-block-language")).toHaveText("Shell");
  const button = block.getByRole("button", { name: "Copy code to clipboard" });
  await expect(button).toBeVisible();

  await button.click();
  await expect(button).toHaveText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("container system start");
  await expect(page.locator("[data-copy-status]")).toHaveText("Code copied to clipboard");
  await expect(button).toHaveText("Copy", { timeout: 4000 });
});
