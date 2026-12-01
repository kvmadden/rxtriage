# RxTriage

Live: [triage.kvmadden.com](https://triage.kvmadden.com/). The demo is at [triage.kvmadden.com/demo/](https://triage.kvmadden.com/demo/).

When a pharmacist calls out at the last minute, someone has to decide who to call first and defend that choice later. RxTriage ranks the people who could cover the shift, shows the reason behind every score, and logs each call until the shift is covered.

The pharmacy, the people and the schedule are fictional (Madden Mart). Candidates appear as "Pharmacist on file N", and no real names, stores or schedules are used.

## What it does

- **Ranks the pool.** Every candidate starts from the same score. Each rule adds or subtracts a stated amount, so the total is never a black box.
- **Shows why.** "Why this score" lists each adjustment. "Not available" lists hard exclusions (already scheduled in the window, or time off that overlaps it) with the reason.
- **Logs the calls.** Log call records No answer, Declined or Will cover. A decline lowers that candidate's score for the day. A confirmed cover closes the callout and stops further calls.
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
