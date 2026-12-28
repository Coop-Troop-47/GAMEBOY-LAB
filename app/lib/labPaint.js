import { hash, noise } from "./labels/pixels";

// The GAMEBOY LAB edition's paint. The case is a beaker: layers of liquid settle
// in it, bubbles climb through them, and a scale is printed up the side. It is
// drawn in chunky dithered pixels, and its sheen moves whenever the light does.
const CELL = 2;
const rgb = (hex) => (255 << 24) | (Number.parseInt(hex.slice(5, 7), 16) << 16)
  | (Number.parseInt(hex.slice(3, 5), 16) << 8) | Number.parseInt(hex.slice(1, 3), 16);
// Each liquid from its deepest tone to its sheen, then its crest and the edge of
// its bubbles. The five tones stay dark enough for cream lettering.
const LIQUIDS = {
  indigo: ["#3f3488", "#473a95", "#5040a0", "#5a46aa", "#674cb2", "#8f78d8", "#7a64c6"],
  teal: ["#165868", "#186272", "#196a78", "#1b707c", "#1f767d", "#6fd8c8", "#43a9a6"],
  blue: ["#25488f", "#29509b", "#2d59a6", "#3163ae", "#336eb2", "#6fb2ea", "#5590d2"],
  violet: ["#54349a", "#5f39a4", "#6b3fae", "#7845b4", "#864ab8", "#b98cf0", "#9a6cd6"],
  plum: ["#78307f", "#843486", "#91388c", "#9e3d8f", "#a94490", "#ee93c4", "#c868ae"],
};
const TONES = Object.fromEntries(Object.entries(LIQUIDS).map(([name, tones]) => [name, tones.map(rgb)]));
const [SHEEN, CREST, RIM] = [4, 5, 6];
const [CREAM, ACID] = ["#f6f0dd", "#c9ee62"].map(rgb);
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((value) => (value + 0.5) / 16);

// Where each liquid's surface lies, as a share of the case's height. `upright` is a
// whole console, whose levels keep clear of its lettering. Its bubbles are a centre
// and a radius, and its badge a corner. `wide` also covers a phone's touch plates.
const BEAKERS = {
  settled: {
    plastic: "indigo",
    liquids: ["teal", "blue", "violet", "plum"],
    wide: [0.5, 0.61, 0.75, 0.835],
    upright: [0.565, 0.7, 0.797, 0.887],
    bubbles: [[204, 382, 6], [184, 398, 3], [212, 406, 2], [190, 424, 10], [214, 440, 4], [196, 480, 6], [182, 496, 3], [66, 528, 6], [52, 544, 3], [62, 560, 3], [368, 498, 4]],
    badge: [40, 594],
  },
  poured: {
    plastic: "violet",
    liquids: ["plum", "indigo", "blue", "teal"],
    wide: [0.56, 0.67, 0.76, 0.87],
    upright: [0.6, 0.7, 0.785, 0.91],
    bubbles: [[186, 382, 4], [168, 398, 8], [186, 412, 3], [172, 446, 8], [190, 458, 4], [178, 470, 3], [318, 446, 6], [332, 458, 3], [222, 574, 6], [206, 584, 3], [40, 572, 4]],
    badge: [34, 508],
  },
};
// Share the pixel lettering with the header.
export const LAB_BADGE = [
  "..#########....###.........#####...########.",
  "...##...##.....###........#######..#########",
  "...##...##.....###.......###...###.###...###",
  "...##...##.....###.......###...###.###...###",
  "...##...##.....###.......###...###.###...###",
  "..##.....##....###.......###...###.########.",
  "..##.....##....###.......#########.########.",
  ".##aaaaaaa##...###.......#########.###...###",
  ".##aaaaaaa##...###.......###...###.###...###",
  "##aaaaaaaaa##..###.......###...###.###...###",
  "##aaaaaaaaa##..########..###...###.###...###",
  "#############..########..###...###.#########",
  ".###########...########..###...###.########.",
];

// Works out which layer each pixel is in, counting from the bare plastic at 0, and
// how far it lies under that layer's surface.
function settle(columns, rows, levels, swell) {
  const [width, height] = [columns * CELL, rows * CELL];
  const layer = new Uint8Array(columns * rows);
  const depth = new Float32Array(columns * rows).fill(-1);
  for (let column = 0; column < columns; column++) {
    const x = column * CELL;
    levels.forEach((level, index) => {
      const wave = (Math.sin(x / 47 + index * 2.1) * 6 + Math.sin(x / 21 + index * 4.3) * 2) * swell;
      // The top liquid clings to the walls, as it does in glass.
      const cling = index ? 0 : 9 * (Math.exp(-x / 9) + Math.exp(-(width - x) / 9));
      const top = level * height + wave - cling;
      for (let row = Math.ceil(top / CELL); row < rows; row++) {
        layer[row * columns + column] = index + 1;
        depth[row * columns + column] = row * CELL - top;
      }
    });
  }
  return { layer, depth };
}

