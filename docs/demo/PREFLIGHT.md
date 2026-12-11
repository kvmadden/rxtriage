# Triage demo preflight

## Before the screen share

- Open `/demo/` and confirm the Open ledger screen appears without a sign-in.
- Confirm the visible demo label and Reset demo control are in the header.
- Confirm the callout and first three ranked candidates fit in the window.
- Keep the browser at 1440×900 or 1280×720 for the prepared desktop layout.
- Use the fictional callout and candidate facts only.

## During the demo

- Open Check details. Confirm that rest, availability and recent coverage appear without point totals. Verify the optional calculation under How the list is ordered.
- Open Not available to explain hard exclusions.
- Log one contact outcome and show the updated call log.
- Use Reset demo before repeating the sequence.

## Local verification

Run `npm test`, `npm run build`, `npm run check:bundle` and `npm run test:demo` from the repository root. The demo suite uses the registered port 5171 by default, builds first and exercises the production preview at both desktop sizes.

The demo keeps state in memory. It has no sign-in or backend connection and does not use browser storage. Font delivery is optional for the screen to remain usable.
