import { noise, shade, SIZE } from "./pixels.js";

// The things that stand in the scenes. Each is drawn from its middle and its
// base, or from its middle and top where it floats.

// Everything below this row belongs to the strip with the serial number.
export const FLOOR = 103;

export function drawSun(picture, { sky, bright, tone }, cx, cy = 72, radius = 13) {
  const ramp = tone(3, null) ? [sky[2], sky[3], sky[3]] : bright.slice(1);
  picture.disc(cx, cy, radius, (x, y) => {
    const down = (y - cy + radius) / (2 * radius);
    if (down > 0.55 && (y - cy) % 4 === 0) return null;
    return shade(x, y, 1 - down * 0.7, ramp, 1.9);
  });
}

export function drawMoon(picture, { sky, tone }, cx) {
  const [cy, radius] = [68, 11];
  const dim = tone(2, sky[3]);
  picture.disc(cx, cy, radius, (x, y) => (Math.hypot(x - cx + 3, y - cy + 3) > radius ? dim : tone(3, "#fff4cf")));
  for (const [x, y, size] of [[-4, -3, 2.4], [4, 2, 2], [-1, 5, 1.5]]) picture.disc(cx + x, cy + y, size, dim);
}

export function drawCloud(picture, { sky, white }, left, top, width) {
  picture.rect(left, top, width, 3, white);
  picture.rect(left + 3, top - 2, width * 0.55, 2, white);
  picture.rect(left + 5, top - 4, width * 0.28, 2, white);
  picture.rect(left + 2, top + 3, width - 3, 1, sky[2]);
}

// A lit left face, a shaded right face and, if asked, a ragged snow line.
export function drawPeak(picture, { sky, white, tone }, [cx, top, halfWidth], { colours = sky, snow = false } = {}) {
  for (let y = top; y < FLOOR; y += 1) {
    const down = y - top;
    const ragged = noise(y / 3, cx) * 3 - 1.5;
    const reach = down * halfWidth / (FLOOR - top) + ragged * 0.4;
    const ridge = cx + Math.sin(down / 3 + cx) * 1.5 + down * 0.12;
    for (let x = Math.ceil(cx - reach); x <= cx + reach; x += 1) {
      const snowy = snow && down < 11 + ((x * 7 + top) % 5) - Math.abs(x - cx) * 0.25;
      if (x < ridge) picture.set(x, y, snowy ? white : colours[1]);
      else picture.set(x, y, snowy ? tone(2, sky[3]) : colours[0]);
    }
  }
}

export function drawHills(picture, [middle, height, length, offset], colour, edge) {
  for (let x = 0; x < SIZE; x += 1) {
    const top = Math.round(middle - height * Math.sin((x + offset) / length));
    picture.rect(x, top, 1, FLOOR - top, colour);
    picture.set(x, top, edge);
  }
}

export function drawPine(picture, { land }, x, height, [dark, light] = land) {
  const base = 101;
  for (let row = 0; row < height; row += 1) {
    const reach = Math.round(row * 0.28 + (row % 4) * 0.6);
    for (let i = -reach; i <= reach; i += 1) picture.set(x + i, base - height + row, i < 0 && i > -reach ? light : dark);
  }
  picture.rect(x, base, 1, 2, dark);
}

export function drawRocket(picture, { ink, white, bright, tone }, x, top) {
  picture.sprite([
    "......KK......", ".....KrrK.....", "....KrrrrK....", "....KWWggK....", "...KWWWgggK...", "...KWWWgggK...", "...KWKKKggK...",
    "...KWKbKggK...", "...KWKKKggK...", "...KWWWgggK...", "..KKWWWgggKK..", ".KrKWWWgggKrK.", "KrrKWWWgggKrrK", "KrrKWWWgggKrrK",
    "KrKKKKKKKKKKrK", "KK...KyyK...KK", ".....oyyo.....", ".....oyyo.....", "......oo......", "......oo......", ".......o......",
  ], x - 7, top, {
    K: ink, W: white, g: tone(2, "#b9c0d4"), r: tone(1, bright[1]), o: bright[2], y: bright[3], b: tone(1, "#42dfd4"),
  });
}

