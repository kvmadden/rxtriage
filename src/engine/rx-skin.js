function formatHours(value) {
  const hours = Math.round(Number(value) * 10) / 10;
  const amount = Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
  return `${amount} ${hours === 1 ? "hour" : "hours"}`;
}

export const rxSkin = Object.freeze({
  startingScore: 72,
  coverageWindowDays: 7,
  minimumRestHours: 10,
  lightWeekMaximumHours: 32,
  weeklyHourTiers: Object.freeze([
    Object.freeze({ minimum: 48, delta: -15 }),
    Object.freeze({ minimum: 40, delta: -5 }),
  ]),
  signals: Object.freeze({
    alreadyScheduled: Object.freeze({ enabled: true, kind: "exclusion", label: "Already scheduled" }),
    timeOff: Object.freeze({ enabled: true, kind: "exclusion", label: "Time off" }),
    recentCoverageBurden: Object.freeze({ enabled: true, kind: "penalty", label: "Recent coverage", one: -5, twoOrMore: -12 }),
    quickTurnaround: Object.freeze({ enabled: true, kind: "penalty", label: "Rest between shifts", delta: -12 }),
    weeklyHours: Object.freeze({ enabled: true, kind: "penalty", label: "Projected weekly hours" }),
    splitShift: Object.freeze({ enabled: true, kind: "penalty", label: "Split shift", delta: -8 }),
    declinedToday: Object.freeze({ enabled: true, kind: "penalty", label: "Declined today", delta: -8 }),
    lightWeek: Object.freeze({ enabled: true, kind: "positive", label: "Lighter week", delta: 3 }),
    storeFamiliarity: Object.freeze({ enabled: true, kind: "positive", label: "Store familiarity", delta: 6 }),
    activeAvailability: Object.freeze({ enabled: true, kind: "positive", label: "Availability", delta: 4 }),
  }),
  reason: Object.freeze({
    alreadyScheduled: (fact) => `Scheduled at ${fact.store} during this window`,
    timeOff: () => "Time off overlaps this shift window",
    recentCoverageBurden: (fact) => `Covered ${fact.count} callout${fact.count === 1 ? "" : "s"} in the last seven days`,
    quickTurnaround: (fact) => `Only ${formatHours(fact.hours)} of rest before this shift`,
    weeklyHours: (fact) => `Projected ${formatHours(fact.hours)} this week`,
    splitShift: () => "Worked at another store earlier today",
    declinedToday: () => "Declined a coverage call today",
    lightWeek: (fact) => `${formatHours(fact.hours)} scheduled this week, with room to cover`,
    storeFamiliarity: (fact) => `Worked at this store ${fact.count} time${fact.count === 1 ? "" : "s"}`,
    activeAvailability: () => "Availability covers the full shift window",
  }),
});
