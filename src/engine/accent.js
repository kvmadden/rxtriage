import { accents } from "madden-tokens/accents";
import { resolveAccent } from "madden-tokens/ui/accent";

export const TRIAGE_ACCENT_ON_LIGHT = resolveAccent(
  { accent: accents.triage.accent },
  { theme: "light", role: "text" },
).color;
