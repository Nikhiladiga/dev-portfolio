import { expect, test } from "@playwright/test";

test.describe("mobile menu", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("shows a menu button instead of the inline section links", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('[aria-label="Page sections"]')).toBeHidden();
    await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();
    await expect(page.locator("[data-site-menu]")).toBeHidden();
  });

  test("opens a dialog that keeps focus and closes with Escape", async ({ page }) => {
    await page.goto("/");
    const openButton = page.getByRole("button", { name: "Open menu" });
    await openButton.click();

    const menu = page.getByRole("dialog", { name: "Site menu" });
    await expect(menu).toBeVisible();
    await expect(openButton).toHaveAttribute("aria-expanded", "true");
    await expect(menu.getByRole("button", { name: "Close menu" })).toBeFocused();
    await expect(menu.getByRole("link")).toHaveCount(8);

    for (let index = 0; index < 10; index += 1) await page.keyboard.press("Tab");
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest("dialog")))).toBe(true);

    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(openButton).toHaveAttribute("aria-expanded", "false");
    await expect(openButton).toBeFocused();
  });

  test("a link closes the menu and goes to its section", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("dialog").getByRole("link", { name: /Writing/ }).click();

    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page).toHaveURL(/#writing$/);
    await expect(page.locator("#writing")).toBeInViewport();
  });

  test("tapping beside the panel closes it", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.mouse.click(16, 420);
    await expect(page.getByRole("dialog")).toBeHidden();
  });
});

test("wide screens keep the inline links and no menu button", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await expect(page.locator('[aria-label="Page sections"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "Open menu" })).toBeHidden();
});

test("the theme toggle is an icon button with a spoken name", async ({ page }) => {
  await page.goto("/");
  const toggle = page.locator("[data-theme-toggle]");
  await expect(toggle).toHaveText("");
  await expect(toggle).toHaveAccessibleName(/^Switch to (dark|light) theme$/);
  await expect(toggle).toHaveAttribute("title", /^Switch to (dark|light) theme$/);
});
