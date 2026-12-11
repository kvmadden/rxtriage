import { test, expect } from "@playwright/test";
import { colors } from "madden-tokens/design";
import { openDemo } from "./helpers.js";

function hexToCssRgb(hex) {
  const channels = hex.slice(1).match(/.{2}/g).map((channel) => Number.parseInt(channel, 16));
  return `rgb(${channels.join(", ")})`;
}

async function auditText(page) {
  return page.evaluate(() => {
    const parse = (value) => {
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const parts = match[1].split(",").map((part) => Number.parseFloat(part.trim()));
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    };
    const composite = (front, back) => ({
      r: front.r * front.a + back.r * (1 - front.a),
      g: front.g * front.a + back.g * (1 - front.a),
      b: front.b * front.a + back.b * (1 - front.a),
      a: 1,
    });
    const luminance = ({ r, g, b }) => {
      const linear = [r, g, b].map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
    };
    const ratio = (foreground, background) => {
      const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
      return (values[0] + 0.05) / (values[1] + 0.05);
    };
    const visible = (element) => {
      const style = getComputedStyle(element);
      return element.getClientRects().length > 0 && style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity) > 0;
    };
    const textNodes = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.textContent.trim()) continue;
      const element = node.parentElement;
      if (!element || !visible(element) || element.closest('[aria-hidden="true"]')) continue;
      const style = getComputedStyle(element);
      let foreground = parse(style.color);
      if (!foreground) continue;
      let background = { r: 255, g: 255, b: 255, a: 1 };
      for (let current = element; current; current = current.parentElement) {
        const color = parse(getComputedStyle(current).backgroundColor);
        if (color) background = composite(color, background);
        if (color?.a === 1) break;
      }
      if (foreground.a < 1) foreground = composite(foreground, background);
      const fontSize = Number.parseFloat(style.fontSize);
      const contrast = ratio(foreground, background);
      textNodes.push({
        selector: element.tagName.toLowerCase() + (element.className && typeof element.className === "string" ? `.${element.className.trim().replace(/\s+/g, ".")}` : ""),
        fontSize,
        contrast: Number(contrast.toFixed(2)),
      });
    }
    const accent = getComputedStyle(document.querySelector(".app-shell")).getPropertyValue("--accent").trim();
    const probe = document.createElement("span");
    probe.style.backgroundColor = accent;
    document.body.append(probe);
    const resolvedAccent = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const markerContrasts = [...document.querySelectorAll(".delta-negative, .delta-positive")].map((element) => {
      const marker = parse(getComputedStyle(element, "::before").backgroundColor);
      const surface = parse(getComputedStyle(element.closest(".candidate-row")).backgroundColor);
      return marker && surface ? Number(ratio(marker, surface).toFixed(2)) : 1;
    });
    const coveringContrasts = [...document.querySelectorAll(".candidate-covering")].map((element) => {
      const border = parse(getComputedStyle(element).borderTopColor);
      const rowSurface = parse(getComputedStyle(element).backgroundColor);
      const pageSurface = parse(getComputedStyle(document.querySelector(".app-shell")).backgroundColor);
      return {
        row: border && rowSurface ? Number(ratio(border, rowSurface).toFixed(2)) : 1,
        page: border && pageSurface ? Number(ratio(border, pageSurface).toFixed(2)) : 1,
      };
    });
    return { textNodes, resolvedAccent, markerContrasts, coveringContrasts };
  });
}