// Returns a function that lights the paint. The light sits at (x, y), where the
// case spans -1 to 1, and `turn` is how far the case is turned, in degrees.
export function mixPaint(canvas, design, width, height) {
  const columns = Math.ceil(width / CELL);
  const rows = Math.ceil(height / CELL);
  canvas.width = columns;
  canvas.height = rows;
  const context = canvas.getContext("2d");
  const image = context.createImageData(columns, rows);
  const pixels = new Int32Array(image.data.buffer);
  const beaker = BEAKERS[design];
  const upright = height > width * 1.4 && width > 300;
  const levels = upright ? beaker.upright : beaker.wide;
  const { layer, depth } = settle(columns, rows, levels, upright ? 1 : 0.5);
  const tones = [beaker.plastic, ...beaker.liquids].map((name) => TONES[name]);

  // The print stays fixed while the liquid moves under it.
  const fixed = new Int32Array(columns * rows);
  const liquid = new Int32Array(columns * rows);
  const base = new Float32Array(columns * rows);
  for (let row = 0, i = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++, i++) {
      const under = depth[i];
      if (under >= 0 && under < CELL) liquid[i] = tones[layer[i]][CREST];
      // Liquid is brightest just under its surface.
      base[i] = 0.5 + noise(column / 35, row / 23) * 1.5 + (under < 0 ? 0.3 : Math.exp(-under / 13) * 1.5);
    }
  }
  if (upright) {
    for (const [x, y, size] of beaker.bubbles) {
      const [middle, centre, radius] = [x, y, size].map((value) => Math.round(value / CELL));
      const tone = tones[layer[centre * columns + middle]];
      for (let down = -radius; down <= radius; down++) {
        for (let across = -radius; across <= radius; across++) {
          const i = (centre + down) * columns + middle + across;
          const out = Math.round(Math.hypot(across, down));
          const lit = across + down < 0;
          if (out === radius) liquid[i] = tone[lit ? CREST : RIM];
          // A glint sits inside the lit side of the larger ones.
          else if (radius > 2 && out === radius - 2 && across < 0 && down < 0) liquid[i] = tone[CREST];
          else if (out < radius) base[i] += 0.9;
        }
      }
    }
    const [left, top] = beaker.badge.map((value) => value / CELL);
    LAB_BADGE.forEach((line, row) => Array.from(line).forEach((mark, column) => {
      if (mark !== ".") fixed[(top + row) * columns + left + column] = mark === "a" ? ACID : CREAM;
    }));
  }
  // The scale runs down the left wall, from the top surface to the base.
  for (let mark = 0, y = levels[0] * height + 14; y < height - 24; mark++, y += 10) {
    const start = Math.round(y / CELL) * columns + 5;
    fixed.fill(CREAM, start, start + (mark % 5 ? 3 : 7));
  }
  const flakes = [];
  for (let i = 0; i < fixed.length; i++) {
    if (!fixed[i] && !liquid[i] && hash(i, 77) < 0.02) flakes.push([i, hash(i, 5), tones[layer[i]][RIM]]);
  }

  const shifts = new Int32Array(columns);
  return (x, y, turn = 0, time = 0) => {
    const phase = time * .001;
    for (let col = 0; col < columns; col++) {
      shifts[col] = columns * Math.round(1.45 * Math.sin(col * .062 + phase * 1.4)
        + .85 * Math.sin(col * .027 - phase * 1.8));
    }
    const swing = Math.sin(turn * Math.PI / 180) * 1.6;
    for (let row = 0, i = 0; row < rows; row++) {
      const down = row / rows * 2 - 1 - y;
      for (let column = 0; column < columns; column++, i++) {
        const sample = row > 3 && row < rows - 4 ? i + shifts[column] : i;
        if (fixed[i] || liquid[sample]) {
          pixels[i] = fixed[i] || liquid[sample];
          continue;
        }
        const across = column / columns * 2 - 1 - x - swing;
        const sheen = Math.max(0, 1 - Math.abs(across * 0.9 + down * 0.7) * 1.1) * 2.2;
        const dither = BAYER[(row & 3) * 4 + (column & 3)];
        pixels[i] = tones[layer[sample]][Math.min(SHEEN, Math.floor(base[sample] + sheen + dither))];
      }
    }
    // Each flake glints when the light reaches its own angle.
    const facing = (x * 2.3 + y * 1.5 + swing * 3 + 24 + phase * .18) * 0.37;
    for (const [i, angle, glint] of flakes) {
      if (!liquid[i + shifts[i % columns]] && Math.abs((angle + facing) % 1 - 0.5) < 0.12) pixels[i] = glint;
    }
    context.putImageData(image, 0, 0);
  };
}
