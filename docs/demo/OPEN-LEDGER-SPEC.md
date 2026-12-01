# Triage demo, Open ledger

Status: selected by Kevin on 2026-09-30. Targets are 1440×900 and 1280×720.

## Composition

The screen uses a quiet ledger surface. A compact header carries the Triage mark, the fixed fictional-data label and Reset demo. The main area gives the callout and ranked pool the primary column, with score explanations and contact history in the supporting column. The call log stays adjacent to the shortlist so each contact result can be followed immediately.

## Visual hierarchy

- Keep candidate rows neutral. Use the Triage accent for the brand and the open callout status.
- Keep rank and score legible without turning each candidate into an alert.
- Reveal the score breakdown on request. Preserve the shared baseline, individual reasons and total together.
- Keep hard exclusions collapsed until requested, with each excluded person and reason available in the panel.
- Use the page's available vertical space so the callout and first three ranked rows fit at 1280×720.
- Keep the demo label and reset control in the header while the page scrolls.

## Token and interaction rules

Colors, type, spacing, radius and shadows come from the vendored `madden-tokens` package. Use IBM Plex Sans for interface text and IBM Plex Mono for numeric values. Keep spacing on the 4, 8, 12, 16, 24, 32, 48 and 64 scale, and touch targets at least 44 pixels.

The selected Open ledger look is fixed in the demo. Query parameters do not expose the unselected comparison look. Reset restores the opening data, light theme and collapsed panels.
