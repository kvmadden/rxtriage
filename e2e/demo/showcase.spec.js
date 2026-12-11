import { test, expect } from "@playwright/test";
import { expectNoForbiddenCopy } from "./helpers.js";

test("showcase fills a 1600 by 1000 frame with the covered scramble", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/demo/?showcase=1");
  await expect(page.locator("html")).toHaveAttribute("data-showcase-ready", "1");
  await expect(page.getByRole("heading", { name: "Coverage confirmed" })).toBeVisible();
  await expect(page.locator(".candidate-covering")).toBeVisible();
  await expect(page.locator(".log-list li")).toHaveCount(3);
  await expect(page.locator(".coverage-guide")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Scheduling factors" })).toBeVisible();
  await expect(page.locator(".reason-detail, .candidate-score")).toHaveCount(0);
  await expect(page.locator(".candidate-row")).toHaveCount(1);
  await expect(page.locator(".workspace")).not.toContainText(/score|points/i);
  const size = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    scrollWidth: document.documentElement.scrollWidth,
    footerBottom: document.querySelector(".screen-footer").getBoundingClientRect().bottom,
  }));
  expect(size.scrollHeight, "no vertical scroll").toBeLessThanOrEqual(1000);
  expect(size.scrollWidth, "no sideways scroll").toBeLessThanOrEqual(1600);
  expect(size.footerBottom, "the frame is filled to the bottom").toBeGreaterThan(960);
  await expect(page).toHaveTitle("RxTriage demo · Madden Mart");
  await expectNoForbiddenCopy(page);
});

test("Reset leaves the showcase for a fresh callout", async ({ page }) => {
  await page.goto("/demo/?showcase=1");
  await page.getByRole("button", { name: "Reset demo" }).click();
  await expect(page.getByRole("heading", { name: "One callout. A clear next call." })).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-showcase-ready", "1");
  await expect(page.locator(".log-list li")).toHaveCount(0);
  expect(new URL(page.url()).search).toBe("");
});

// Kevin, 12/1: each entry screen fits with no scrolling and one focal point.
for (const [width, height] of [[1440, 900], [390, 844]]) {
  for (const path of ["/", "/demo/", "/demo/?showcase=1"]) {
    test(`${path} fits ${width}x${height} with no scroll`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const size = await page.evaluate(() => ({
        scrollHeight: document.documentElement.scrollHeight,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      expect(size.scrollHeight, "no vertical scroll").toBeLessThanOrEqual(height);
      expect(size.scrollWidth, "no sideways scroll").toBeLessThanOrEqual(width);
    });
  }
}

test("the hidden options open in one click", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/demo/");
  const shown = await page.locator(".candidate-row").count();
  expect(shown).toBeGreaterThanOrEqual(3);
  await page.getByRole("button", { name: `Show ${6 - shown} more options` }).click();
  await expect(page.locator(".candidate-row")).toHaveCount(6);
});

test("the normal demo never claims to be a showcase", async ({ page }) => {
  await page.goto("/demo/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("html")).not.toHaveAttribute("data-showcase-ready", "1");
});
