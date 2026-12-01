import { describe, expect, it } from "vitest";
import { scorePool } from "../engine/score-pool.js";
import { buildShowcase, isShowcaseUrl } from "./showcase.js";

describe("showcase state", () => {
  it("opens on a scramble covered after three calls", () => {
    const state = buildShowcase();
    expect(state.callLog.map((entry) => entry.outcome)).toEqual(["no-answer", "declined", "will-cover"]);
    expect(state.callout.status).toBe("covered");
    const rows = scorePool({ callout: state.callout, pool: state.pool, callLog: state.callLog, clock: state.clock });
    expect(rows.filter((row) => row.state === "covering")).toHaveLength(1);
    expect(rows.filter((row) => row.state === "declined")).toHaveLength(1);
  });

  it("only turns on for showcase=1", () => {
    expect(isShowcaseUrl("?showcase=1")).toBe(true);
    expect(isShowcaseUrl("?showcase=0")).toBe(false);
    expect(isShowcaseUrl("")).toBe(false);
  });
});
