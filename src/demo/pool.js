import world from "./world-slice.json";

const anchorWorldStore = world.stores.find((store) => store.storeNumber === world.anchorStore.storeNumber);
const nearbyStores = world.stores.filter((store) => store.districtId === anchorWorldStore.districtId);
const cast = world.cast.people.filter((person) => !/technician/i.test(person.role));

// The demo carries no person names. Every candidate reads as a numbered
// pharmacist on file, and the role column carries the role.
function onFileName(position) {
  return `Pharmacist on file ${position}`;
}

const castMembers = cast.map((person, index) => {
  const home = world.stores.find((store) => store.storeNumber === person.store) ?? anchorWorldStore;
  const isManager = /manager/i.test(person.role);
  return {
    id: `cast-${person.id}`,
    name: onFileName(index + 1),
    role: isManager ? "Pharmacy manager" : person.store ? "Staff RPh" : "Floater RPh",
    homeStore: home,
    source: "cast",
    sourceIndex: index,
  };
});

// One pharmacy manager per nearby store, skipping the anchor store, whose
// manager is already in the cast.
const managerMembers = nearbyStores
  .filter((store) => store.storeNumber !== anchorWorldStore.storeNumber)
  .slice(0, 4)
  .map((store, index) => ({
    id: `manager-${index + 1}`,
    name: onFileName(castMembers.length + index + 1),
    role: "Pharmacy manager",
    homeStore: store,
    source: "world-manager",
    sourceIndex: index,
  }));

function makeFacts(member, index) {
  const nonAnchor = nearbyStores.find((store) => store.storeNumber !== world.anchorStore.storeNumber) ?? anchorWorldStore;
  const candidate = {
    id: member.id,
    name: member.name,
    role: member.role,
    homeStore: {
      number: member.homeStore.storeNumber,
      label: member.homeStore.label,
      city: member.homeStore.city,
    },
    shifts: [],
    timeOff: [],
    coverageDayOffsets: [],
    lastShift: null,
    projectedWeeklyHours: 36,
    scheduledHoursThisWeek: 36,
    declinedToday: false,
    familiarStoreCount: 0,
    availability: { flagged: false, startMinute: 0, endMinute: 0 },
  };

  if (index === 0) {
    candidate.shifts.push({
      dayOffset: 0,
      store: nonAnchor.label,
      startMinute: 480,
      endMinute: 720,
    });
  } else if (index === 1) {
    candidate.timeOff.push({ firstDayOffset: 0, lastDayOffset: 0 });
  } else {
    const profiles = [
      { projectedWeeklyHours: 24, scheduledHoursThisWeek: 24, restEnd: 1380, familiarity: 2, availability: true },
      { projectedWeeklyHours: 40, scheduledHoursThisWeek: 28, restEnd: 1320, familiarity: 1, availability: false },
      { projectedWeeklyHours: 48, scheduledHoursThisWeek: 32, restEnd: 1260, familiarity: 0, availability: true },
      { projectedWeeklyHours: 35, scheduledHoursThisWeek: 31, restEnd: 1200, familiarity: 3, availability: true },
      { projectedWeeklyHours: 39, scheduledHoursThisWeek: 34, restEnd: 1320, familiarity: 1, availability: false },
      { projectedWeeklyHours: 41, scheduledHoursThisWeek: 30, restEnd: 1260, familiarity: 2, availability: true },
      { projectedWeeklyHours: 36, scheduledHoursThisWeek: 36, restEnd: 1320, familiarity: 0, availability: false },
    ];
    const profile = profiles[(index - 2) % profiles.length];
    candidate.projectedWeeklyHours = profile.projectedWeeklyHours;
    candidate.scheduledHoursThisWeek = profile.scheduledHoursThisWeek;
    candidate.lastShift = { dayOffset: -1, endMinute: profile.restEnd };
    candidate.familiarStoreCount = profile.familiarity;
    candidate.availability = { flagged: profile.availability, startMinute: 360, endMinute: 840 };

    if (index === 3) {
      candidate.lastShift = { dayOffset: 0, endMinute: 300 };
      candidate.shifts.push({ dayOffset: 0, store: nonAnchor.label, startMinute: 240, endMinute: 300 });
    }
    if (index === 4) candidate.coverageDayOffsets = [-1];
    if (index === 5) candidate.coverageDayOffsets = [-6, -3];
    if (index === 6) candidate.declinedToday = true;
  }

  return candidate;
}

export const seedPool = Object.freeze([...castMembers, ...managerMembers].map(makeFacts));

export const seedCallout = Object.freeze({
  id: "callout-opening-01",
  store: Object.freeze({
    number: world.anchorStore.storeNumber,
    label: world.anchorStore.label,
    city: world.anchorStore.city,
    district: world.anchorStore.district,
  }),
  roleNeeded: "pharmacist",
  dayOffset: 0,
  window: Object.freeze({ startMinute: 360, endMinute: 840 }),
  reportedAt: "05:42",
  status: "open",
  coveredBy: null,
});

export const seedClock = Object.freeze({
  dayIndex: 0,
  dateLabel: "Wednesday, September 30",
  timezoneLabel: "ET",
  firstCallMinute: 342,
  minutesPerCall: 7,
});

export function formatCallTime(clock, sequence) {
  const total = clock.firstCallMinute + clock.minutesPerCall * sequence;
  const hours = Math.floor(total / 60) % 24;
  const minutes = total % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${clock.timezoneLabel}`;
}

export function buildSeed() {
  return {
    callout: { ...seedCallout },
    pool: seedPool.map((candidate) => ({
      ...candidate,
      homeStore: { ...candidate.homeStore },
      shifts: candidate.shifts.map((shift) => ({ ...shift })),
      timeOff: candidate.timeOff.map((period) => ({ ...period })),
      coverageDayOffsets: [...candidate.coverageDayOffsets],
      lastShift: candidate.lastShift ? { ...candidate.lastShift } : null,
      availability: { ...candidate.availability },
    })),
    clock: { ...seedClock },
    callLog: [],
  };
}

export const worldHash = "3d0d7f6325a57d97184d69f67bce7df107e9cbee592eb479fee2a3983faa1e28";

export const outcomeLabels = Object.freeze({
  "no-answer": "No answer",
  declined: "Declined",
  "will-cover": "Will cover",
});

// One logged call, as a pure step. The demo clicks and the showcase both use it.
export function applyOutcome(current, memberId, outcome) {
  const sequence = current.callLog.length + 1;
  const entry = {
    sequence,
    memberId,
    outcome,
    outcomeLabel: outcomeLabels[outcome],
    time: formatCallTime(current.clock, sequence),
  };
  const callout = outcome === "will-cover"
    ? { ...current.callout, status: "covered", coveredBy: memberId }
    : current.callout;
  return { ...current, callout, callLog: [...current.callLog, entry] };
}
