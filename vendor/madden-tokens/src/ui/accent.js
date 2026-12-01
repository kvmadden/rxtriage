// accent.js — resolve a project accent for the ROLE it plays, not just the ground
// it sits on.
//
// The 2026-07-27 accent pass shifted every project's lightness until it cleared
// 4.5:1 on both grounds. That threshold is correct — for TEXT. It is the wrong
// bar everywhere else, and applying it universally cost the brand anchor in
// places that never needed it:
//
//   WCAG 2.2 SC 1.4.3  text                      4.5:1
//   WCAG 2.2 SC 1.4.11 non-text UI (dots, bars,
//                      icons, borders, marks)    3.0:1
//   purely decorative                            no requirement
//
// So the same accent has up to three legitimate renderings on one ground. This
// module picks between them and reports WHY, so a caller can never silently ship
// a value that fails the bar its own role is held to.
//
// A note on the thing this deliberately does NOT do: a text-shadow or halo behind
// low-contrast text. WCAG computes the ratio between the foreground colour and
// its background colour — a shadow changes neither, so it moves the measured
// number not at all. Outlines and fills are measurable; haloes are not. When an
// anchor is too pale to survive as text, `chip` is the honest answer: keep the
// anchor as a FILL and put readable ink on top of it.

/** The two grounds the ecosystem actually renders on. */
export const GROUNDS = { dark: "#18181b", light: "#EEECEA" };

/** Contrast thresholds, by what the colour is doing. */
export const THRESHOLDS = { text: 4.5, ui: 3.0, decor: 0 };

/** Ink candidates for a chip fill — the ecosystem's text extremes. */
const INK = { dark: "#18181b", light: "#fafafa" };