export function drawCar(picture, { ink, white, bright, tone }, x, top) {
  picture.doubleSprite([
    "......KKKKKKKKKK......", ".....KggggggggggK.....", "....KgWWgggggggggK....", "...KKKKKKKKKKKKKKKK...", "..KrrrrrrrrrrrrrrrrK..",
    ".KrWWrrrrrrrrrrrrrrrK.", ".KrrrrrrrrrrrrrrrrrrK.", ".KyyyKrrrrrrrrrrKyyyK.", ".KyyyKrrKKKKKKrrKyyyK.", ".KddddddKWWWWKddddddK.",
    ".KKKKKKKKKKKKKKKKKKKK.", ".KKKK............KKKK.", ".KKKK............KKKK.",
  ], x - 22, top, { K: ink, W: white, r: tone(3, bright[1]), d: tone(2, bright[0]), g: tone(1, "#42dfd4"), y: tone(1, bright[3]) });
}

export function drawBats(picture, { ink }, places) {
  for (const [x, y] of places) picture.sprite(["K...K...K", "KK.KKK.KK", ".KKKKKKK.", "...K.K..."], x - 4, y, { K: ink });
}

export function drawGravestone(picture, { ink, sky }, x) {
  picture.rect(x - 3, 94, 7, 8, sky[1]);
  picture.rect(x - 2, 93, 5, 1, sky[1]);
  picture.rect(x, 96, 1, 4, ink);
  picture.rect(x - 1, 97, 3, 1, ink);
}

export function drawHauntedHouse(picture, { ink, bright, tone }, x, base, flipped) {
  const light = tone(3, bright[2]);
  const box = (left, up, width, height, colour = ink) => {
    picture.rect(x + (flipped ? 1 - left - width : left), base - up, width, height, colour);
  };
  const roof = (points) => picture.polygon(points.map(([across, up]) => [flipped ? x - across : x + across, base - up]), ink);
  const window = (left, up) => {
    box(left, up, 5, 6, light);
    box(left + 2, up, 1, 6);
    box(left, up - 3, 5, 1);
  };
  box(-15, 24, 30, 26);
  roof([[-19, 23], [-9, 34], [9, 34], [19, 23]]);
  box(4, 38, 11, 20);
  roof([[1, 37], [9.5, 46], [18, 37]]);
  box(-11, 37, 4, 6);
  window(7, 33);
  window(-10, 18);
  window(6, 18);
  box(-2, 9, 5, 10, light);
}

export function drawShip(picture, { ink, white, bright, tone }, x, base) {
  const [dark, light] = [tone(1, "#8a4a2c"), tone(2, "#c9803f")];
  for (const [across, height] of [[-14, 28], [0, 38], [14, 28]]) picture.rect(x + across, base - height, 1, height, ink);
  for (const [across, up, half, height] of [[0, 35, 8, 10], [0, 23, 10, 12], [-14, 25, 5, 14], [14, 25, 5, 14]]) {
    for (let row = 0; row < height; row += 1) {
      const left = x + across - half + Math.round(Math.sin(row / height * 3.14) * 1.4);
      picture.rect(left - 1, base - up + row, 2 * half + 3, 1, ink);
      if (row && row < height - 1) picture.rect(left, base - up + row, 2 * half + 1, 1, row === height / 2 ? tone(2, bright[1]) : white);
    }
  }
  for (let row = 0; row < 12; row += 1) {
    const [left, width] = [x - 20 + row * 0.6, 42 - row * 1.5];
    picture.rect(left - 1, base - 8 + row, width + 2, 1, ink);
    if (row && row < 11) picture.rect(left, base - 8 + row, width, 1, row === 4 ? white : row % 3 === 1 ? light : dark);
  }
  picture.rect(x - 20, base - 11, 7, 4, ink);
  picture.rect(x - 19, base - 10, 5, 3, light);
  picture.rect(x + 21, base - 10, 6, 2, ink);
  for (let port = 0; port < 5; port += 1) picture.rect(x - 13 + port * 6, base - 2, 2, 2, ink);
  // The flag at the top of the mast.
  picture.rect(x + 1, base - 41, 8, 5, ink);
  picture.set(x + 3, base - 39, white);
  picture.set(x + 6, base - 39, white);
  // Foam along the waterline.
  for (let i = 0; i < 48; i += 1) if ((i + 5) % 6 < 4) picture.set(x - 23 + i, base + ((i + 5) % 12 < 6 ? 4 : 5), white);
}

