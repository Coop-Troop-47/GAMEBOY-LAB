// Pixel art for the empty slot. Draw into the native buffer so it goes
// through exactly the same LCD pass as an emulated frame.
export function drawIdleScene(image, model, rect, text, tick = 0, glance = {}) {
  const color = model === "cgb";
  const [sky, light, mountain, forest, ink] = color
    ? [
        [255, 214, 126],
        [255, 252, 217],
        [222, 108, 109],
        [95, 85, 150],
        [43, 40, 75],
      ]
    : [
        [188, 211, 136],
        [219, 231, 159],
        [140, 170, 102],
        [79, 119, 75],
        [23, 58, 43],
      ];
  const box = (x, y, w, h, shade) => rect(image, x, y, w, h, shade);
  box(0, 0, 160, 144, sky);
  for (const [x, y] of [
    [-3, 23],
    [104, 14],
    [131, 34],
    [10, 43],
  ]) {
    const left = x + (Math.floor(tick / 4) % 3);
    box(left, y, 27, 2, light);
    box(left + 6, y - 3, 16, 3, light);
    box(left + 10, y - 5, 8, 2, light);
  }
  // The cartridge greets the player with the same face as the wordmark.
  // It glances at the pointer, and hops when a cartridge is picked up.
  const { x: gazeX = 0, y: gazeY = 0, hop = null } = glance;
  const excited = hop !== null;
  const top = 12 + (excited ? [0, -3, -5, -6, -5, -3][hop % 6] : [0, 0, -1, -2, -2, -1][tick % 6]);
  box(61, top + 3, 40, 38, forest);
  box(59, top, 40, 39, ink);
  box(62, top + 39, 34, 2, ink);
  box(61, top + 2, 36, 35, light);
  box(63, top + 2, 34, 6, mountain);
  for (let x = 64; x < 96; x += 4) box(x, top + 2, 2, 5, forest);
  box(64, top + 9, 30, 23, ink);
  box(66, top + 11, 26, 19, color ? [101, 221, 186] : sky);
  const blink = !excited && tick % 24 === 21;
  const eyeY = top + 14 + gazeY;
  for (const x of [71 + gazeX, 84 + gazeX]) {
    if (excited) {
      box(x - 1, eyeY - 1, 5, 7, ink);
      box(x, eyeY, 2, 2, light);
    } else box(x, blink ? eyeY + 4 : eyeY, 3, blink ? 1 : 6, ink);
  }
  // The mouth turns half as far as the eyes, like a face turning.
  const mouthX = Math.round(gazeX / 2);
  const mouthY = top + 22 + Math.max(0, gazeY - 1);
  if (excited) {
    box(75 + mouthX, mouthY, 8, 2, ink);
    box(76 + mouthX, mouthY + 2, 6, 2, ink);
    box(77 + mouthX, mouthY + 4, 4, 1, ink);
    box(77 + mouthX, mouthY + 2, 4, 2, mountain);
  } else {
    box(75 + mouthX, mouthY, 2, 2, ink);
    box(77 + mouthX, mouthY + 2, 4, 2, ink);
    box(81 + mouthX, mouthY, 2, 2, ink);
  }
  box(77, top + 34, 4, 2, forest);
  for (const [x, y] of [
    [47, 21],
    [111, 40],
    [99, 9],
  ]) {
    const size = (x + tick) % 4 === 0 ? 1 : 3;
    box(x - size, y, size * 2 + 1, 1, ink);
    box(x, y - size, 1, size * 2 + 1, ink);
  }
  for (const [label, y] of [
    ["INSERT", 61],
    ["CARTRIDGE", 79],
  ]) {
    text(image, label, 81, y + 2, light, 2, "center");
    text(image, label, 80, y, ink, 2, "center");
    text(image, label, 81, y, ink, 2, "center");
  }
  for (let x = 0; x < 160; x += 2) {
    const peak = Math.min(Math.abs(x - 23), Math.abs(x - 132));
    const y = 97 + Math.floor(peak * 0.75);
    box(x, y, 2, 144 - y, mountain);
    if (peak < 8) box(x, y, 2, 4, light);
    box(x, 110 + Math.round(7 * Math.sin(x / 10)), 2, 44, forest);
  }
  box(0, 129, 160, 15, ink);
  for (const [x, y] of [
    [3, 86],
    [14, 101],
    [25, 111],
    [135, 108],
    [145, 100],
    [157, 87],
  ]) {
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j <= 5; j++) box(x - j - i, y + 2 * j + i * 9, 2 * (j + i) + 1, 2, ink);
    }
    box(x - 1, y + 28, 3, 18, ink);
  }
  box(29, 113, 102, 19, ink);
  text(image, "OPEN LIBRARY", 85, 119, light, 1, "center");
  const arrowX = tick % 6 < 3 ? 37 : 39;
  for (let i = 0; i < 4; i++) box(arrowX + i, 119 + i, 1, 7 - 2 * i, light);
}
