import { hash, noise } from "./labels/pixels";

// The GAMEBOY LAB edition's paint. The case is a beaker: layers of liquid settle
// in it, bubbles climb through them, and a scale is printed up the side. It is
// drawn in chunky dithered pixels. Its glitter twinkles all the time, and its sheen
// moves whenever the light does. shellPaint.js keeps it running.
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
const CREAM = rgb("#f6f0dd");
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((value) => (value + 0.5) / 16);

// Where each liquid's surface lies, as a share of the case's height. `upright` is a
// whole console, whose levels keep clear of its lettering. Each of its streams has a
// middle, the height its bubbles start at and how many there are. `wide` also covers a
// phone's touch plates.
const BEAKERS = {
  settled: {
    plastic: "indigo",
    liquids: ["teal", "blue", "violet", "plum"],
    wide: [0.5, 0.61, 0.75, 0.835],
    upright: [0.565, 0.7, 0.797, 0.887],
    streams: [[199, 506, 8], [60, 578, 3]],
  },
  poured: {
    plastic: "violet",
    liquids: ["plum", "indigo", "blue", "teal"],
    wide: [0.56, 0.67, 0.76, 0.87],
    upright: [0.6, 0.7, 0.785, 0.91],
    streams: [[178, 484, 6], [325, 480, 3], [44, 590, 3]],
  },
};
// The pixel lettering of the header and of the badge on the case. The badge is a print
// on the front, as this paint runs on round the sides and back, where it would be reversed.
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
  const surface = new Int32Array(columns);
  for (let column = 0; column < columns; column++) {
    const x = column * CELL;
    levels.forEach((level, index) => {
      const wave = (Math.sin(x / 47 + index * 2.1) * 6 + Math.sin(x / 21 + index * 4.3) * 2) * swell;
      // The top liquid clings to the walls, as it does in glass.
      const cling = index ? 0 : 9 * (Math.exp(-x / 9) + Math.exp(-(width - x) / 9));
      const top = level * height + wave - cling;
      if (!index) surface[column] = Math.ceil(top / CELL);
      for (let row = Math.ceil(top / CELL); row < rows; row++) {
        layer[row * columns + column] = index + 1;
        depth[row * columns + column] = row * CELL - top;
      }
    });
  }
  return { layer, depth, surface };
}

// The bubbles of one stream at a moment, in cells. Each climbs at its own pace,
// bursts at the surface, and comes back as a different one.
function* bubblesIn([middle, start, count], id, surface, time) {
  for (let i = 0; i < count; i++) {
    const seed = id * 100 + i;
    const rise = start / CELL - surface[Math.round(middle / CELL)];
    const trips = time * (0.8 + hash(seed, 1) * 0.5) * 8 / rise + i / count;
    const trip = Math.floor(trips);
    const way = trips - trip;
    const size = hash(seed, trip + 9);
    const full = 1 + Math.floor(size * size * 5);
    const x = middle / CELL + (hash(seed, trip + 40) - 0.5) * 14 + Math.sin(way * 9 + seed) * 1.6;
    const column = Math.round(x);
    const y = start / CELL - way * (start / CELL - surface[column]);
    yield { column, row: Math.round(y), radius: Math.max(1, Math.round(full * Math.min(1, 0.3 + way * 3))), burst: way > 0.985 };
  }
}

const isUpright = (width, height) => height > width * 1.4 && width > 300;
const levelsOf = (design, width, height) => BEAKERS[design][isUpright(width, height) ? "upright" : "wide"];

// The scale runs down the left of the front, from the top surface to the base: where each
// mark starts and how long it is, in cells.
function scaleOf(design, width, height) {
  const marks = [];
  for (let y = levelsOf(design, width, height)[0] * height + 14; y < height - 24; y += 10) marks.push([5, Math.round(y / CELL), marks.length % 5 ? 3 : 7]);
  return marks;
}
// The same marks as a path in the case's own units.
export const scalePath = (...how) => scaleOf(...how).map(([x, y, long]) => `M${x * CELL} ${y * CELL}h${long * CELL}v${CELL}h${-long * CELL}z`).join("");

// Returns a function that lights the paint. The light sits at (x, y), where the
// case spans -1 to 1, `turn` is how far the case is turned, in degrees, and `time` is
// in seconds. A solid console has the scale printed on its front instead, as this paint
// runs on round its sides.
export function mixPaint(canvas, design, width, height, withScale) {
  const columns = Math.ceil(width / CELL);
  const rows = Math.ceil(height / CELL);
  canvas.width = columns;
  canvas.height = rows;
  const context = canvas.getContext("2d");
  const image = context.createImageData(columns, rows);
  const pixels = new Int32Array(image.data.buffer);
  const beaker = BEAKERS[design], upright = isUpright(width, height), levels = levelsOf(design, width, height);
  const { layer, depth, surface } = settle(columns, rows, levels, upright ? 1 : 0.5);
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
  if (withScale) for (const [x, y, long] of scaleOf(design, width, height)) fixed.fill(CREAM, y * columns + x, y * columns + x + long);
  const flakes = [];
  for (let i = 0; i < fixed.length; i++) {
    if (!fixed[i] && !liquid[i] && hash(i, 77) < 0.02) flakes.push([i, hash(i, 5), 0.03 + hash(i, 6) * 0.09]);
  }

  const shifts = new Int32Array(columns);
  function drawBubble({ column, row, radius, burst }) {
    for (let down = -radius; down <= radius; down++) {
      for (let across = -radius; across <= radius; across++) {
        const i = (row + down) * columns + column + across;
        if (fixed[i] || !layer[i]) continue;
        const out = Math.round(Math.hypot(across, down));
        const tone = tones[layer[i]];
        const lit = across + down < 0;
        // Only flecks of the rim are left as it bursts.
        if (out === radius) {
          if (!burst || (across + down) & 1) pixels[i] = tone[lit ? CREST : RIM];
        } else if (burst) continue;
        // A glint sits inside the lit side of the larger ones.
        else if (radius > 2 && out === radius - 2 && across < 0 && down < 0) pixels[i] = tone[CREST];
        else if (out < radius) pixels[i] = tone[SHEEN];
      }
    }
  }

  return (x, y, turn = 0, time = 0) => {
    for (let col = 0; col < columns; col++) {
      shifts[col] = columns * Math.round(1.45 * Math.sin(col * .062 + time * 1.4)
        + .85 * Math.sin(col * .027 - time * 1.8));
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
    // Each flake glints as it turns to the light, at its own pace, and is brightest
    // when it faces the light squarely.
    const facing = (x * 2.3 + y * 1.5 + swing * 3 + 24) * 0.37;
    for (const [i, angle, pace] of flakes) {
      const away = Math.abs((angle + facing + time * pace) % 1 - 0.5);
      if (away < 0.12 && !liquid[i + shifts[i % columns]]) pixels[i] = tones[layer[i]][away < 0.03 ? CREST : RIM];
    }
    if (upright) {
      beaker.streams.forEach((stream, id) => {
        for (const bubble of bubblesIn(stream, id, surface, time)) drawBubble(bubble);
      });
    }
    context.putImageData(image, 0, 0);
  };
}
