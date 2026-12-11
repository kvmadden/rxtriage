import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { ALLOWED_FONT_HOSTS, APP_ORIGIN, expectNoForbiddenCopy, expectNoHorizontalOverflow, openDemo } from "./helpers.js";
import { resolveShotsDirectory } from "./shots-dir.js";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const screenshotRoot = resolveShotsDirectory(process.env.CATALYST_SHOTS_DIR, repoRoot);
mkdirSync(screenshotRoot, { recursive: true });

test("defaults screenshots to system temp and honors an explicit destination", () => {
  if (process.env.CATALYST_SHOTS_DIR) {
    expect(screenshotRoot).toBe(resolve(process.env.CATALYST_SHOTS_DIR));
    return;
  }
  const pathFromTemp = relative(tmpdir(), screenshotRoot);
  const insideTemp = !isAbsolute(pathFromTemp) && pathFromTemp !== ".." && !pathFromTemp.startsWith(`..${sep}`);
  expect(insideTemp).toBe(true);
});

test("loads the selected Open ledger look first", async ({ page }, testInfo) => {
  const outsideRequests = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.origin !== APP_ORIGIN && !ALLOWED_FONT_HOSTS.has(url.hostname)) outsideRequests.push(url.hostname);
  });

  await openDemo(page);
  await expect(page.locator(".app-shell")).toHaveAttribute("data-look", "ledger");
  await expect(page.getByRole("heading", { name: "One callout. A clear next call." })).toBeVisible();
  // Short windows show fewer rows so nothing scrolls. Two is the floor.
  expect(await page.locator(".candidate-row").count()).toBeGreaterThanOrEqual(2);
  await expect(page.locator(".callout-card")).toBeInViewport();
  await page.screenshot({ path: join(screenshotRoot, `option-ledger-${testInfo.project.name}.png`) });
  const firstThreeBoxes = await page.locator(".candidate-row").evaluateAll((rows) =>
    rows.slice(0, 3).map((row) => {
      const box = row.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom };
    })
  );
  const viewportHeight = await page.evaluate(() => window.innerHeight);
  expect(firstThreeBoxes.length).toBeGreaterThanOrEqual(2);
  expect(firstThreeBoxes.every((box) => box.top >= 0 && box.bottom <= viewportHeight), JSON.stringify({ firstThreeBoxes, viewportHeight })).toBe(true);
  await expectNoHorizontalOverflow(page);
  await expectNoForbiddenCopy(page);

  expect(outsideRequests).toEqual([]);
});

