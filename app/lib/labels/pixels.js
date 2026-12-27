import { smooth } from "../numbers.js";

// A small square of dots to draw labels on, and the shading and SVG that go with
// it. 112 dots is 14 Game Boy tiles, which is also the grid that the cartridge
// painting ends on.
export const SIZE = 112;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((value) => (value + 0.5) / 16);

export function hash(x, y = 0) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function noise(x, y) {
  const [left, top] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [smooth(x - left), smooth(y - top)];
  const row = (at) => hash(left, at) * (1 - u) + hash(left + 1, at) * u;
  return row(top) * (1 - v) + row(top + 1) * v;
}

// The same seed always gives the same run of numbers from 0 to 1.
export function randomFrom(seed) {
  let state = seed || 1;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Picks from a ramp of colours, dark to light, dithering between neighbours.
// More `contrast` leaves wider flat bands with a narrower dither between them.
export function shade(x, y, light, ramp, contrast = 1) {
  const level = Math.max(0, Math.min(0.999, light)) * (ramp.length - 1);
  const step = Math.floor(level);
  const between = (level - step - 0.5) * contrast + 0.5;
  return ramp[step + (between > BAYER[(y & 3) * 4 + (x & 3)] ? 1 : 0)];
}

// How much light a point on a ball catches, with the light at the upper left.
export const ballLight = (dx, dy, radius) => (1 - (dx * 0.6 + dy * 0.8) / radius) / 2;

// Colours can be given as a function of the dot being painted. A function that
// returns null leaves that dot alone.
export class Picture {
  dots = new Array(SIZE * SIZE).fill("#000");

  set(x, y, colour) {
    const [column, row] = [Math.round(x), Math.round(y)];
    if (colour && column >= 0 && row >= 0 && column < SIZE && row < SIZE) {
      this.dots[row * SIZE + column] = colour;
    }
  }

  paint(x, y, colour) {
    this.set(x, y, typeof colour === "function" ? colour(x, y) : colour);
  }

  rect(left, top, width, height, colour) {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) this.paint(left + x, top + y, colour);
    }
  }

  disc(cx, cy, radius, colour) {
    for (let y = Math.floor(cy - radius); y <= cy + radius; y += 1) {
      for (let x = Math.floor(cx - radius); x <= cx + radius; x += 1) {
        if (Math.hypot(x - cx, y - cy) < radius) this.paint(x, y, colour);
      }
    }
  }

  polygon(points, colour) {
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y += 1) {
      const line = y + 0.01;
      for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x += 1) {
        const inside = points.reduce((within, [ax, ay], index) => {
          const [bx, by] = points.at(index - 1);
          const crosses = (ay > line) !== (by > line) && x < (bx - ax) * (line - ay) / (by - ay) + ax;
          return crosses ? !within : within;
        }, false);
        if (inside) this.paint(x, y, colour);
      }
    }
  }

  // Each letter in `rows` names a colour in `colours`. Other letters are clear.
  sprite(rows, left, top, colours) {
    rows.forEach((row, y) => Array.from(row).forEach((key, x) => this.set(left + x, top + y, colours[key])));
  }

  // The same at twice the size, with the steps in the outline rounded off.
  doubleSprite(rows, left, top, colours) {
    const at = (x, y) => rows[y]?.[x] ?? ".";
    rows.forEach((row, y) => Array.from(row).forEach((key, x) => {
      const [up, right, lower, before] = [at(x, y - 1), at(x + 1, y), at(x, y + 1), at(x - 1, y)];
      const quarters = [
        before === up && before !== lower && up !== right ? up : key,
        up === right && up !== before && right !== lower ? right : key,
        lower === before && lower !== right && before !== up ? before : key,
        right === lower && right !== up && lower !== before ? lower : key,
      ];
      quarters.forEach((quarter, index) => {
        this.set(left + x * 2 + (index & 1), top + y * 2 + (index >> 1), colours[quarter]);
      });
    }));
  }
}

// Turns the dots into rectangles. Every colour also runs on underneath the
// colours after it, so no hairline shows between them at any size.
export function pictureToSvg(picture, { attributes = "", overlay = "" } = {}) {
  const counts = new Map();
  for (const colour of picture.dots) counts.set(colour, (counts.get(colour) ?? 0) + 1);
  const colours = [...counts].sort((left, right) => right[1] - left[1]).map(([colour]) => colour);
  const layerOf = new Map(colours.map((colour, layer) => [colour, layer]));
  const layers = picture.dots.map((colour) => layerOf.get(colour));

  const paths = colours.map((colour, layer) => {
    if (layer === 0) return `<path fill="${colour}" d="M0 0h${SIZE}v${SIZE}H0z"/>`;
    const used = new Uint8Array(SIZE * SIZE);
    const free = (x, y) => layers[y * SIZE + x] >= layer && !used[y * SIZE + x];
    let path = "";
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        if (!free(x, y)) continue;
        let width = 1;
        while (x + width < SIZE && free(x + width, y)) width += 1;
        const rowIsFree = (row) => {
          for (let i = 0; i < width; i += 1) if (!free(x + i, row)) return false;
          return true;
        };
        let height = 1;
        while (y + height < SIZE && rowIsFree(y + height)) height += 1;
        let seen = false;
        for (let row = y; row < y + height; row += 1) {
          for (let column = x; column < x + width; column += 1) {
            used[row * SIZE + column] = 1;
            if (layers[row * SIZE + column] === layer) seen = true;
          }
        }
        if (seen) path += `M${x} ${y}h${width}v${height}h-${width}z`;
      }
    }
    return `<path fill="${colour}" d="${path}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}"${attributes}>${paths.join("")}${overlay}</svg>`;
}
