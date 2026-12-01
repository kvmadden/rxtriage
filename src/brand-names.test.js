import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// The pharmacy skin is RxTriage (Kevin, 12/1). Bare "Triage" must not render
// as the product name, and the retired names and the LITE chip stay gone.
const RETIRED = [/(?<!Rx<\/span)>\s*Triage\s*</, /<title>Triage[\s<]/, /title = "Triage/, /Rx Coverage Triage/, /aria-label="Triage/, /title = `Triage/, /RxRotation/, />\s*LITE\s*</];

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(jsx?|html|css)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

describe("brand names", () => {
  const sources = files("src").concat(["index.html", "demo/index.html"]);
  it.each(sources)("%s uses no retired product name", (path) => {
    const text = readFileSync(path, "utf8");
    for (const pattern of RETIRED) expect(text).not.toMatch(pattern);
  });

  it("names the product RxTriage in both titles and the header", () => {
    expect(readFileSync("index.html", "utf8")).toMatch(/<title>RxTriage<\/title>/);
    expect(readFileSync("demo/index.html", "utf8")).toMatch(/<title>RxTriage demo/);
    expect(readFileSync("src/TriageBoard.jsx", "utf8")).toMatch(/wordmark-rx">Rx<\/span>Triage/);
  });
});
