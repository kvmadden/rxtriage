import { describe, expect, it } from "vitest";
import { accents } from "madden-tokens/accents";
import { resolveAccent } from "madden-tokens/ui/accent";
import { TRIAGE_ACCENT_ON_LIGHT } from "./accent.js";

describe("Triage accent resolution", () => {
  it("derives a readable light-theme text accent from the generated brand anchor", () => {
    const resolved = resolveAccent(accents.triage, { theme: "light", role: "text" });
    expect(resolved.passes).toBe(true);
    expect(resolved.ratio).toBeGreaterThanOrEqual(4.5);
    expect(resolved.color).not.toBe(accents.triage.accent);
    expect(TRIAGE_ACCENT_ON_LIGHT).toBe("#cd2525");
    expect(resolved.color).toBe(TRIAGE_ACCENT_ON_LIGHT);
  });
});
