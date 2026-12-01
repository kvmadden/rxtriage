import { describe, expect, it } from "vitest";
import { scorePool } from "./score-pool.js";

const clock = { dayIndex: 0 };
const callout = { dayOffset: 0, window: { startMinute: 360, endMinute: 840 }, coveredBy: null };

function person(overrides = {}) {
  return {
    id: "candidate-a",
    name: "A. Example",
    role: "Staff RPh",
    homeStore: { number: "store-home", label: "Home pharmacy", city: "Bay City" },
    shifts: [],
    timeOff: [],
    coverageDayOffsets: [],
    lastShift: null,
    projectedWeeklyHours: 36,
    scheduledHoursThisWeek: 36,
    declinedToday: false,
    familiarStoreCount: 0,
    availability: { flagged: false, startMinute: 0, endMinute: 0 },
    ...overrides,
  };
}

const only = (candidate, callLog = []) => scorePool({ callout, pool: [candidate], callLog, clock })[0];
const deltaFor = (result, signal) => result.reasons.find((entry) => entry.signalId === signal)?.delta;

describe("Triage scoring engine", () => {
  it("excludes an overlapping shift before scoring", () => {
    const result = only(person({ shifts: [{ dayOffset: 0, store: "Other pharmacy", startMinute: 480, endMinute: 720 }] }));
    expect(result).toMatchObject({ state: "excluded", score: null, rank: null });
    expect(result.reasons[0].signalId).toBe("alreadyScheduled");
  });

  it("excludes approved time off before scoring", () => {
    const result = only(person({ timeOff: [{ firstDayOffset: 0, lastDayOffset: 0 }] }));
    expect(result).toMatchObject({ state: "excluded", score: null, rank: null });
    expect(result.reasons[0].signalId).toBe("timeOff");
  });

  it("applies the one-call coverage burden", () => {
    const result = only(person({ coverageDayOffsets: [-1] }));
    expect(deltaFor(result, "recentCoverageBurden")).toBe(-5);
    expect(result.score).toBe(67);
  });

  it("applies the two-call coverage tier once", () => {
    const result = only(person({ coverageDayOffsets: [-1, -4] }));
    expect(deltaFor(result, "recentCoverageBurden")).toBe(-12);
    expect(result.score).toBe(60);
  });

  it("keeps a coverage call exactly seven days old outside the window", () => {
    expect(deltaFor(only(person({ coverageDayOffsets: [-7] })), "recentCoverageBurden")).toBeUndefined();
    expect(deltaFor(only(person({ coverageDayOffsets: [-6] })), "recentCoverageBurden")).toBe(-5);
  });

  it("penalizes rest shorter than ten hours", () => {
    const result = only(person({ lastShift: { dayOffset: -1, endMinute: 1381 } }));
    expect(deltaFor(result, "quickTurnaround")).toBe(-12);
    expect(result.score).toBe(60);
  });

  it("does not penalize exactly ten hours of rest", () => {
    const result = only(person({ lastShift: { dayOffset: -1, endMinute: 1200 } }));
    expect(deltaFor(result, "quickTurnaround")).toBeUndefined();
    expect(result.score).toBe(72);
  });

  it("uses the lower weekly hour tier at forty hours", () => {
    const result = only(person({ projectedWeeklyHours: 40 }));
    expect(deltaFor(result, "weeklyHours")).toBe(-5);
    expect(result.score).toBe(67);
  });

  it("uses the higher weekly hour tier at forty eight hours without stacking", () => {
    const result = only(person({ projectedWeeklyHours: 48 }));
    expect(deltaFor(result, "weeklyHours")).toBe(-15);
    expect(result.score).toBe(57);
  });

  it("penalizes work at another store before the callout", () => {
    const result = only(person({ shifts: [{ dayOffset: 0, store: "Other pharmacy", startMinute: 240, endMinute: 300 }] }));
    expect(deltaFor(result, "splitShift")).toBe(-8);
    expect(result.score).toBe(64);
  });

  it("records a same-day decline as a score reason", () => {
    const result = only(person(), [{ memberId: "candidate-a", outcome: "declined" }]);
    expect(result.state).toBe("declined");
    expect(deltaFor(result, "declinedToday")).toBe(-8);
    expect(result.score).toBe(64);
    expect(result.rank).toBeNull();
  });

  it("adds capacity for fewer than thirty two booked hours", () => {
    const result = only(person({ scheduledHoursThisWeek: 31 }));
    expect(deltaFor(result, "lightWeek")).toBe(3);
    expect(result.score).toBe(75);
  });

  it("does not add light-week points at thirty two hours", () => {
    expect(deltaFor(only(person({ scheduledHoursThisWeek: 32 })), "lightWeek")).toBeUndefined();
  });

  it("adds familiarity points for a prior shift at this store", () => {
    const result = only(person({ familiarStoreCount: 1 }));
    expect(deltaFor(result, "storeFamiliarity")).toBe(6);
    expect(result.score).toBe(78);
  });

  it("adds availability points only when the whole window is covered", () => {
    const complete = only(person({ availability: { flagged: true, startMinute: 360, endMinute: 840 } }));
    const partial = only(person({ availability: { flagged: true, startMinute: 360, endMinute: 839 } }));
    expect(deltaFor(complete, "activeAvailability")).toBe(4);
    expect(deltaFor(partial, "activeAvailability")).toBeUndefined();
    expect(complete.score).toBe(76);
  });

  it("keeps no answer active with the same score and a contacted log", () => {
    const before = only(person());
    const after = only(person(), [{ memberId: "candidate-a", outcome: "no-answer" }]);
    expect(after).toMatchObject({ state: "active", score: before.score, rank: 1 });
    expect(after.reasons).toEqual(before.reasons);
  });

  it("ranks by score and then by stable member id", () => {
    const results = scorePool({
      callout,
      pool: [person({ id: "candidate-b", familiarStoreCount: 1 }), person({ id: "candidate-a", familiarStoreCount: 1 })],
      callLog: [],
      clock,
    });
    expect(results.map((entry) => [entry.memberId, entry.rank])).toEqual([["candidate-a", 1], ["candidate-b", 2]]);
  });

  it("formats one hour singularly and removes floating point noise", () => {
    const result = only(person({ lastShift: { dayOffset: 0, endMinute: 300 }, projectedWeeklyHours: 40.333 }));
    expect(result.reasons.find((entry) => entry.signalId === "quickTurnaround").text).toContain("Only 1 hour of rest");
    expect(result.reasons.find((entry) => entry.signalId === "weeklyHours").text).toBe("Projected 40.3 hours this week");
  });
});