test("runs the callout, reasons and contact sequence", async ({ page }, testInfo) => {
  await openDemo(page);
  const viewport = testInfo.project.name;
  const firstRow = page.locator(".candidate-row").first();
  await page.screenshot({ path: join(screenshotRoot, `beat1-ledger-${viewport}.png`) });

  await expect(firstRow).toHaveAttribute("data-member-id", "cast-person-3");
  await expect(page.locator(".candidate-score")).toHaveCount(0);
  await expect(page.locator(".workspace")).not.toContainText(/score|points/i);
  await expect(firstRow.locator(".lead-reason")).toContainText(/rest before this shift/);
  const scoreBefore = "73"; // The fixed example still evaluates to 72 − 12 + 3 + 6 + 4.
  await firstRow.getByRole("button", { name: "Check details" }).click();
  await expect(firstRow.locator(".reason-detail")).toBeVisible();
  await expect(firstRow.locator(".factor-list li")).toHaveText([
    "Only 7 hours of rest before this shift",
    "24 hours scheduled this week, with room to cover",
    "Worked at this store 2 times",
    "Availability covers the full shift window",
  ]);
  await expect(firstRow.locator(".reason-total")).toBeHidden();
  await page.screenshot({ path: join(screenshotRoot, `beat2-ledger-${viewport}.png`), fullPage: true });
  await firstRow.getByText("How the list is ordered").click();
  await expect(firstRow.locator(".reason-total")).toBeVisible();
  const startingScore = Number(await firstRow.locator(".reason-start strong").innerText());
  const deltas = await firstRow.locator(".reason-line:not(.reason-start):not(.reason-total) strong").allInnerTexts();
  const displayedTotal = Number(await firstRow.locator(".reason-total strong").innerText());
  const displayedMath = startingScore + deltas.reduce((sum, delta) => sum + Number(delta), 0);
  expect(Number.isFinite(displayedMath)).toBe(true);
  expect(displayedMath).toBe(displayedTotal);
  expect(displayedTotal).toBe(Number(scoreBefore));
  await page.screenshot({ path: join(screenshotRoot, `calculation-${viewport}.png`), fullPage: true });

  await firstRow.getByRole("button", { name: "Hide details" }).click();
  await firstRow.getByRole("button", { name: "Log call" }).click();
  await expect(firstRow.getByRole("button", { name: "No answer" })).toBeFocused();
  await firstRow.getByRole("button", { name: "No answer" }).click();
  await expect(page.locator(".call-log-panel")).toContainText("No answer");
  await expect(page.locator(`#log-${await firstRow.getAttribute("data-member-id")}`)).toBeFocused();
  await firstRow.getByRole("button", { name: "Check details" }).click();
  await expect(firstRow.locator(".reason-total")).toBeHidden();
  await firstRow.getByText("How the list is ordered").click();
  await expect(firstRow.locator(".reason-total strong")).toHaveText(scoreBefore);
  await firstRow.getByRole("button", { name: "Hide details" }).click();

  const nextRow = page.locator(".candidate-row").nth(1);
  const declinedMemberId = await nextRow.getAttribute("data-member-id");
  await nextRow.getByRole("button", { name: "Log call" }).click();
  await nextRow.getByRole("button", { name: "Declined" }).click();
  // A decline closes that candidate for this callout. The call log keeps the record.
  await expect(page.locator(`.candidate-row[data-member-id="${declinedMemberId}"]`)).toHaveCount(0);
  await expect(page.locator(".call-log-panel")).toContainText("Declined");

  const coveringRow = page.locator(".candidate-row").first();
  const coveringMemberId = await coveringRow.getAttribute("data-member-id");
  await coveringRow.getByRole("button", { name: "Log call" }).click();
  await coveringRow.getByRole("button", { name: "Will cover" }).click();
  await expect(page.locator(".callout-status")).toContainText("Covered");
  await expect(page.locator(".covered-summary")).toBeVisible();
  const coveringResultRow = page.locator(`.candidate-row[data-member-id="${coveringMemberId}"]`);
  await expect(coveringResultRow).toHaveClass(/candidate-covering/);
  await expect(page.locator(".count-pill").first()).toContainText("available · 1 covering");
  await expect(coveringResultRow).toBeVisible();
  const coveringBounds = await coveringResultRow.boundingBox();
  const viewSize = page.viewportSize();
  expect.soft(coveringBounds && coveringBounds.y >= 0 && coveringBounds.y + coveringBounds.height <= viewSize.height, JSON.stringify({ coveringBounds, viewSize })).toBe(true);
  await expect.soft(coveringResultRow.locator(".covering-cue")).toHaveText("Covering");
  await expect.soft(coveringResultRow).toHaveAttribute("aria-label", /covering/i);
  await expect.soft(coveringResultRow.locator(".candidate-rank")).not.toHaveAttribute("aria-label");
  await expect.soft(coveringResultRow).not.toHaveAttribute("aria-label", /rank null/i);
  await expect(page.locator(".covered-lock").first()).toBeVisible();
  await page.screenshot({ path: join(screenshotRoot, `beat3-ledger-${viewport}.png`), fullPage: true });
  await expectNoForbiddenCopy(page);
});

