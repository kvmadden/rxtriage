import { rxSkin } from "./rx-skin.js";
import { scorePool } from "./score-pool.js";

export const CIRCADIAN_HARD_FLOOR_HOURS = 8;
export const CIRCADIAN_CAUTION_CEILING_HOURS = rxSkin.minimumRestHours;

function restHoursBeforeCallout(candidate, callout, clock) {
  if (!candidate.lastShift) return null;
  const priorEnd = (clock.dayIndex + candidate.lastShift.dayOffset) * 1440 + candidate.lastShift.endMinute;
  const shiftStart = (clock.dayIndex + callout.dayOffset) * 1440 + callout.window.startMinute;
  return (shiftStart - priorEnd) / 60;
}

function recentCalloutCount(candidate, windowDays = rxSkin.coverageWindowDays) {
  if (!Array.isArray(candidate.coverageDayOffsets)) return 0;
  return candidate.coverageDayOffsets.filter((dayOffset) => dayOffset > -windowDays && dayOffset <= 0).length;
}

function calloutPenaltyForCount(count) {
  if (!rxSkin.signals.recentCoverageBurden.enabled || count <= 0) return 0;
  return count === 1 ? rxSkin.signals.recentCoverageBurden.one : rxSkin.signals.recentCoverageBurden.twoOrMore;
}

/**
 * Evaluate acute turnaround circadian fatigue before a pharmacist coverage shift:
 * - restHours === null or >= 10h: "clear", penalty 0
 * - 8h <= restHours < 10h: "caution-band", convex exponential penalty diagnostic
 * - restHours < 8h: "hard-alert" safety floor with steepening exponential penalty
 */
export function evaluateCircadianFatigue(
  restHours,
  {
    hardFloorHours = CIRCADIAN_HARD_FLOOR_HOURS,
    cautionCeilingHours = CIRCADIAN_CAUTION_CEILING_HOURS,
    maxCautionPenalty = 24,
    curvature = 2,
  } = {},
) {
  if (restHours === null || restHours === undefined) {
    return Object.freeze({
      status: "clear",
      hardAlert: false,
      restHours: null,
      exponentialPenalty: 0,
      linearRulePenalty: 0,
    });
  }
  if (!Number.isFinite(restHours)) {
    throw new RangeError("restHours must be finite or null");
  }
  const linearRulePenalty =
    rxSkin.signals.quickTurnaround.enabled && restHours < rxSkin.minimumRestHours
      ? rxSkin.signals.quickTurnaround.delta
      : 0;

  if (restHours >= cautionCeilingHours) {
    return Object.freeze({
      status: "clear",
      hardAlert: false,
      restHours,
      exponentialPenalty: 0,
      linearRulePenalty,
    });
  }

  const bandWidth = Math.max(1e-6, cautionCeilingHours - hardFloorHours);
  const clampedRest = Math.max(0, restHours);
  const deficitRatio = (cautionCeilingHours - clampedRest) / bandWidth;
  const scale = curvature === 0 ? deficitRatio : (Math.exp(curvature * deficitRatio) - 1) / (Math.exp(curvature) - 1);
  const exponentialPenalty = -maxCautionPenalty * scale;
  const hardAlert = restHours < hardFloorHours;

  return Object.freeze({
    status: hardAlert ? "hard-alert" : "caution-band",
    hardAlert,
    restHours,
    exponentialPenalty,
    linearRulePenalty,
  });
}

/**
 * Compute the Lorenz-curve Gini coefficient in [0, 1] over non-negative callout counts.
 * When normalizeSmallSample is true, scales by n / (n - 1) so single-floater concentration hits 1.
 */
export function computeGiniCoefficient(counts, { normalizeSmallSample = false } = {}) {
  if (!Array.isArray(counts)) throw new TypeError("counts must be an array");
  const n = counts.length;
  if (n <= 1) return 0;

  const sorted = counts.map((value) => {
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) {
      throw new RangeError("callout burden counts must be finite non-negative numbers");
    }
    return num;
  }).sort((a, b) => a - b);

  const sum = sorted.reduce((acc, v) => acc + v, 0);
  if (sum === 0) return 0;

  let weightedRankSum = 0;
  for (let i = 0; i < n; i++) {
    weightedRankSum += (i + 1) * sorted[i];
  }
  const rawGini = (2 * weightedRankSum) / (n * sum) - (n + 1) / n;
  const clamped = Math.max(0, Math.min(1, rawGini));
  if (!normalizeSmallSample) return clamped;
  return Math.max(0, Math.min(1, clamped * (n / (n - 1))));
}

/**
 * Quantify rolling callout-scramble concentration across a pharmacist pool or floater subset.
 */
export function computeCalloutBurdenGini({
  pool,
  clock,
  windowDays = rxSkin.coverageWindowDays,
  floatersOnly = false,
} = {}) {
  if (!Array.isArray(pool) || !clock || !Number.isInteger(clock.dayIndex)) {
    throw new TypeError("pool and clock with integer dayIndex are required");
  }
  const members = floatersOnly ? pool.filter((m) => /floater/i.test(m.role ?? "")) : pool;
  const counts = members.map((m) => recentCalloutCount(m, windowDays));
  const memberIds = members.map((m) => m.id);
  const totalRecentCallouts = counts.reduce((acc, c) => acc + c, 0);
  const gini = computeGiniCoefficient(counts, { normalizeSmallSample: false });
  const normalizedGini = computeGiniCoefficient(counts, { normalizeSmallSample: true });

  return Object.freeze({
    counts: Object.freeze(counts),
    memberIds: Object.freeze(memberIds),
    totalRecentCallouts,
    gini,
    normalizedGini,
    windowDays,
  });
}