function channel(c) {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

/** Relative luminance per WCAG 2.x. */
export function luminance(hex) {
  const h = String(hex).replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.substr(i, 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Contrast ratio between two hex colours. Always >= 1. */
export function contrastRatio(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function hexToRgb(hex) {
  const h = String(hex).replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(full.substr(i, 2), 16));
}

const hex2 = (n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");

/** hex → {h (0-360), s (0-1), l (0-1)} */
export function hexToHsl(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return { h, s, l };
}

/** {h,s,l} → hex */
export function hslToHex({ h, s, l }) {
  if (s === 0) { const v = hex2(l * 255); return `#${v}${v}${v}`; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  const hn = h / 360;
  return `#${hex2(f(hn + 1 / 3) * 255)}${hex2(f(hn) * 255)}${hex2(f(hn - 1 / 3) * 255)}`;
}

/**
 * Walk lightness away from mid in one direction, holding hue + saturation, and
 * return the first shade that clears the text bar against `fill`.
 * @returns {{ink: string, ratio: number, derived: true}|null}
 */
function walkInk(fill, { h, s }, towardDark) {
  let best = null;
  for (let step = 1; step <= 100; step += 1) {
    const l = towardDark ? 0.5 - step / 200 : 0.5 + step / 200;
    const candidate = hslToHex({ h, s, l });
    const ratio = contrastRatio(candidate, fill);
    if (ratio >= THRESHOLDS.text) return { ink: candidate, ratio, derived: true };
    best = { ink: candidate, ratio, derived: true };
  }
  return best;
}

/**
 * Ink to sit ON a given fill, at the text bar.
 *
 * Near-black / near-white cover most fills, but mid-tones defeat both — a crimson
 * or an olive sits far enough from either extreme that neither clears 4.5:1. For
 * those the ink is derived from the FILL'S OWN HUE, driven toward whichever end
 * has more room. Saturation is held; only lightness moves. Walking DOWN keeps the
 * hue and reads as a deep shade of the same colour; walking UP desaturates toward
 * white, so the pale end lands on or near white rather than a tinted pastel.
 *
 * Direction is chosen by what each end can ACHIEVE (`#000000` vs `#ffffff`), not
 * by which of the two ecosystem inks happens to win right now — those two orders
 * disagree in a narrow luminance band, and in that band the naive choice walks the
 * shallower side, exhausts it, and hands back a failing ink while the other
 * direction had a passing one. Both directions are tried before giving up.
 */
export function bestInkOn(fill) {
  const dark = contrastRatio(INK.dark, fill);
  const light = contrastRatio(INK.light, fill);
  const flat = dark >= light
    ? { ink: INK.dark, ratio: dark, passes: dark >= THRESHOLDS.text }
    : { ink: INK.light, ratio: light, passes: light >= THRESHOLDS.text };
  if (flat.passes) return flat;

  const hsl = hexToHsl(fill);
  // Reachable headroom, not current standing — see the note above.
  const towardDark = contrastRatio("#000000", fill) >= contrastRatio("#ffffff", fill);
  const candidates = [
    walkInk(fill, hsl, towardDark),
    walkInk(fill, hsl, !towardDark),
  ].filter(Boolean);

  const winner = candidates.find((c) => c.ratio >= THRESHOLDS.text)
    ?? candidates.sort((a, b) => b.ratio - a.ratio)[0];
  if (!winner) return flat;
  return { ...winner, passes: winner.ratio >= THRESHOLDS.text };
}

/**
 * Move a colour's lightness — hue and saturation held — by the smallest step that
 * clears `threshold` against `ground`. Lightens on a dark ground, darkens on a light
 * one. This is the same rule the stored distinctColor pairs were derived by, applied
 * on demand so a project doesn't need a hand-maintained hex per ground per role.
 */
export function shiftToClear(hex, ground, threshold) {
  if (contrastRatio(hex, ground) >= threshold) return hex;
  const { h, s, l } = hexToHsl(hex);
  const groundIsDark = luminance(ground) < 0.5;
  for (let step = 1; step <= 200; step += 1) {
    const next = groundIsDark
      ? Math.min(1, l + step / 200)
      : Math.max(0, l - step / 200);
    const candidate = hslToHex({ h, s, l: next });
    if (contrastRatio(candidate, ground) >= threshold) return candidate;
    if (next === 0 || next === 1) break;
  }
  return groundIsDark ? "#ffffff" : "#000000";
}

/**
 * The colour that actually represents a project.
 *
 * `accent` is the SIGNATURE colour — chosen, brand-appropriate, the one a person
 * would call "the app's colour". `distinctColor` is a slot in a 20-value
 * maximally-separable palette, built so twenty projects can sit on one chart
 * without colliding. They are not the same job, and reading the palette anchor as
 * the brand colour is what made Clinch render as flat grey when its signature is a
 * blue steel, and Visit Vantage a raw orange when its signature is gold.
 *
 * Signature wins; the palette anchor is the fallback for projects that have not
 * chosen one yet.
 */
export function brandColorOf(project) {
  const accent = project?.accent ?? null;
  if (accent) return { color: accent, source: "accent" };
  const distinct = project?.distinctColor ?? null;
  if (distinct) return { color: distinct, source: "distinctColor" };
  return { color: null, source: null };
}

/**
 * A project's SECOND brand colour, where one genuinely exists.
 *
 * This is the exception, not the shape. Almost every project has exactly one
 * accent and should keep it — the canon's rule is that the accent belongs to
 * the one action that matters on screen, and a second colour dilutes precisely
 * that. Status already has `colors.semantic`; chart series already have
 * `colors.palette`. A secondary accent is none of those jobs.
 *
 * It exists because Vantage genuinely has one — an oxblood used across its
 * surface, Δ114 from both its gold primary and `semantic.danger` — and with
 * nowhere in the registry to put it, the app invented a local
 * `--accent-secondary`. A field nobody can reach is how local re-inventions
 * start. Returns null for the projects that correctly have none.
 */
export function secondaryColorOf(project) {
  const s = project?.accentSecondary ?? null;
  return s ? { color: s, source: "accentSecondary" } : { color: null, source: null };
}

/**
 * Resolve one project's accent for a theme + role.
 *
 * @param {object} project  registry entry (or any {accent, distinctColor, distinctColorDark, distinctColorLight})
 * @param {object} [opts]
 * @param {"dark"|"light"} [opts.theme="dark"]
 * @param {"text"|"ui"|"chip"|"decor"} [opts.role="text"]
 * @param {"primary"|"secondary"} [opts.variant="primary"]  "secondary" resolves
 *   `accentSecondary`, and yields a null colour for the projects without one —
 *   which is nearly all of them. There are no stored pairs for a secondary, so
 *   its shifted value is always derived by the same rule.
 * @returns {{color: string, on: string, ratio: number, role: string, threshold: number,
 *            anchorPreserved: boolean, passes: boolean}}
 *   `color` sits on `on`. For every role but `chip`, `on` is the page ground; for
 *   `chip` the accent IS the background and `color` is the ink placed on it.
 */
export function resolveAccent(project, opts = {}) {
  const theme = opts.theme === "light" ? "light" : "dark";
  const role = opts.role || "text";
  const ground = GROUNDS[theme];
  const { color: anchor, source } =
    opts.variant === "secondary" ? secondaryColorOf(project) : brandColorOf(project);

  if (anchor == null) {
    return { color: null, on: ground, ratio: 0, role, threshold: 0, anchorPreserved: false, passes: true, source: null };
  }

  // The hand-derived pairs exist only for distinctColor. When the signature accent
  // is what's rendering, the shifted fallback is derived by the same rule instead of
  // read from a field that describes a different colour.
  const storedPair = theme === "light" ? project?.distinctColorLight : project?.distinctColorDark;
  const shiftedFor = (threshold) =>
    (source === "distinctColor" && storedPair && contrastRatio(storedPair, ground) >= threshold)
      ? storedPair
      : shiftToClear(anchor, ground, threshold);

  // The accent becomes the surface; ink carries the contrast. The anchor always
  // survives here, which is why this is the answer for the pale end of the palette.
  //
  // Two separate contrast questions live in a chip, and passing one says nothing
  // about the other: the INK against the fill (text, 4.5:1) and the FILL against
  // the page ground (the component's own boundary, 3:1 under SC 1.4.11). A mint
  // chip on the light ground is 1.00:1 — perfectly legible text on a shape you
  // cannot see the edge of. That case is reported as `needsBorder`, not as a pass,
  // and `borderColor` is the value that draws the missing edge.
  if (role === "chip") {
    const { ink, ratio } = bestInkOn(anchor);
    const fillOnGround = contrastRatio(anchor, ground);
    const needsBorder = fillOnGround < THRESHOLDS.ui;
    return {
      color: ink, on: anchor, ratio, role,
      threshold: THRESHOLDS.text, anchorPreserved: true,
      passes: ratio >= THRESHOLDS.text,
      fillOnGround, needsBorder, source,
      // Same variant, or a secondary chip would draw its edge in the PRIMARY.
      borderColor: needsBorder
        ? resolveAccent(project, { theme, role: "ui", variant: opts.variant }).color
        : null,
    };
  }

  // No contrast requirement at all — a decorative mark may be the literal hue.
  if (role === "decor") {
    return {
      color: anchor, on: ground, ratio: contrastRatio(anchor, ground), role,
      threshold: 0, anchorPreserved: true, passes: true, source,
    };
  }

  // text | ui — try the untouched anchor against this role's bar first, and fall
  // back to the shifted pair only when the anchor genuinely cannot clear it.
  const threshold = role === "ui" ? THRESHOLDS.ui : THRESHOLDS.text;
  const anchorRatio = contrastRatio(anchor, ground);
  if (anchorRatio >= threshold) {
    return { color: anchor, on: ground, ratio: anchorRatio, role, threshold, anchorPreserved: true, passes: true, source };
  }
  const shifted = shiftedFor(threshold);
  const shiftedRatio = contrastRatio(shifted, ground);
  return {
    color: shifted, on: ground, ratio: shiftedRatio, role, threshold,
    anchorPreserved: shifted.toLowerCase() === anchor.toLowerCase(),
    passes: shiftedRatio >= threshold, source,
  };
}

export default resolveAccent;
