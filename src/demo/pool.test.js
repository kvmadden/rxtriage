import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import world from "./world.json";
import worldSlice from "./world-slice.json";
import { buildSeed, seedCallout, seedPool, worldHash } from "./pool.js";
import { scorePool } from "../engine/score-pool.js";

describe("Triage demo seed", () => {
  it("uses the pinned shared world and its anchor store", () => {
    const bytes = readFileSync("src/demo/world.json");
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(worldHash);
    expect(seedCallout.store.number).toBe(world.anchorStore.storeNumber);
    expect(seedCallout.store.city).toBe(world.anchorStore.city);
    const castStores = new Set(world.cast.people.map((person) => person.store).filter(Boolean));
    const anchorWorldStore = world.stores.find((store) => store.storeNumber === world.anchorStore.storeNumber);
    const expectedStores = world.stores.filter((store) => store.districtId === anchorWorldStore.districtId || castStores.has(store.storeNumber));
    expect(worldSlice).toEqual({ anchorStore: world.anchorStore, stores: expectedStores, cast: { people: world.cast.people } });
  });

  it("builds an independent in-memory pool with no technicians", () => {
    const first = buildSeed();
    const second = buildSeed();
    expect(first.pool.length).toBeGreaterThanOrEqual(7);
    expect(first.pool.every((candidate) => !/technician/i.test(candidate.role))).toBe(true);
    expect(first.pool).not.toBe(second.pool);
    expect(first.pool[0]).not.toBe(second.pool[0]);
  });

  it("seeds every scoring signal into a deterministic scenario", () => {
    const seed = buildSeed();
    expect(seed.pool.filter((candidate) => candidate.shifts.some((shift) => shift.startMinute < seed.callout.window.endMinute && shift.endMinute > seed.callout.window.startMinute)).length).toBeGreaterThan(0);
    expect(seed.pool.some((candidate) => candidate.timeOff.length > 0)).toBe(true);
    expect(seed.pool.some((candidate) => candidate.coverageDayOffsets.length > 0)).toBe(true);
    expect(seed.pool.some((candidate) => candidate.lastShift?.dayOffset === 0)).toBe(true);
    expect(seed.pool.some((candidate) => candidate.projectedWeeklyHours >= 40)).toBe(true);
    expect(seed.pool.some((candidate) => candidate.declinedToday)).toBe(true);
    expect(seed.pool.some((candidate) => candidate.scheduledHoursThisWeek < 32)).toBe(true);
    expect(seed.pool.some((candidate) => candidate.familiarStoreCount > 0)).toBe(true);
    expect(seed.pool.some((candidate) => candidate.availability.flagged)).toBe(true);
    const results = scorePool(seed);
    const fired = new Set(results.flatMap((result) => result.reasons.map((entry) => entry.signalId)));
    expect([...fired].sort()).toEqual([
      "activeAvailability",
      "alreadyScheduled",
      "declinedToday",
      "lightWeek",
      "quickTurnaround",
      "recentCoverageBurden",
      "splitShift",
      "storeFamiliarity",
      "timeOff",
      "weeklyHours",
    ]);
  });

  it("creates the same clock and facts on each reset", () => {
    expect(buildSeed()).toEqual(buildSeed());
    expect(seedPool.length).toBeGreaterThan(0);
  });

  it("pins the seeded ranked order and scores without exposing member labels", () => {
    const results = scorePool(buildSeed());
    const pinned = results.map((result) => [
      createHash("sha256").update(result.memberId).digest("hex").slice(0, 12),
      result.score,
    ]);
    expect(pinned).toEqual([
      ["121c7debbe2f", 73],
      ["cfea0d47d2b6", 73],
      ["8c2b1f9bc26b", 68],
      ["6ce6e4e998ae", 58],
      ["bcd9f5c37c2c", 56],
      ["6fd0a01a46ed", 44],
      ["0dba81679b29", null],
      ["615c7ed297e8", null],
    ]);
  });

  it("carries no person names in the world, the slice or the pool", () => {
    for (const source of [world, worldSlice]) {
      expect(source.anchorStore.pharmacyManager).toBeNull();
      for (const store of source.stores) expect(store.pharmacyManager).toBeNull();
      for (const person of source.cast.people) {
        expect(person.first).toBeNull();
        expect(person.full).toBeNull();
        expect(person.id).toMatch(/^person-\d+$/);
      }
    }
    expect(seedPool.map((candidate) => candidate.name)).toEqual(
      seedPool.map((_, index) => `Pharmacist on file ${index + 1}`),
    );
    expect(new Set(seedPool.map((candidate) => candidate.homeStore.number)).size).toBeGreaterThan(1);
  });
});