async function expectAudit(page) {
  const { textNodes, resolvedAccent, markerContrasts, coveringContrasts } = await auditText(page);
  expect(textNodes.length, "the rendered text sweep must see real elements").toBeGreaterThan(0);
  const tooSmall = textNodes.filter((entry) => entry.fontSize < 12);
  const lowContrast = textNodes.filter((entry) => entry.contrast < 4.5);
  expect.soft(resolvedAccent, "the Triage accent token must resolve").toBe("rgb(224, 82, 82)");
  expect.soft(tooSmall, JSON.stringify(tooSmall)).toEqual([]);
  expect.soft(lowContrast, JSON.stringify(lowContrast)).toEqual([]);
  expect.soft(markerContrasts.filter((contrast) => contrast < 3), JSON.stringify(markerContrasts)).toEqual([]);
  expect.soft(coveringContrasts.filter(({ row, page }) => row < 3 || page < 3), JSON.stringify(coveringContrasts)).toEqual([]);

  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  const focusAudit = [];
  const expectedFocusStops = await page.locator('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])').count();
  for (let stop = 0; stop < 80; stop += 1) {
    await page.keyboard.press("Tab");
    const focus = await page.evaluate(() => {
      const element = document.activeElement;
      if (!window.__triageFirstFocus) window.__triageFirstFocus = element;
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return {
        label: element.getAttribute("aria-label") || element.innerText || element.tagName,
        focusable: element.matches('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'),
        outlineStyle: style.outlineStyle,
        outlineWidth: Number.parseFloat(style.outlineWidth),
        outlineColor: style.outlineColor,
        boxShadow: style.boxShadow,
        inViewport: rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth,
        sameAsFirst: element === window.__triageFirstFocus,
      };
    });
    if (stop > 0 && focus.sameAsFirst) {
      break;
    }
    if (!focus.focusable) continue;
    delete focus.focusable;
    delete focus.sameAsFirst;
    focusAudit.push(focus);
  }
  expect.soft(focusAudit.length, "tab traversal must visit every focus stop and return to its start").toBeGreaterThan(1);
  expect.soft(focusAudit.length, "every visible focusable control must be visited").toBe(expectedFocusStops);
  expect.soft(focusAudit.every((focus) => focus.inViewport), JSON.stringify(focusAudit)).toBe(true);
  expect.soft(focusAudit.filter((focus) => focus.outlineStyle === "none" || !(focus.outlineWidth > 0) && focus.boxShadow === "none"), JSON.stringify(focusAudit)).toEqual([]);
  expect.soft(focusAudit.filter((focus) => focus.outlineStyle !== "none").every((focus) => focus.outlineColor === "rgb(224, 82, 82)"), JSON.stringify(focusAudit)).toBe(true);
  await page.evaluate(() => { delete window.__triageFirstFocus; });
}

for (const beat of ["initial", "reasons", "outcomes", "covered"]) {
  test(`visual audit ${beat} beat`, async ({ page }) => {
    await openDemo(page);
    const firstRow = page.locator(".candidate-row").first();
    if (beat === "reasons") {
      await firstRow.getByRole("button", { name: "Check details" }).click();
    } else if (beat === "outcomes" || beat === "covered") {
      await firstRow.getByRole("button", { name: "Log call" }).click();
      if (beat === "covered") {
        await firstRow.getByRole("button", { name: "Will cover" }).click();
        await expect(firstRow).toHaveAccessibleName(/covering/i);
        await expect(firstRow.locator(".candidate-rank")).not.toHaveAttribute("aria-label");
      }
    }
    await expectAudit(page);
    if (beat === "covered") {
      await expect(page.locator(".candidate-covering")).toHaveCSS(
        "border-top-color",
        hexToCssRgb(colors.semantic.success.lightStrong),
      );
    }
  });
}

test("accent is visible on both app entries", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Ready when a shift opens." })).toBeVisible();
  await expect(page.locator(".topbar-home .wordmark-mark")).toHaveCSS("color", "rgb(205, 37, 37)");
  await expect(page.locator(".topbar-home .wordmark-mark rect")).toHaveCount(3);
  await expect(page.locator(".empty-state-mark")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open the fictional demo" })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Open the fictional demo" })).toHaveCSS("background-color", "rgb(205, 37, 37)");
  await page.goto("/demo/");
  await expect(page.locator(".wordmark-mark")).toHaveCSS("color", "rgb(205, 37, 37)");
  await expect(page.locator(".callout-card")).toHaveCSS("border-left-color", "rgb(224, 82, 82)");
  await expect(page.locator(".status-dot")).toHaveCSS("background-color", "rgb(224, 82, 82)");
  await page.locator(".candidate-row").first().getByRole("button", { name: "Log call" }).click();
  await expect(page.getByRole("button", { name: "Will cover" }).first()).toHaveCSS("background-color", "rgb(205, 37, 37)");
});


test("landing centers one clear entry on desktop without duplicate branding", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Open the fictional demo" })).toHaveCount(1);
  await expect(page.locator(".topbar-home .topbar-actions")).toHaveCount(0);
  await expect(page.locator(".wordmark-mark")).toHaveCount(1);
  await expect(page.locator(".empty-state-mark")).toHaveCount(0);
  const placement = await page.evaluate(() => {
    const topbar = document.querySelector(".topbar-home").getBoundingClientRect();
    const card = document.querySelector(".empty-state").getBoundingClientRect();
    return { above: card.top - topbar.bottom, below: window.innerHeight - card.bottom };
  });
  // The landing fills the frame under the header instead of floating a small card.
  expect(placement.above).toBeGreaterThanOrEqual(0);
  expect(placement.below).toBeGreaterThanOrEqual(0);
  expect(placement.above + placement.below, JSON.stringify(placement)).toBeLessThanOrEqual(2);
});

