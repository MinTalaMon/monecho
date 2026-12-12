import { expect, test } from "@playwright/test";

test("the foundation renders at phone and desktop sizes", async ({ page }) => {
  for (const [width, scheme] of [[375, "light"], [1280, "dark"]] as const) {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/");
    await expect(page).toHaveTitle("MonEcho — The Voice of Mon People");
    await expect(page.getByRole("heading", { name: "The Voice of Mon People" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("the production health endpoint reports the configured database state", async ({ request }) => {
  const connected = Boolean(process.env.TEST_DATABASE_URL);
  const response = await request.get("/api/health/db");
  expect(response.status()).toBe(connected ? 200 : 503);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(await response.json()).toEqual({ database: connected ? "available" : "unavailable" });
});
