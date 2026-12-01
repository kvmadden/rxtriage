import { test, expect } from "@playwright/test";
import { openDemo } from "./helpers.js";

test("does not read or write browser storage during the demo path", async ({ page }) => {
  const cookiesBefore = await page.context().cookies();
  expect(cookiesBefore).toEqual([]);
  await page.addInitScript(() => {
    localStorage.setItem("triage-demo-sentinel", "local-stays-the-same");
    sessionStorage.setItem("triage-demo-sentinel", "session-stays-the-same");
    window.__storageWrites = [];
    window.__storageReads = [];
    for (const method of ["setItem", "removeItem", "clear"]) {
      const original = Storage.prototype[method];
      Storage.prototype[method] = function (...args) {
        window.__storageWrites.push({ method, length: args.length });
        return original.apply(this, args);
      };
    }
    const originalGetItem = Storage.prototype.getItem;
    window.__nativeStorageGet = originalGetItem;
    Storage.prototype.getItem = function (...args) {
      window.__storageReads.push({ length: args.length });
      return originalGetItem.apply(this, args);
    };
    window.__databaseOpens = 0;
    if (window.indexedDB) {
      const originalOpen = window.indexedDB.open.bind(window.indexedDB);
      window.indexedDB.open = (...args) => {
        window.__databaseOpens += 1;
        return originalOpen(...args);
      };
    }
  });

  await openDemo(page);
  await page.getByRole("button", { name: "Not available" }).click();
  await page.locator(".candidate-row").first().getByRole("button", { name: "Why this score" }).click();
  await page.locator(".candidate-row").first().getByRole("button", { name: "Log call" }).click();
  await page.getByRole("button", { name: "No answer" }).first().click();
  await page.getByRole("button", { name: "Reset demo" }).click();

  const result = await page.evaluate(() => ({
    writes: window.__storageWrites,
    reads: window.__storageReads,
    databaseOpens: window.__databaseOpens,
    local: window.__nativeStorageGet.call(localStorage, "triage-demo-sentinel"),
    session: window.__nativeStorageGet.call(sessionStorage, "triage-demo-sentinel"),
  }));
  expect(result.local).toBe("local-stays-the-same");
  expect(result.session).toBe("session-stays-the-same");
  expect(result.writes).toEqual([]);
  expect(result.reads).toEqual([]);
  expect(result.databaseOpens).toBe(0);
  expect(await page.context().cookies()).toEqual(cookiesBefore);
});