test("both entries carry the source build SHA", async ({ page }) => {
  await page.goto("/demo/");
  const demoSha = await page.locator("html").getAttribute("data-build-sha");
  expect(demoSha).toMatch(/^[a-f0-9]{40}$/);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-build-sha", demoSha);
});

for (const [width, height] of [[430, 745], [390, 664], [375, 548]]) {
  test(`phone landing keeps the demo action in one card at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const header = page.locator(".topbar-home");
    await expect(header.locator(".wordmark")).toBeVisible();
    await expect(header.locator(".topbar-actions")).toHaveCount(0);
    const demoLink = page.getByRole("link", { name: "Open the fictional demo" });
    await expect(demoLink).toBeVisible();

    const bounds = await page.evaluate(() => {
      const headerRect = document.querySelector(".topbar-home").getBoundingClientRect();
      const actionRect = document.querySelector(".empty-demo-link").getBoundingClientRect();
      return {
        headerHeight: headerRect.height,
        actionBottom: actionRect.bottom,
        scrollWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
      };
    });
    expect(bounds.headerHeight, "the logo header stays on a single row").toBeLessThanOrEqual(80);
    expect(bounds.actionBottom, "the sole phone action fits on the first screen").toBeLessThanOrEqual(height);
    expect(bounds.scrollWidth).toBeLessThanOrEqual(bounds.viewportWidth);
    await demoLink.click();
    await expect(page.getByRole("heading", { name: "Who can cover" })).toBeVisible();
  });
}

for (const [width, height] of [[430, 745], [390, 664], [375, 548]]) {
  test(`phone demo keeps the complete candidate identifier readable at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/demo/");
    const header = page.locator(".topbar-demo");
    await expect(header.locator(".demo-label")).toBeVisible();
    await expect(header.getByRole("button", { name: "Reset demo" })).toBeVisible();
    await expect(header).toHaveCSS("position", "static");
    await expect(page.locator(".candidate-row").first()).toBeVisible();

    const firstScreen = await page.evaluate(() => {
      const first = document.querySelector(".candidate-row").getBoundingClientRect();
      const topbar = document.querySelector(".topbar-demo").getBoundingClientRect();
      const label = document.querySelector(".demo-label").getBoundingClientRect();
      const reset = document.querySelector(".reset-button").getBoundingClientRect();
      return {
        headerHeight: topbar.height,
        firstRowBottom: first.bottom,
        labelRight: label.right,
        resetRight: reset.right,
        viewportWidth: innerWidth,
      };
    });
    expect(firstScreen.headerHeight, "the full fictional demo label and Reset fit in a single phone header row").toBeLessThanOrEqual(80);
    expect(firstScreen.firstRowBottom, "the first candidate and its Log call action fit without scrolling").toBeLessThanOrEqual(height);
    expect(firstScreen.labelRight).toBeLessThanOrEqual(firstScreen.viewportWidth);
    expect(firstScreen.resetRight).toBeLessThanOrEqual(firstScreen.viewportWidth);

    const clipped = await page.locator(".candidate-row").evaluateAll((rows) =>
      rows.flatMap((row) =>
        [...row.querySelectorAll(".candidate-heading h3, .lead-reason")]
          .filter((element) => element.scrollWidth > element.clientWidth + 1)
          .map((element) => element.textContent.trim()),
      ),
    );
    expect(clipped, "numbered candidate names and coverage details must not lose their distinguishing text").toEqual([]);

    // Measure, scroll and measure again in one synchronous step. A static
    // header moves up by exactly the scroll distance. A sticky one would not.
    const drift = await header.evaluate((element) => {
      window.scrollTo(0, 0);
      const before = element.getBoundingClientRect().bottom;
      window.scrollTo(0, 500);
      const scrolled = window.scrollY;
      const after = element.getBoundingClientRect().bottom;
      return scrolled > 0 ? Math.abs(after - (before - scrolled)) : 0;
    });
    expect(drift, "the demo header must not obscure candidate rows after scrolling").toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
