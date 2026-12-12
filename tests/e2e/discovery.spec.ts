import { expect, test } from "@playwright/test";

for (const width of [375, 768, 1024, 1440]) {
  test(`discovery, navigation and player at ${width}px`, async ({ page }, info) => {
    test.setTimeout(100_000);
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", entry => { if (entry.type() === "error") errors.push(entry.location().url + " " + entry.text()); });
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: width === 1440 ? "dark" : "light", reducedMotion: "reduce" });
    await page.goto("/");
    const mobile = width < 1024;
    const navigation = page.getByRole("navigation", { name: mobile ? "Mobile" : "Sidebar" });
    await expect(navigation).toBeVisible();
    const player = page.getByRole("region", { name: "Audio player preview" });
    await expect(player).toBeVisible();
    await expect(player.getByRole("button", { name: "Play or pause unavailable" })).toBeDisabled();
    const bounds = await player.boundingBox();
    expect(bounds!.y + bounds!.height).toBe(mobile ? (await navigation.boundingBox())!.y : 900);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath("home.png") });
    const checkWidth = async () => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    };
    await checkWidth();
    await expect(page.locator('[lang="mnw"]').first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const session = await page.context().newCDPSession(page);
    await session.send("DOM.enable");
    await session.send("CSS.enable");
    const { root } = await session.send("DOM.getDocument");
    const { nodeId } = await session.send("DOM.querySelector", { nodeId: root.nodeId, selector: '[lang="mnw"]' });
    const { fonts } = await session.send("CSS.getPlatformFontsForNode", { nodeId });
    expect(fonts.some(font => font.familyName.includes("Noto Sans Myanmar") && font.glyphCount > 0)).toBe(true);
    await page.getByRole("button", { name: mobile ? "Expand player" : "Open queue" }).click();
    const dialog = page.getByRole("dialog");
    if (mobile) await dialog.getByRole("button", { name: "Queue" }).click();
    await expect(dialog).toContainText("The queue will be available");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    if (!process.env.TEST_DATABASE_URL) return;
    await navigation.getByText("Explore", { exact: true }).click();
    await expect(page.getByRole("heading", { name: "Explore", exact: true })).toBeVisible();
    await expect(player).toContainText("Nothing playing");
    await checkWidth();
    await page.getByRole("navigation", { name: "Category filter" }).getByText("Education").click();
    await expect(page.getByText("No published podcasts", { exact: false })).toBeVisible();
    await navigation.getByText("Search", { exact: true }).click();
    const search = page.getByRole("textbox", { name: "Search shows and creators" });
    await search.fill("လိက်မန် no-match");
    await search.press("Enter");
    await expect(page.getByText(/No matches/)).toBeVisible();
    await page.getByLabel("Clear search").click();
    await expect(page.getByText("Recent searches")).toBeVisible();
    await checkWidth();
    expect(errors).toEqual([]);
  });
}

test("theme disclosure uses keyboard and remembers the selection", async ({ page }) => {
  await page.goto("/");
  const theme = page.getByLabel("Choose theme");
  await theme.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Dark" }).click();
  await page.reload();
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(18, 18, 18)");
  await theme.click();
  await page.getByRole("button", { name: "Light" }).click();
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(250, 250, 250)");
  await theme.click();
  await page.getByRole("button", { name: "System" }).click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(18, 18, 18)");
  await theme.click();
  await page.keyboard.press("Escape");
  await expect(theme).toBeFocused();
});
