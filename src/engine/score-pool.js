import { rxSkin } from "./rx-skin.js";

const inWindow = (start, end, window) => start < window.endMinute && end > window.startMinute;

function hasScheduledConflict(candidate, callout) {
  if (!rxSkin.signals.alreadyScheduled.enabled) return false;
  return candidate.shifts.some((shift) =>
    shift.dayOffset === callout.dayOffset &&
    inWindow(shift.startMinute, shift.endMinute, callout.window)
  );
}

function hasTimeOff(candidate, callout) {
  if (!rxSkin.signals.timeOff.enabled) return false;
  return candidate.timeOff.some((period) =>
    callout.dayOffset >= period.firstDayOffset && callout.dayOffset <= period.lastDayOffset
  );
}

function recentCoverageCount(candidate, clock) {
  return candidate.coverageDayOffsets.filter((dayOffset) => {
    const age = clock.dayIndex + dayOffset - clock.dayIndex;
    return age > -rxSkin.coverageWindowDays && age <= 0;
  }).length;
}

function restBeforeShift(candidate, callout, clock) {
  if (!candidate.lastShift) return null;
  const priorEnd = (clock.dayIndex + candidate.lastShift.dayOffset) * 1440 + candidate.lastShift.endMinute;
  const shiftStart = (clock.dayIndex + callout.dayOffset) * 1440 + callout.window.startMinute;
  return (shiftStart - priorEnd) / 60;
}

function reason(signalId, delta, text) {
  return { signalId, delta, text };
}

function scoreCandidate(candidate, callout, callLog, clock) {
  const scheduled = hasScheduledConflict(candidate, callout);
  if (scheduled) {
    const shift = candidate.shifts.find((entry) =>
      entry.dayOffset === callout.dayOffset && inWindow(entry.startMinute, entry.endMinute, callout.window)
    );
    return {
      memberId: candidate.id,
      state: "excluded",
      startingScore: null,
      score: null,
      rank: null,
      reasons: [reason("alreadyScheduled", null, rxSkin.reason.alreadyScheduled({ store: shift.store }))],
    };
  }

  if (hasTimeOff(candidate, callout)) {
    return {
      memberId: candidate.id,
      state: "excluded",
      startingScore: null,
      score: null,
      rank: null,
      reasons: [reason("timeOff", null, rxSkin.reason.timeOff())],
    };
  }

  const reasons = [];
  const coverageCount = rxSkin.signals.recentCoverageBurden.enabled ? recentCoverageCount(candidate, clock) : 0;
  if (coverageCount > 0) {
    const delta = coverageCount === 1 ? rxSkin.signals.recentCoverageBurden.one : rxSkin.signals.recentCoverageBurden.twoOrMore;
    reasons.push(reason("recentCoverageBurden", delta, rxSkin.reason.recentCoverageBurden({ count: coverageCount })));
  }

  const restHours = restBeforeShift(candidate, callout, clock);
  if (rxSkin.signals.quickTurnaround.enabled && restHours !== null && restHours < rxSkin.minimumRestHours) {
    reasons.push(reason("quickTurnaround", rxSkin.signals.quickTurnaround.delta, rxSkin.reason.quickTurnaround({ hours: restHours })));
  }

  const weeklyHours = candidate.projectedWeeklyHours;
  if (rxSkin.signals.weeklyHours.enabled) {
    const tier = rxSkin.weeklyHourTiers.find((entry) => weeklyHours >= entry.minimum);
    if (tier) reasons.push(reason("weeklyHours", tier.delta, rxSkin.reason.weeklyHours({ hours: weeklyHours })));
  }

  const splitShift = rxSkin.signals.splitShift.enabled && candidate.shifts.some((shift) =>
    shift.dayOffset === callout.dayOffset && shift.endMinute <= callout.window.startMinute
  );
  if (splitShift) reasons.push(reason("splitShift", rxSkin.signals.splitShift.delta, rxSkin.reason.splitShift()));

  const declinedFromLog = callLog.some((entry) => entry.memberId === candidate.id && entry.outcome === "declined");
  const declinedToday = rxSkin.signals.declinedToday.enabled && (candidate.declinedToday || declinedFromLog);
  if (declinedToday) reasons.push(reason("declinedToday", rxSkin.signals.declinedToday.delta, rxSkin.reason.declinedToday()));

  if (rxSkin.signals.lightWeek.enabled && candidate.scheduledHoursThisWeek < rxSkin.lightWeekMaximumHours) {
    reasons.push(reason("lightWeek", rxSkin.signals.lightWeek.delta, rxSkin.reason.lightWeek({ hours: candidate.scheduledHoursThisWeek })));
  }

  if (rxSkin.signals.storeFamiliarity.enabled && candidate.familiarStoreCount > 0) {
    reasons.push(reason("storeFamiliarity", rxSkin.signals.storeFamiliarity.delta, rxSkin.reason.storeFamiliarity({ count: candidate.familiarStoreCount })));
  }

  const availability = candidate.availability;
  if (rxSkin.signals.activeAvailability.enabled && availability?.flagged &&
      availability.startMinute <= callout.window.startMinute && availability.endMinute >= callout.window.endMinute) {
    reasons.push(reason("activeAvailability", rxSkin.signals.activeAvailability.delta, rxSkin.reason.activeAvailability()));
  }

  const score = rxSkin.startingScore + reasons.reduce((total, entry) => total + entry.delta, 0);
  const declined = callLog.some((entry) => entry.memberId === candidate.id && entry.outcome === "declined");
  const covering = callout.coveredBy === candidate.id;
  return {
    memberId: candidate.id,
    state: covering ? "covering" : declined ? "declined" : "active",
    startingScore: rxSkin.startingScore,
    score,
    rank: null,
    reasons,
  };
}

export function scorePool({ callout, pool, callLog = [], clock }) {
  if (!callout || !Array.isArray(pool) || !clock || !Number.isInteger(clock.dayIndex)) {
    throw new TypeError("callout, pool, and clock are required");
  }
  const compareMemberIds = (left, right) => left < right ? -1 : left > right ? 1 : 0;
  const scored = pool.map((candidate) => scoreCandidate(candidate, callout, callLog, clock));
  const active = scored
    .filter((entry) => entry.state === "active")
    .sort((a, b) => b.score - a.score || compareMemberIds(a.memberId, b.memberId));
  active.forEach((entry, index) => {
    entry.rank = index + 1;
  });
  const remaining = scored
    .filter((entry) => entry.state !== "active")
    .sort((a, b) => compareMemberIds(a.memberId, b.memberId));
  return [...active, ...remaining];
}