function computeChallengerSensitivity(challengerEntry, candidate, leaderEntry, callout, clock, travelPointsPerMinute) {
  const tieGoesToChallenger = challengerEntry.memberId < leaderEntry.memberId;
  const rawGap = leaderEntry.score - challengerEntry.score;
  const requiredScoreGain = Math.max(0, tieGoesToChallenger ? rawGap : rawGap + 1);

  const restHours = restHoursBeforeCallout(candidate, callout, clock);
  const turnaroundGain = rxSkin.signals.quickTurnaround.enabled ? Math.abs(rxSkin.signals.quickTurnaround.delta) : 0;
  const hasRestPenalty = rxSkin.signals.quickTurnaround.enabled && restHours !== null && restHours < rxSkin.minimumRestHours;
  const restFeasible = hasRestPenalty && turnaroundGain >= requiredScoreGain;
  const hoursOfRest = Object.freeze({
    feasible: restFeasible,
    deltaHours: restFeasible ? rxSkin.minimumRestHours - restHours : null,
    resultingRestHours: restFeasible ? rxSkin.minimumRestHours : null,
    scoreGain: restFeasible ? turnaroundGain : 0,
  });

  const currentCallouts = recentCalloutCount(candidate, rxSkin.coverageWindowDays);
  const currentCalloutPenalty = calloutPenaltyForCount(currentCallouts);
  let chosenCalloutsRemoved = null;
  let chosenCalloutGain = 0;

  if (currentCallouts > 0) {
    const candidateTargets = currentCallouts >= 2 ? [1, 0] : [0];
    for (const targetCount of candidateTargets) {
      const gain = calloutPenaltyForCount(targetCount) - currentCalloutPenalty;
      if (gain >= requiredScoreGain) {
        chosenCalloutsRemoved = currentCallouts - targetCount;
        chosenCalloutGain = gain;
        break;
      }
    }
  }

  const recentCallouts = Object.freeze({
    feasible: chosenCalloutsRemoved !== null,
    calloutsRemoved: chosenCalloutsRemoved,
    deltaCallouts: chosenCalloutsRemoved !== null ? -chosenCalloutsRemoved : null,
    resultingCallouts: chosenCalloutsRemoved !== null ? currentCallouts - chosenCalloutsRemoved : null,
    scoreGain: chosenCalloutGain,
  });

  let travelFeasible = false;
  let minutesSaved = null;
  let resultingTravelMinutes = null;
  if (Number.isFinite(travelPointsPerMinute) && travelPointsPerMinute > 0) {
    const neededMinutes = requiredScoreGain / travelPointsPerMinute;
    if (candidate.travelMinutes === undefined || candidate.travelMinutes === null) {
      travelFeasible = true;
      minutesSaved = neededMinutes;
    } else if (Number.isFinite(candidate.travelMinutes) && candidate.travelMinutes >= neededMinutes) {
      travelFeasible = true;
      minutesSaved = neededMinutes;
      resultingTravelMinutes = candidate.travelMinutes - neededMinutes;
    }
  }

  const travelMinutes = Object.freeze({
    feasible: travelFeasible,
    minutesSaved,
    deltaMinutes: minutesSaved !== null ? -minutesSaved : null,
    resultingTravelMinutes,
    scoreGain: travelFeasible ? requiredScoreGain : 0,
  });

  return Object.freeze({
    memberId: challengerEntry.memberId,
    rank: challengerEntry.rank,
    score: challengerEntry.score,
    requiredScoreGain,
    circadian: evaluateCircadianFatigue(restHours),
    levers: Object.freeze({
      hoursOfRest,
      recentCallouts,
      travelMinutes,
    }),
  });
}

/**
 * Full counterfactual rank-flip sensitivity, circadian acute-fatigue floor,
 * and rolling callout-burden fairness report for a scored RxTriage pool.
 */
export function analyzeCoveragePool({
  callout,
  pool,
  callLog = [],
  clock,
  travelPointsPerMinute = 0.5,
  floatersOnlyGini = false,
} = {}) {
  const ranked = scorePool({ callout, pool, callLog, clock });
  const byId = new Map(pool.map((member) => [member.id, member]));
  const active = ranked.filter((entry) => entry.state === "active");
  const leader = active[0] ?? null;

  const challengers = leader
    ? active
        .slice(1)
        .map((entry) => computeChallengerSensitivity(entry, byId.get(entry.memberId), leader, callout, clock, travelPointsPerMinute))
    : [];

  const circadianDiagnostics = pool.map((member) => {
    const restHours = restHoursBeforeCallout(member, callout, clock);
    return Object.freeze({
      memberId: member.id,
      ...evaluateCircadianFatigue(restHours),
    });
  });

  const circadianAlerts = circadianDiagnostics.filter((diag) => diag.hardAlert);
  const burdenFairness = computeCalloutBurdenGini({
    pool,
    clock,
    windowDays: rxSkin.coverageWindowDays,
    floatersOnly: floatersOnlyGini,
  });

  return Object.freeze({
    leader: leader
      ? Object.freeze({
          memberId: leader.memberId,
          score: leader.score,
          rank: leader.rank,
          circadian: evaluateCircadianFatigue(restHoursBeforeCallout(byId.get(leader.memberId), callout, clock)),
        })
      : null,
    challengers: Object.freeze(challengers),
    circadianDiagnostics: Object.freeze(circadianDiagnostics),
    circadianAlerts: Object.freeze(circadianAlerts),
    burdenFairness,
    ranked: Object.freeze(ranked),
  });
}
