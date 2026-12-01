import { test, expect } from "@playwright/test";
import { ALLOWED_FONT_HOSTS, APP_ORIGIN, openDemo } from "./helpers.js";

async function readAt({ browser, timezoneId, fakeNow }) {
  const context = await browser.newContext({ timezoneId });
  const page = await context.newPage();
  await page.addInitScript(`(() => {
    const NativeDate = Date;
    const fixed = ${fakeNow};
    window.Date = class extends NativeDate {
      constructor(...args) { super(...(args.length ? args : [fixed])); }
      static now() { return fixed; }
    };
  })()`);
  await page.route(/^https:\/\/fonts\./, (route) => route.abort());
  await openDemo(page);
  await page.locator(".candidate-row").first().getByRole("button", { name: "Log call" }).click();
  await page.getByRole("button", { name: "No answer" }).first().click();
  const text = await page.locator("body").innerText();
  await context.close();
  return text;
}

test("shows the same visible sequence under different dates and time zones", async ({ browser }) => {
  const first = await readAt({ browser, timezoneId: "America/New_York", fakeNow: 1759276800000 });
  const second = await readAt({ browser, timezoneId: "Pacific/Honolulu", fakeNow: 1900000000000 });
  expect(first).toBe(second);
});

test("does not request hosts other than its origin and the font hosts", async ({ page }, testInfo) => {
  const unexpected = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.origin !== APP_ORIGIN && !ALLOWED_FONT_HOSTS.has(url.hostname)) unexpected.push(url.hostname);
  });
  await openDemo(page);
  await page.getByRole("button", { name: "Not available" }).click();
  await page.locator(".candidate-row").first().getByRole("button", { name: "Log call" }).click();
  await page.getByRole("button", { name: "Declined" }).first().click();
  await expect(page.locator(".call-log-panel")).toContainText("Declined");
  expect(unexpected).toEqual([]);
});
