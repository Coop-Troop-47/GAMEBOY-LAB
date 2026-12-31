// Column by column, as WebGL and CSS both keep them.
export const still = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export const times = (...all) => all.reduce((a, b) => {
  const out = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    out[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3];
  }
  return out;
});
export const move = (x = 0, y = 0, z = 0) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
export const size = (x, y = x, z = 1) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
const turned = (degrees) => [Math.cos(degrees * Math.PI / 180), Math.sin(degrees * Math.PI / 180)];
export function turnX(degrees) {
  const [c, s] = turned(degrees);
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
}
export function turnY(degrees) {
  const [c, s] = turned(degrees);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
}
export function turnZ(degrees) {
  const [c, s] = turned(degrees);
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}
// Lower the nearer it is.
export const lean = (slope) => [1, 0, 0, 0, 0, 1, 0, 0, 0, slope, 1, 0, 0, 0, 0, 1];
// Things further back look smaller, as CSS perspective does it.
export const recede = (distance) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / distance, 0, 0, 0, 1];

// Takes perspective back out of something seen square on from `distance`, so that what is
// deep inside it lies as in a flat drawing. What is at `near` stays as large as it was. It
// goes right after the move to `at`, and `much` eases it off as the thing turns.
export function squareOn(much, near, distance, [x, y] = [0, 0]) {
  const n = much / distance;
  return [1, 0, 0, 0, 0, 1, 0, 0, -x * n, -y * n, 1, n, x * n * near, y * n * near, 0, 1 - n * near];
}

export function inverse(m) {
  const out = new Array(16);
  const s = [m[0] * m[5] - m[1] * m[4], m[0] * m[6] - m[2] * m[4], m[0] * m[7] - m[3] * m[4], m[1] * m[6] - m[2] * m[5], m[1] * m[7] - m[3] * m[5], m[2] * m[7] - m[3] * m[6]];
  const c = [m[8] * m[13] - m[9] * m[12], m[8] * m[14] - m[10] * m[12], m[8] * m[15] - m[11] * m[12], m[9] * m[14] - m[10] * m[13], m[9] * m[15] - m[11] * m[13], m[10] * m[15] - m[11] * m[14]];
  const det = s[0] * c[5] - s[1] * c[4] + s[2] * c[3] + s[3] * c[2] - s[4] * c[1] + s[5] * c[0];
  const k = det ? 1 / det : 0;
  out[0] = (m[5] * c[5] - m[6] * c[4] + m[7] * c[3]) * k;
  out[1] = (m[2] * c[4] - m[1] * c[5] - m[3] * c[3]) * k;
  out[2] = (m[13] * s[5] - m[14] * s[4] + m[15] * s[3]) * k;
  out[3] = (m[10] * s[4] - m[9] * s[5] - m[11] * s[3]) * k;
  out[4] = (m[6] * c[2] - m[4] * c[5] - m[7] * c[1]) * k;
  out[5] = (m[0] * c[5] - m[2] * c[2] + m[3] * c[1]) * k;
  out[6] = (m[14] * s[2] - m[12] * s[5] - m[15] * s[1]) * k;
  out[7] = (m[8] * s[5] - m[10] * s[2] + m[11] * s[1]) * k;
  out[8] = (m[4] * c[4] - m[5] * c[2] + m[7] * c[0]) * k;
  out[9] = (m[1] * c[2] - m[0] * c[4] - m[3] * c[0]) * k;
  out[10] = (m[12] * s[4] - m[13] * s[2] + m[15] * s[0]) * k;
  out[11] = (m[9] * s[2] - m[8] * s[4] - m[11] * s[0]) * k;
  out[12] = (m[5] * c[1] - m[4] * c[3] - m[6] * c[0]) * k;
  out[13] = (m[0] * c[3] - m[1] * c[1] + m[2] * c[0]) * k;
  out[14] = (m[13] * s[1] - m[12] * s[3] - m[14] * s[0]) * k;
  out[15] = (m[8] * s[3] - m[9] * s[1] + m[10] * s[0]) * k;
  return out;
}
