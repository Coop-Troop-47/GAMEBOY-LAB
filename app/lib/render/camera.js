import { move, recede, size, times, turnX, turnY } from "./matrix";

export const DISTANCE = 2400;
// Everything within this many units of the face is in range.
const REACH = 1500;

// How far down a console the player's eye is, as a share of its height.
export const EYE = .25;

// From a console's own units to the page: x and y from the top left of its case, z
// from its front face. `angle` turns it from side to side and `pitch` tips it. It is seen
// from the same spot at rest as in any other pose.
export function poseOf({ angle = 0, pitch = 0, y = 0, sx = 1, sy = 1 }, { width, height, side }) {
  const facing = Math.cos(angle * Math.PI / 180), eye = height * EYE;
  const reach = side / 2 + (1 - facing ** 2) * width / 2;
  return times(
    move(width / 2, eye), recede(DISTANCE), move(0, height / 2 - eye + y, -reach),
    size(sx, sy), turnX(y * 0.05 + pitch), turnY(angle), move(-width / 2, -height / 2, side / 2),
  );
}

// How something flat, `deep` behind the face of a console at rest, looks from there: how
// large, and where a point of it lands. `from` is the other way about.
export function restingAt(deep, { width, height }) {
  const scale = DISTANCE / (DISTANCE + deep), middle = [width / 2, height * EYE];
  return {
    scale,
    to: (point) => point.map((n, i) => middle[i] + (n - middle[i]) * scale),
    from: (point) => point.map((n, i) => middle[i] + (n - middle[i]) / scale),
  };
}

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
