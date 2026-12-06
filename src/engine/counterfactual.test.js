import { describe, expect, it } from "vitest";
import {
  analyzeCoveragePool,
  computeCalloutBurdenGini,
  computeGiniCoefficient,
  evaluateCircadianFatigue,
} from "./counterfactual.js";
import { scorePool } from "./score-pool.js";

const clock = { dayIndex: 0 };
const callout = { dayOffset: 0, window: { startMinute: 360, endMinute: 840 }, coveredBy: null };

function candidate(overrides = {}) {
  return {
    id: "pharmacist-1",
    name: "Pharmacist on file 1",
    role: "Floater RPh",
    homeStore: { number: "101", label: "Madden Mart #101", city: "Bay City" },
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

describe("RxTriage counterfactual sensitivity, circadian safety floor, and burden Gini", () => {
  it("computes exact rest-hour, callout-count, and travel-minute deltas needed to overtake rank #1", () => {
    const leader = candidate({
      id: "pharmacist-2",
      familiarStoreCount: 1, // +6 -> score 78
      travelMinutes: 30,
    });
    const shortRestChallenger = candidate({
      id: "pharmacist-1", // lexicographically ahead of pharmacist-2, so tie (78 vs 78) overtakes #1
      familiarStoreCount: 1, // +6
      lastShift: { dayOffset: -1, endMinute: 1320 }, // 8.0h rest before 06:00 -> -12 -> score 66
      travelMinutes: 35,
    });
    const heavyCalloutChallenger = candidate({
      id: "pharmacist-3", // lexicographically after pharmacist-2, so needs 79 (>78) to overtake #1
      familiarStoreCount: 1, // +6
      availability: { flagged: true, startMinute: 360, endMinute: 840 }, // +4 -> 82 before penalty
      coverageDayOffsets: [-1, -3], // 2 callouts -> -12 -> score 70
      travelMinutes: 40,
    });

    const report = analyzeCoveragePool({
      callout,
      pool: [leader, shortRestChallenger, heavyCalloutChallenger],
      callLog: [],
      clock,
      travelPointsPerMinute: 0.5,
    });

    expect(report.leader.memberId).toBe("pharmacist-2");
    expect(report.leader.score).toBe(78);

    // Challenger 1 (id "pharmacist-1" < "pharmacist-2"): needs +12 points (66 -> 78).
    // Moving from 8.0h rest to 10.0h rest (+2.0h) clears the -12 quickTurnaround penalty and flips #1.
    const c1 = report.challengers.find((c) => c.memberId === "pharmacist-1");
    expect(c1.requiredScoreGain).toBe(12);
    expect(c1.levers.hoursOfRest.feasible).toBe(true);
    expect(c1.levers.hoursOfRest.deltaHours).toBeCloseTo(2, 6);

    // Verify counterfactual flip directly in scorePool when rest increases by 2h (endMinute 1320 -> 1200)
    const flippedByRest = scorePool({
      callout,
      pool: [leader, { ...shortRestChallenger, lastShift: { dayOffset: -1, endMinute: 1200 } }, heavyCalloutChallenger],
      callLog: [],
      clock,
    });
    expect(flippedByRest[0].memberId).toBe("pharmacist-1");

    // Challenger 3 (id "pharmacist-3" > "pharmacist-2"): score 70, needs +9 points (70 -> 79 > 78).
    // Removing 1 callout only gains +7 (-12 -> -5, score 77 < 79), so it must remove both 2 callouts (+12 -> 82).
    const c3 = report.challengers.find((c) => c.memberId === "pharmacist-3");
    expect(c3.requiredScoreGain).toBe(9);
    expect(c3.levers.recentCallouts.feasible).toBe(true);
    expect(c3.levers.recentCallouts.calloutsRemoved).toBe(2);
    expect(c3.levers.recentCallouts.deltaCallouts).toBe(-2);
    expect(c3.levers.hoursOfRest.feasible).toBe(false);

    // Travel sensitivity: 9 points at 0.5 pts/min -> 18 minutes reduction (feasible from 40 min)
    expect(c3.levers.travelMinutes.feasible).toBe(true);
    expect(c3.levers.travelMinutes.minutesSaved).toBeCloseTo(18, 6);

    // Verify counterfactual flip directly in scorePool when 2 callouts are removed vs only 1
    const oneRemoved = scorePool({
      callout,
      pool: [leader, shortRestChallenger, { ...heavyCalloutChallenger, coverageDayOffsets: [-1] }],
      callLog: [],
      clock,
    });
    expect(oneRemoved[0].memberId).toBe("pharmacist-2");

    const twoRemoved = scorePool({
      callout,
      pool: [leader, shortRestChallenger, { ...heavyCalloutChallenger, coverageDayOffsets: [] }],
      callLog: [],
      clock,
    });
    expect(twoRemoved[0].memberId).toBe("pharmacist-3");
  });

  it("enforces the <8h circadian acute-fatigue hard alert and convex 8..10h exponential penalty", () => {
    const rested = evaluateCircadianFatigue(10);
    expect(rested).toMatchObject({ status: "clear", hardAlert: false, exponentialPenalty: 0 });

    const nineHours = evaluateCircadianFatigue(9);
    const eightHours = evaluateCircadianFatigue(8);
    expect(nineHours.status).toBe("caution-band");
    expect(nineHours.hardAlert).toBe(false);
    expect(eightHours.status).toBe("caution-band");
    expect(eightHours.hardAlert).toBe(false);

    // Strictly negative and strictly convex magnitude between 10h -> 9h -> 8h
    const mag10 = Math.abs(rested.exponentialPenalty);
    const mag9 = Math.abs(nineHours.exponentialPenalty);
    const mag8 = Math.abs(eightHours.exponentialPenalty);
    expect(mag9).toBeGreaterThan(mag10);
    expect(mag8).toBeGreaterThan(mag9);
    expect(mag8 - mag9).toBeGreaterThan(mag9 - mag10);

    // Under 8 hours triggers hard safety alert
    const sevenHours = evaluateCircadianFatigue(7.5);
    expect(sevenHours.status).toBe("hard-alert");
    expect(sevenHours.hardAlert).toBe(true);
    expect(Math.abs(sevenHours.exponentialPenalty)).toBeGreaterThan(mag8);

    expect(evaluateCircadianFatigue(null)).toMatchObject({
      status: "clear",
      hardAlert: false,
      exponentialPenalty: 0,
    });
  });

  it("computes rolling callout-burden Gini in [0, 1] and satisfies the Pigou-Dalton transfer principle", () => {
    expect(computeGiniCoefficient([])).toBe(0);
    expect(computeGiniCoefficient([0, 0, 0, 0])).toBe(0);
    expect(computeGiniCoefficient([3, 3, 3, 3])).toBe(0);

    // Monopoly burden on 1 of 4 floaters: population Gini = (4 - 1) / 4 = 0.75, normalized Gini = 1.0
    expect(computeGiniCoefficient([0, 0, 0, 4])).toBeCloseTo(0.75, 8);
    expect(computeGiniCoefficient([0, 0, 0, 4], { normalizeSmallSample: true })).toBeCloseTo(1, 8);

    // Pigou-Dalton progressive transfers strictly decrease Gini
    const gMonopoly = computeGiniCoefficient([0, 0, 0, 4]);
    const gStep1 = computeGiniCoefficient([0, 0, 1, 3]);
    const gStep2 = computeGiniCoefficient([0, 1, 1, 2]);
    const gEqual = computeGiniCoefficient([1, 1, 1, 1]);
    expect(gMonopoly).toBeGreaterThan(gStep1);
    expect(gStep1).toBeGreaterThan(gStep2);
    expect(gStep2).toBeGreaterThan(gEqual);
    expect(gEqual).toBe(0);

    // Rolling 7-day window filter ignores stale shifts outside (-7, 0]
    const pool = [
      candidate({ id: "f-1", coverageDayOffsets: [-1, -2, -3, -10] }), // 3 recent, 1 stale
      candidate({ id: "f-2", coverageDayOffsets: [-8] }),              // 0 recent
      candidate({ id: "f-3", coverageDayOffsets: [] }),                // 0 recent
      candidate({ id: "f-4", coverageDayOffsets: [] }),                // 0 recent
    ];
    const burden = computeCalloutBurdenGini({ pool, clock });
    expect(burden.counts).toEqual([3, 0, 0, 0]);
    expect(burden.totalRecentCallouts).toBe(3);
    expect(burden.gini).toBeCloseTo(0.75, 8);
    expect(burden.normalizedGini).toBeCloseTo(1, 8);
  });

  it("marks travel-minute flips infeasible when required time savings exceed actual travel minutes and handles excluded pools", () => {
    const leader = candidate({
      id: "pharmacist-1",
      familiarStoreCount: 1, // +6
      availability: { flagged: true, startMinute: 360, endMinute: 840 }, // +4 -> 82
      travelMinutes: 10,
    });
    const distant = candidate({
      id: "pharmacist-2",
      projectedWeeklyHours: 48, // -15 -> 57 (gap 25 -> needs 26 points -> 52 min > 12 min actual)
      travelMinutes: 12,
      lastShift: { dayOffset: 0, endMinute: 60 }, // 5h rest -> <8h hard alert
    });

    const report = analyzeCoveragePool({
      callout,
      pool: [leader, distant],
      callLog: [],
      clock,
      travelPointsPerMinute: 0.5,
    });
    expect(report.challengers[0].levers.travelMinutes.feasible).toBe(false);
    expect(report.circadianAlerts.map((a) => a.memberId)).toEqual(["pharmacist-2"]);

    const allExcluded = analyzeCoveragePool({
      callout,
      pool: [candidate({ timeOff: [{ firstDayOffset: 0, lastDayOffset: 0 }] })],
      callLog: [],
      clock,
    });
    expect(allExcluded.leader).toBeNull();
    expect(allExcluded.challengers).toEqual([]);
  });
});
