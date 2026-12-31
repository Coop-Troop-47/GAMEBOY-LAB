// The one rule for outlines. Every solid thing has the same ink, and what kind of edge it is
// says how heavy: a case or a cartridge has the boldest line round its outside, and whatever
// is on, in or against it a finer one, as do its own steps, ridges and openings. Things too
// small for that line have the finest. Widths are in the console's units, and are
// the same from every angle.
const CASE = 2.24, PART = 1.12, FINE = .56;
// Inside a thing's own outline.
export const withinOf = (weight) => Math.min(weight, PART);
// Across its longest side, how small a thing has to be.
const TINY = 13;
// How strongly the far side of clear plastic shows its lines through the near side.
export const FAINT = 0.2;
export const INK = "var(--pen)";

export function weightOf({ layer, ink, scale = 1 }, ends) {
  if (ink === false) return 0;
  if (layer === "case") return CASE;
  return Math.max(...ends.map(([from, to]) => to - from)) * scale < TINY ? FINE : PART;
}
