import { describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveShotsDirectory } from "../../e2e/demo/shots-dir.js";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const realRepoRoot = realpathSync.native(repoRoot);
const tempRoot = "/tmp/triage-round5-test-temp";
const repoDirectoryName = basename(realRepoRoot);
const caseLetterIndex = repoDirectoryName.search(/[a-z]/i);
if (caseLetterIndex < 0) throw new Error("The repo folder name must contain a letter for the case-variant test");
const caseLetter = repoDirectoryName[caseLetterIndex];
const oppositeCaseLetter = caseLetter === caseLetter.toLowerCase()
  ? caseLetter.toUpperCase()
  : caseLetter.toLowerCase();
const caseVariantDirectoryName = `${repoDirectoryName.slice(0, caseLetterIndex)}${oppositeCaseLetter}${repoDirectoryName.slice(caseLetterIndex + 1)}`;
const caseVariantRepoRoot = resolve(dirname(realRepoRoot), caseVariantDirectoryName);
const caseVariantIsSameDirectory = existsSync(caseVariantRepoRoot) &&
  realpathSync.native(caseVariantRepoRoot) === realRepoRoot;

describe("demo screenshot destination", () => {
  it("rejects an absolute destination inside the repo", () => {
    expect(() => resolveShotsDirectory(resolve(repoRoot, "shots"), repoRoot, tempRoot)).toThrow(/outside the repo/);
  });

  it("rejects a relative destination inside the repo", () => {
    expect(() => resolveShotsDirectory("shots", repoRoot, tempRoot, repoRoot)).toThrow(/outside the repo/);
  });

  it("builds a case-variant path distinct from the real repo path", () => {
    expect(caseVariantRepoRoot).not.toBe(realRepoRoot);
  });

  it.skipIf(!caseVariantIsSameDirectory)("rejects a differently-cased spelling of a repo destination", () => {
    expect(() => resolveShotsDirectory(resolve(caseVariantRepoRoot, "shots"), repoRoot, tempRoot)).toThrow(/outside the repo/);
  });

  it("rejects an outside symlink that resolves into the repo", () => {
    const tempDirectory = mkdtempSync(join(tmpdir(), "triage-shots-symlink-"));
    const linkPath = join(tempDirectory, "repo-link");
    symlinkSync(repoRoot, linkPath, "dir");

    try {
      expect(() => resolveShotsDirectory(join(linkPath, "shots"), repoRoot, tempRoot)).toThrow(/outside the repo/);
    } finally {
      rmSync(tempDirectory, { recursive: true, force: true });
    }
  });

  it("accepts an explicit destination outside the repo", () => {
    const outside = resolve(repoRoot, "../../oe-artifacts/catalyst-demo/shots/triage/A11");
    expect(resolveShotsDirectory(outside, repoRoot, tempRoot)).toBe(outside);
  });

  it("defaults to a folder under the supplied system temp root", () => {
    expect(resolveShotsDirectory(undefined, repoRoot, tempRoot)).toBe(resolve(tempRoot, "triage-demo-shots"));
  });
});
