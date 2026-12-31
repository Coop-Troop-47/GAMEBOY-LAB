import { move, recede, size, times, turnX, turnY } from "./matrix";

// How much of the underside shows when a console lies square on. The case leans back
// just enough for it, and nothing gets smaller with distance, so the face is a flat
// drawing. Both ease off as the console turns or leaves the desk.
export const LIP = 7;
// A case is rounded over at the back, so its sides stop this much short of its depth.
export const SHOULDER = 10;
export const slopeOf = (side) => LIP / (side - SHOULDER);
export const DISTANCE = 2400;
// Everything within this many units of the face is in range.
const REACH = 1500;

// `angle` turns a console from side to side and `pitch` tips it.
// 1 for a console square on to the player and down on the desk, 0 for one turned or lifted.
export const likenessOf = ({ angle = 0, pitch = 0, y = 0 }) =>
  Math.max(0, Math.cos(angle * Math.PI / 180) * Math.cos(pitch * Math.PI / 180)) ** 2 * Math.max(0, 1 + Math.min(0, y) / 40);

// Undoes perspective for something whose middle is `reach` back, all of it at a likeness of 1.
export function flattened(likeness, reach) {
  const near = likeness / (DISTANCE + likeness * reach);
  return { near, flat: 1 - near * reach };
}

// From a console's own units to the page: x and y from the top left of its case, z
// from its front face. `foot` is how far its bottom edge is below the middle of the view.
export function poseOf({ angle = 0, pitch = 0, y = 0, sx = 1, sy = 1 }, { width, height, side, foot }) {
  const facing = Math.cos(angle * Math.PI / 180);
  const likeness = likenessOf({ angle, pitch, y });
  const reach = side / 2 + (1 - facing ** 2) * width / 2;
  const slope = likeness * slopeOf(side);
  const eye = height - foot;
  const { near, flat } = flattened(likeness, reach);
  const drop = likeness * (height / 2 - eye);
  const lean = [1, 0, 0, 0, 0, 1, 0, 0, 0, -slope - drop * near, 1, near, 0, slope * side / 2 + drop * (1 - flat), 0, flat];
  return times(
    move(width / 2, eye), recede(DISTANCE), move(0, height / 2 - eye),
    move(0, y, -reach), size(sx, sy), turnX(y * 0.05 + pitch), turnY(angle), lean,
    move(-width / 2, -height / 2, side / 2),
  );
}

// The same lean on its own, for a console lying square on.
export const restOf = (side) => [1, 0, 0, 0, 0, 1, 0, 0, 0, -slopeOf(side), 1, 0, 0, 0, 0, 1];

// From page units to a canvas `width` by `height` device pixels, with the units' own
// top left at `origin`.
export const lensOf = (scale, [ox, oy], width, height) => [
  2 * scale / width, 0, 0, 0, 0, -2 * scale / height, 0, 0, 0, 0, -1 / REACH, 0,
  2 * ox / width - 1, 1 - 2 * oy / height, 0, 1,
];

// Where a point lands on the page.
export function landingOf(m, [x, y, z]) {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w];
}