export function drawCastle(picture, { ink, bright, tone }, x, base) {
  const [lit, shaded] = [tone(3, "#efe6d6"), tone(2, "#b8a1b6")];
  const [roofLit, roofShaded] = [tone(1, bright[2]), tone(0, bright[1])];
  const tower = (cx, half, height, roof) => {
    const top = base - height;
    picture.rect(cx - half - 1, top - 1, half * 2 + 3, height + 1, ink);
    picture.rect(cx - half, top, half * 2 + 1, height - 1, (column) => (column <= cx ? lit : shaded));
    for (let row = 0; row <= roof; row += 1) {
      const reach = Math.round((half + 2) * row / roof);
      picture.rect(cx - reach - 1, top - 1 - roof + row, reach * 2 + 3, 1, ink);
      if (row && row < roof) picture.rect(cx - reach, top - 1 - roof + row, reach * 2 + 1, 1, (column) => (column < cx ? roofLit : roofShaded));
    }
    picture.rect(cx, top + 4, 1, 4, ink);
  };
  tower(x, 5, 26, 11);
  picture.rect(x + 1, base - 42, 5, 3, roofLit);
  picture.rect(x, base - 42, 1, 5, ink);
  tower(x - 15, 4, 17, 9);
  tower(x + 15, 4, 17, 9);
  picture.rect(x - 11, base - 13, 23, 13, ink);
  picture.rect(x - 10, base - 12, 21, 11, (column) => (column <= x ? lit : shaded));
  for (let tooth = -10; tooth <= 6; tooth += 4) picture.rect(x + tooth, base - 15, 3, 3, lit);
  picture.rect(x - 4, base - 9, 9, 8, ink);
  picture.rect(x - 3, base - 10, 7, 1, ink);
  picture.rect(x - 3, base - 8, 7, 7, tone(1, "#6b3b24"));
  picture.rect(x, base - 8, 1, 7, ink);
}

export function drawCactus(picture, { land }, x) {
  const [dark, light] = land;
  const column = (left, top, width, height) => {
    picture.rect(left, top + 1, width, height - 1, dark);
    picture.rect(left + 1, top, width - 2, height, dark);
    picture.rect(left + 1, top + 1, 1, height - 2, light);
  };
  column(x - 2, 76, 5, 24);
  picture.rect(x - 7, 88, 6, 3, dark);
  column(x - 8, 81, 3, 9);
  picture.rect(x + 2, 85, 6, 3, dark);
  column(x + 6, 78, 3, 9);
}

export const BLOCK = 16;
export function drawBlock(picture, { ink }, left, top, [dark, middle, light, shine]) {
  picture.rect(left, top, 16, 16, ink);
  picture.rect(left + 1, top + 1, 14, 14, middle);
  picture.rect(left + 1, top + 1, 14, 2, shine);
  picture.rect(left + 1, top + 1, 2, 14, shine);
  picture.rect(left + 3, top + 13, 12, 2, dark);
  picture.rect(left + 13, top + 3, 2, 12, dark);
  picture.rect(left + 6, top + 6, 5, 5, light);
}
