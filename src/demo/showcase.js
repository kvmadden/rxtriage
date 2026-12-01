import { scorePool } from "../engine/score-pool.js";
import { applyOutcome, buildSeed } from "./pool.js";

// The showcase opens on the finished scramble: the top pick did not answer,
// the second declined, the third said yes. Same engine, same seed, no clicks.
export const SHOWCASE_SCRIPT = Object.freeze([
  Object.freeze({ rank: 1, outcome: "no-answer" }),
  Object.freeze({ rank: 2, outcome: "declined" }),
  Object.freeze({ rank: 3, outcome: "will-cover" }),
]);

export function buildShowcase() {
  const opening = buildSeed();
  const ranked = scorePool({ callout: opening.callout, pool: opening.pool, callLog: [], clock: opening.clock })
    .filter((result) => result.state === "active");
  return SHOWCASE_SCRIPT.reduce(
    (state, step) => applyOutcome(state, ranked[step.rank - 1].memberId, step.outcome),
    opening,
  );
}

export function isShowcaseUrl(search) {
  return new URLSearchParams(search).get("showcase") === "1";
}
