import { expect } from "@playwright/test";

export const APP_ORIGIN = `http://127.0.0.1:${process.env.DEMO_PORT || "5171"}`;
export const ALLOWED_FONT_HOSTS = new Set(["fonts.googleapis.com", "fonts.gstatic.com"]);
const forbiddenCopyTerms = [
  "CVS",
  "Shingrix",
  "Prevnar",
  "Gardasil",
  "Arexvy",
  "Abrysvo",
  "Fluzone",
  "Comirnaty",
  "Spikevax",
];

export async function openDemo(page, path = "/demo/") {
  await page.goto(path);
  await expect(page.getByText("Demo · Madden Mart · fictional data")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Who can cover" })).toBeVisible();
}

export async function expectNoHorizontalOverflow(page) {
  const sizes = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: window.innerWidth,
  }));
  expect(sizes.documentWidth).toBeLessThanOrEqual(sizes.viewportWidth);
}

export async function expectNoForbiddenCopy(page) {
  const copy = await page.evaluate(() => {
    const aria = [...document.querySelectorAll("[aria-label]")].map((element) => element.getAttribute("aria-label"));
    return [document.title, document.body.innerText, ...aria].join("\n");
  });
  expect(copy).not.toMatch(/District Leader|\bDL\b|Digest|\b(?:Region|District)\s*#?\s*\d+/i);
  expect(copy).not.toMatch(new RegExp(`\\b(?:${forbiddenCopyTerms.join("|")})\\b`, "i"));
  expect(copy).not.toMatch(/[;\u2014]/);
}
