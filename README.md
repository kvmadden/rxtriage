# RxTriage

Live workbench: [kvmadden.com/triage](https://kvmadden.com/triage)

When a pharmacist calls out at the last minute, someone has to decide who to call first and defend that choice later. RxTriage suggests a call order, shows availability and scheduling constraints, and logs each call until the shift is covered.

The pharmacy, the people and the schedule are fictional (Madden Mart). Candidates appear as "Pharmacist on file N", and no real names, stores or schedules are used.

## What it does

- **Suggests whom to call.** The first line highlights a scheduling constraint or a useful availability detail. Review short rest or recent extra shifts before calling.
- **Shows why.** "Check details" shows the facts. "How the list is ordered" reveals the starting points, adjustments and total for anyone who wants to audit the order. "Not available" lists hard exclusions (already scheduled in the window, or time off that overlaps it) with the reason.
- **Logs the calls.** Log call records No answer, Declined or Will cover. A decline removes that candidate from this callout. A confirmed cover closes the callout and stops further calls.
- **Leaves the decision with a person.** The ranking is advice. The person making the calls stays responsible for the choice.

## The scoring rules

The rules live in one file, `src/engine/rx-skin.js`, and the screen reads them from there.

| Rule | Effect |
| --- | --- |
| Already scheduled in the window | Excluded |
| Time off overlaps the shift | Excluded |
| Covered one callout in the last seven days | Minus 5 |
| Covered two or more in the last seven days | Minus 12 |
| Less than 10 hours of rest before the shift | Minus 12 |
| Projected 40 or more hours this week | Minus 5 (48 or more: minus 15) |
| Worked at another store earlier today | Minus 8 |
| Declined a coverage call today | Minus 8 |
| 32 hours or fewer scheduled this week | Plus 3 |
| Has worked at this store before | Plus 6 |
| Availability covers the full shift | Plus 4 |

These weights are design choices for the demo, not values measured in a real pharmacy. A pilot would compare how often the first call reaches someone who covers, and how evenly coverage spreads across the team, against the current way of choosing who to call.

## Sensitivity, circadian safety floor, and fairness diagnostics

`src/engine/counterfactual.js` pairs pure operations-research diagnostics with `scorePool` without changing the ranked call order:

- **Counterfactual rank-flip sensitivity (`analyzeCoveragePool`).** Computes the exact minimum threshold deltas in hours of rest, rolling callout count, or travel minutes required for each active challenger to overtake `#1`, respecting lexicographic member-id tie breaking.
- **Circadian acute-fatigue floor (`evaluateCircadianFatigue`).** Flags turnarounds shorter than `8` hours as hard safety alerts and evaluates a convex exponential fatigue curve across the `8` to `10` hour caution band.
- **Rolling callout-burden Gini (`computeCalloutBurdenGini`, `computeGiniCoefficient`).** Quantifies Lorenz concentration (`0` to `1`, raw and finite-sample normalized) over the seven-day callout window so dispatchers can see when acute shift scrambles concentrate on the same floaters.

## Run it locally

```sh
npm ci
npm run dev
```

Open the address the dev server prints, then add `/demo/` for the walkthrough. `npm test` runs the unit tests and `npm run build` makes the production bundle. `npm run test:demo` runs the browser tests after `npx playwright install chromium`.

A 60 to 90 second presenter script is in [docs/demo/WALKTHROUGH.md](docs/demo/WALKTHROUGH.md).

## About

Independent portfolio work by Kevin Madden. Not affiliated with or sponsored by any employer. Built on personal time and equipment, using only public or synthetic data.

Copyright Kevin Madden. All rights reserved. Shared for viewing as portfolio work. No license is granted to use, copy or modify.