test("phone demo keeps its status and Reset available without a sticky header hiding candidates", async ({ page }) => {
  for (const [width, height] of [[430, 745], [390, 664], [375, 548]]) {
    await page.setViewportSize({ width, height });
    await openDemo(page);

    const header = page.locator(".topbar-demo");
    const label = header.getByText("Demo · Madden Mart · fictional data");
    const reset = header.getByRole("button", { name: "Reset demo" });
    await expect(label).toBeVisible();
    await expect(reset).toBeVisible();
    await expect(header).toHaveCSS("position", "static");
    const initial = await page.evaluate(() => ({
      headerHeight: document.querySelector(".topbar-demo").getBoundingClientRect().height,
      resetHeight: document.querySelector(".reset-button").getBoundingClientRect().height,
      fullWidth: document.documentElement.scrollWidth,
    }));
    expect(initial.headerHeight, "the full badge and Reset fit on one phone header row").toBeLessThanOrEqual(80);
    expect(initial.resetHeight, "Reset remains a usable touch target").toBeGreaterThanOrEqual(44);
    expect(initial.fullWidth, "no horizontal scroll on the phone").toBeLessThanOrEqual(width);

    // The header scrolls with the page, so it can never cover candidate rows.
    // Measure, scroll and measure again in one synchronous step. A static
    // header moves up by exactly the scroll distance. A sticky one would not.
    const drift = await header.evaluate((element) => {
      window.scrollTo(0, 0);
      const before = element.getBoundingClientRect().bottom;
      window.scrollTo(0, document.documentElement.scrollHeight);
      const scrolled = window.scrollY;
      const after = element.getBoundingClientRect().bottom;
      return scrolled > 0 ? Math.abs(after - (before - scrolled)) : 0;
    });
    expect(drift, "the phone header scrolls away instead of covering candidate rows").toBeLessThanOrEqual(1);
  }
});

test("desktop keeps the demo label and Reset pinned while scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemo(page);
  const header = page.locator(".topbar-demo");
  const label = header.getByText("Demo · Madden Mart · fictional data");
  const reset = header.getByRole("button", { name: "Reset demo" });
  await expect(header).toHaveCSS("position", "sticky");
  await expect(label).toBeInViewport();
  await expect(reset).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(label).toBeInViewport();
  await expect(reset).toBeInViewport();
});

test("resets the log and open panels in one click", async ({ page }) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Not available" }).click();
  const firstRow = page.locator(".candidate-row").first();
  await firstRow.getByRole("button", { name: "Check details" }).click();
  await firstRow.getByRole("button", { name: "Log call" }).click();
  await expect(firstRow.getByRole("button", { name: "No answer" })).toBeFocused();
  await firstRow.getByRole("button", { name: "No answer" }).click();
  await page.getByRole("button", { name: "Reset demo" }).click();
  await expect(page.getByRole("button", { name: "Reset demo" })).toBeFocused();
  await expect(page.locator(".call-log-panel")).toContainText("Log the first call");
  await expect(page.getByRole("button", { name: "Not available" })).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".reason-detail")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("serves the same seeded payoff at both demo paths and after reload", async ({ page }) => {
  await openDemo(page, "/demo");
  await expect(page).toHaveURL(/\/demo\/?$/);
  const before = await page.locator("body").innerText();
  await page.reload();
  const after = await page.locator("body").innerText();
  expect(after).toBe(before);
  await expect(page.getByRole("button", { name: "Reset demo" })).toBeVisible();
});

test("keeps the demo independent of font availability", async ({ page }) => {
  await page.route(/^https:\/\/fonts\./, (route) => route.abort());
  await openDemo(page);
  await expect(page.locator(".candidate-row").first()).toBeVisible();
  await page.locator(".candidate-row").first().getByRole("button", { name: "Log call" }).click();
  await expect(page.getByRole("button", { name: "Will cover" }).first()).toBeVisible();
});

test("has no real action links or broad controls", async ({ page }) => {
  await openDemo(page);
  await expect(page.locator('a[href^="tel:"], a[href^="sms:"], a[href^="mailto:"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: /share|print|export|email|admin|install/i })).toHaveCount(0);
});

test("keeps the normal entry available and links into the demo", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Ready when a shift opens." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the fictional demo" })).toHaveAttribute("href", "/demo/");
  await expect(page.getByText("Demo · Madden Mart · fictional data")).toHaveCount(0);
});
