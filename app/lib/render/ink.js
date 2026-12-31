// The one rule for outlines. Every solid thing has the same ink, in the weights of the
// front-on drawing: a case has the boldest line, whatever is on or in it a finer one,
// and buttons and things too small for that line the finest. Widths are in the console's
// units. The inner half of a line round something solid is behind its own curved edge.
const CASE = 4, PART = 2, FINE = 1;
// Across its longest side, how small a thing has to be.
const TINY = 13;
// How strongly the far side of clear plastic shows its lines through the near side.
export const FAINT = 0.2;
export const INK = "var(--pen)";

export function weightOf({ layer, ink, press, scale = 1 }, ends) {
  if (ink === false) return 0;
  if (layer === "case") return CASE;
  return press || Math.max(...ends.map(([from, to]) => to - from)) * scale < TINY ? FINE : PART;
}
