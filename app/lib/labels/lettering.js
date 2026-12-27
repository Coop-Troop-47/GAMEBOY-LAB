import { SIZE } from "./pixels.js";

// The title has the top of the label to itself, with the same margin on both
// sides however long it is.
const TITLE_TOP = 7;
const TITLE_HEIGHT = 41;
const TITLE_WIDTH = 98;
const LINE_GAP = 4;
const SMALL_HEIGHT = 7;
const SMALL_LENGTH = 17;
const LONGEST_WORD = 12;
const LITTLE_WORDS = new Set(["OF", "THE", "AND", "TO", "IN", "A", "AN", "&", "FOR", "VS", "VS.", "FROM", "AT", "ON"]);

// NFKD and capitals turn the micro sign into this Greek letter.
const MU = "\u039c";

// Big letters are drawn with a square pen, so they can be any size. Each has its
// strokes in a box from 0 to 1, then the corners of the box that stay square.
const ALL = "tl tr bl br";
const STROKES = {
  A: ["0,1 0,0 1,0 1,1|0,.58 1,.58", "bl br"],
  B: ["0,0 1,0 1,1 0,1 0,0|0,.5 1,.5", "tl bl"],
  C: ["1,0 0,0 0,1 1,1", ""],
  D: ["0,0 1,0 1,1 0,1 0,0", "tl bl"],
  E: ["1,0 0,0 0,1 1,1|0,.5 .75,.5", ALL],
  F: ["1,0 0,0 0,1|0,.5 .75,.5", "tl tr bl"],
  G: ["1,0 0,0 0,1 1,1 1,.55 .6,.55", ""],
  H: ["0,0 0,1|1,0 1,1|0,.5 1,.5", ALL],
  I: ["0,0 0,1", ALL],
  J: ["1,0 1,1 0,1 0,.68", "tr"],
  K: ["0,0 0,1|1,0 .15,.5 1,1", ALL],
  L: ["0,0 0,1 1,1", "tl bl br"],
  M: ["0,1 0,0 .5,.5 1,0 1,1", ALL],
  N: ["0,1 0,0 1,1 1,0", ALL],
  O: ["0,0 1,0 1,1 0,1 0,0", ""],
  P: ["0,1 0,0 1,0 1,.58 0,.58", "tl bl"],
  Q: ["0,0 1,0 1,1 0,1 0,0|.55,.6 1,1", "br"],
  R: ["0,1 0,0 1,0 1,.52 0,.52|.4,.52 1,1", "tl bl br"],
  S: ["1,0 0,0 0,.5 1,.5 1,1 0,1", ""],
  T: ["0,0 1,0|.5,0 .5,1", ALL],
  U: ["0,0 0,1 1,1 1,0", "tl tr"],
  V: ["0,0 0,.5 .5,1 1,.5 1,0", "tl tr"],
  W: ["0,0 0,1 .5,.5 1,1 1,0", ALL],
  X: ["0,0 1,1|1,0 0,1", ALL],
  Y: ["0,0 0,.45 1,.45 1,0|.5,.45 .5,1", ALL],
  Z: ["0,0 1,0 0,1 1,1", ALL],
  0: ["0,0 1,0 1,1 0,1 0,0", ""],
  1: ["0,.12 .5,0 .5,1|0,1 1,1", "bl br"],
  2: ["0,0 1,0 1,.5 0,.5 0,1 1,1", "bl br"],
  3: ["0,0 1,0 1,1 0,1|.3,.5 1,.5", "tl bl"],
  4: ["0,0 0,.6 1,.6|1,0 1,1", ALL],
  5: ["1,0 0,0 0,.45 1,.45 1,1 0,1", "tl tr"],
  6: ["1,0 0,0 0,1 1,1 1,.5 0,.5", ""],
  7: ["0,0 1,0 1,.3 .4,1", ALL],
  8: ["0,0 1,0 1,1 0,1 0,0|0,.5 1,.5", ""],
  9: ["0,1 1,1 1,0 0,0 0,.5 1,.5", ""],
  [MU]: ["0,.3 0,1.2|0,1 1,1 1,.3", ALL],
  "'": ["0,0 0,.22", ALL],
  "!": ["0,0 0,.62|0,1 0,1", ALL],
  ".": ["0,1 0,1", ALL],
  ",": ["0,1 0,1.12", ALL],
  ":": ["0,.25 0,.25|0,.85 0,.85", ALL],
  "-": ["0,.5 1,.5", ALL],
  "+": ["0,.5 1,.5|.5,.25 .5,.75", ALL],
  "/": ["1,0 0,1", ALL],
  "&": ["1,1 .1,.25 .1,0 .7,0 .7,.25 0,.65 0,1 .5,1 1,.6", ALL],
  "?": ["0,.2 0,0 1,0 1,.5 .5,.5 .5,.66|.5,1 .5,1", ""],
};
// A notch at the waist keeps these apart from D, O and 0.
const NOTCHES = { B: ["right"], 3: ["right"], 8: ["left", "right"] };
const HANGS_LOW = new Set([MU, ","]);
const CENTRED = new Set(["T", "Y", "M", "W", "1"]);

// Small letters are always 5 by 7 dots.
const SMALL = {
  " ": "0/0/0/0/0/0/0", "!": "00100/00100/00100/00100/00100/00000/00100", "?": "01110/10001/00010/00100/00100/00000/00100",
  ".": "0/0/0/0/0/00110/00110", ",": "0/0/0/0/00110/00110/01100", "'": "00110/00110/01100/0/0/0/0", "-": "0/0/0/11111/0/0/0",
  "/": "00001/00010/00010/00100/01000/01000/10000", ":": "0/00110/00110/0/00110/00110/0", "&": "01100/10010/10100/01000/10101/10010/01101",
  "+": "0/00100/00100/11111/00100/00100/0", "#": "01010/01010/11111/01010/11111/01010/01010", "(": "00010/00100/01000/01000/01000/00100/00010",
  ")": "01000/00100/00010/00010/00010/00100/01000", "…": "0/0/0/0/0/0/10101", $: "00100/01111/10100/01110/00101/11110/00100",
  "%": "11001/11010/00010/00100/01000/01011/10011", "*": "0/10101/01110/11111/01110/10101/0", "=": "0/0/11111/0/11111/0/0",
  [MU]: "0/10001/10001/10011/11101/10000/10000",
  0: "01110/10001/10011/10101/11001/10001/01110", 1: "00100/01100/00100/00100/00100/00100/01110", 2: "01110/10001/00001/00110/01000/10000/11111",
  3: "11110/00001/00001/01110/00001/00001/11110", 4: "00010/00110/01010/10010/11111/00010/00010", 5: "11111/10000/11110/00001/00001/10001/01110",
  6: "01110/10000/10000/11110/10001/10001/01110", 7: "11111/00001/00010/00100/01000/01000/01000", 8: "01110/10001/10001/01110/10001/10001/01110",
  9: "01110/10001/10001/01111/00001/00001/01110",
  A: "01110/10001/10001/11111/10001/10001/10001", B: "11110/10001/10001/11110/10001/10001/11110", C: "01110/10001/10000/10000/10000/10001/01110",
  D: "11110/10001/10001/10001/10001/10001/11110", E: "11111/10000/10000/11110/10000/10000/11111", F: "11111/10000/10000/11110/10000/10000/10000",
  G: "01110/10001/10000/10111/10001/10001/01110", H: "10001/10001/10001/11111/10001/10001/10001", I: "01110/00100/00100/00100/00100/00100/01110",
  J: "00111/00010/00010/00010/00010/10010/01100", K: "10001/10010/10100/11000/10100/10010/10001", L: "10000/10000/10000/10000/10000/10000/11111",
  M: "10001/11011/10101/10101/10001/10001/10001", N: "10001/11001/10101/10011/10001/10001/10001", O: "01110/10001/10001/10001/10001/10001/01110",
  P: "11110/10001/10001/11110/10000/10000/10000", Q: "01110/10001/10001/10001/10101/10010/01101", R: "11110/10001/10001/11110/10100/10010/10001",
  S: "01111/10000/10000/01110/00001/00001/11110", T: "11111/00100/00100/00100/00100/00100/00100", U: "10001/10001/10001/10001/10001/10001/01110",
  V: "10001/10001/10001/10001/10001/01010/00100", W: "10001/10001/10001/10101/10101/11011/10001", X: "10001/10001/01010/00100/01010/10001/10001",
  Y: "10001/10001/01010/00100/00100/00100/00100", Z: "11111/00001/00010/00100/01000/10000/11111",
};

// The strip along the bottom uses letters of 3 by 5 dots, one digit per row.
const TINY = {
  0: "75557", 1: "26227", 2: "71747", 3: "71717", 4: "55711", 5: "74717", 6: "74757", 7: "71122", 8: "75757", 9: "75717",
  A: "25755", B: "65656", C: "34443", D: "65556", E: "74647", F: "74644", G: "34553", L: "44447", M: "57755", O: "75557", Y: "55222", "-": "00700",
};

export const plainTitle = (title) => String(title)
  .normalize("NFKD")
  .replace(/\p{Diacritic}/gu, "")
  .replace(/\p{C}/gu, "")
  .replace(/[_–—]+/g, " ")
  .replace(/[’‘]/g, "'")
  .replace(/\s+/g, " ")
  .trim()
  .toUpperCase() || "UNTITLED";

function letterWidth(letter, width, pen) {
  if (letter === " ") return Math.max(2, Math.round(width * 0.4));
  if ("I'!.,:".includes(letter)) return pen;
  const share = "MW".includes(letter) ? 1.25 : "1-".includes(letter) ? 0.7 : 1;
  const wanted = Math.round(width * share);
  // A stem can only sit in the middle if the space either side of it is even.
  return Math.max(pen + 2, wanted) + (CENTRED.has(letter) && (wanted - pen) % 2 ? 1 : 0);
}

function sizeOf(text, width, height) {
  const pen = Math.max(2, Math.min(6, Math.floor((height - 4) / 3), Math.round(Math.min(width * 0.32, height * 0.25))));
  const gap = pen > 3 ? 3 : 2;
  const total = Array.from(text).reduce((sum, letter) => sum + letterWidth(letter, width, pen) + gap, -gap);
  return { width, height, pen, gap, total };
}

// The largest size that fits the line without squashing or stretching it.
function fitLine(text, tallest) {
  if (!Array.from(text).every((letter) => letter === " " || STROKES[letter])) return null;
  let best = null;
  let bestValue = 0;
  for (let height = tallest; height >= 9; height -= 1) {
    for (let width = Math.min(Math.round(height * 0.92), 24); width >= Math.max(5, height * 0.5); width -= 1) {
      const size = sizeOf(text, width, height);
      if (size.total > TITLE_WIDTH) continue;
      const value = Math.sqrt(width * height) * (1 - Math.abs(width / height - 0.82) * 0.25);
      if (value > bestValue) [best, bestValue] = [size, value];
    }
  }
  return best;
}

// Splits long words, and notes where a dash or colon has to start a new line.
function splitWords(title) {
  const words = [];
  const breaks = new Set();
  for (const word of plainTitle(title).split(" ")) {
    if (word === "-") {
      breaks.add(words.length);
      continue;
    }
    const letters = Array.from(word.length > 1 ? word.replace(/:$/, "") : word);
    const length = Math.ceil(letters.length / Math.ceil(letters.length / LONGEST_WORD));
    for (let at = 0; at < letters.length; at += length) words.push(letters.slice(at, at + length).join(""));
    if (word.endsWith(":")) breaks.add(words.length);
  }
  return { words: words.length ? words : ["UNTITLED"], breaks };
}

function everySplit({ words, breaks }) {
  const splits = [];
  const extend = (from, lines) => {
    if (from >= words.length) {
      splits.push(lines);
      return;
    }
    if (lines.length === 4) return;
    for (let to = from + 1; to <= words.length; to += 1) {
      if (to > from + 1 && breaks.has(to - 1)) break;
      const line = words.slice(from, to);
      if (line.join(" ").length > SMALL_LENGTH) break;
      extend(to, [...lines, line]);
    }
  };
  extend(0, []);
  return splits;
}

// Every mix of big and small lines for one way of splitting the title.
function everySizing(split) {
  return split.reduce((sizings, words) => {
    const text = words.join(" ");
    const choices = [];
    if (split.length > 1 || text.length > 11) choices.push({ text, words, small: true, height: SMALL_HEIGHT });
    if (split.length === 1 || !words.every((word) => LITTLE_WORDS.has(word))) {
      const size = fitLine(text, split.length > 1 ? 22 : text.length < 4 ? 34 : 26);
      if (size) choices.push({ text, words, ...size });
    }
    return sizings.flatMap((lines) => choices.map((choice) => [...lines, choice]));
  }, [[]]);
}

const gapFor = (lines) => (lines.length > 3 ? LINE_GAP - 1 : LINE_GAP);
const heightOf = (lines) => lines.reduce((sum, line) => sum + line.height, gapFor(lines) * (lines.length - 1));

// Takes a dot at a time off the tallest line until the title fits its space.
function shrinkToFit(lines) {
  const fitted = [...lines];
  while (heightOf(fitted) > TITLE_HEIGHT) {
    const tallest = fitted.reduce((best, line, index) => (
      !line.small && (best < 0 || line.height > fitted[best].height) ? index : best
    ), -1);
    if (tallest < 0 || fitted[tallest].height <= 10) return null;
    const size = fitLine(fitted[tallest].text, fitted[tallest].height - 1);
    if (!size) return null;
    fitted[tallest] = { ...fitted[tallest], ...size };
  }
  return fitted;
}

// Large words score well, unless they are only an "of" or a "the".
function score(lines) {
  const big = lines.filter((line) => !line.small);
  if (!big.length) return -Infinity;
  return lines.reduce((total, line) => {
    const size = line.small ? 0 : Math.sqrt(line.width * line.height) * Math.min(1, line.width / 7);
    const words = line.words.reduce((sum, word) => {
      const little = LITTLE_WORDS.has(word);
      return sum + word.length * (line.small ? (little ? 6 : 1.5) : little ? 2 : size);
    }, 0);
    return total + words - 7 - (!line.small && line.total < TITLE_WIDTH / 2 ? 10 : 0);
  }, big.length > 2 ? -14 : 0);
}

// Titles too long for any big line are set small, and cut after four lines.
function setSmall(words) {
  const lines = [""];
  for (const word of words) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (longer.length > SMALL_LENGTH - 1) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  if (lines.length > 4) {
    if (lines[3].length === SMALL_LENGTH - 1) lines[3] = lines[3].slice(0, Math.max(1, lines[3].lastIndexOf(" ")));
    lines[3] += "…";
  }
  return lines.slice(0, 4).map((text) => ({ text, small: true, height: SMALL_HEIGHT }));
}

export function layOutTitle(title) {
  const split = splitWords(title);
  let best = null;
  let bestScore = -Infinity;
  for (const lines of everySplit(split).flatMap(everySizing)) {
    const fitted = shrinkToFit(lines);
    const value = fitted ? score(fitted) : -Infinity;
    if (value > bestScore) [best, bestScore] = [fitted, value];
  }
  return best ?? setSmall(split.words);
}

function drawLetter(letter, width, height, pen) {
  const [strokes, square] = STROKES[letter];
  const rows = height + (HANGS_LOW.has(letter) ? Math.ceil(height * 0.2) : 0);
  const dots = Array.from({ length: rows }, () => new Array(width).fill(false));
  const press = (x, y) => {
    for (let row = y; row < Math.min(rows, y + pen); row += 1) {
      for (let column = x; column < Math.min(width, x + pen); column += 1) dots[row][column] = true;
    }
  };
  for (const stroke of strokes.split("|")) {
    const points = stroke.split(" ").map((point) => {
      const [x, y] = point.split(",").map(Number);
      return [x * (width - pen), y * (height - pen)];
    });
    points.slice(1).forEach(([toX, toY], index) => {
      const [x, y] = points[index];
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(toX - x), Math.abs(toY - y)) * 2));
      for (let i = 0; i <= steps; i += 1) press(Math.round(x + (toX - x) * i / steps), Math.round(y + (toY - y) * i / steps));
    });
  }
  // Round the corners, by three dots for a thick pen and by one for a thin pen.
  const corners = { tl: [0, 0, 1, 1], tr: [width - 1, 0, -1, 1], bl: [0, height - 1, 1, -1], br: [width - 1, height - 1, -1, -1] };
  for (const [corner, [x, y, across, down]] of Object.entries(corners)) {
    if (square.includes(corner)) continue;
    dots[y][x] = false;
    if (pen >= 4) {
      dots[y][x + across] = false;
      dots[y + down][x] = false;
    }
  }
  const waist = Math.round((height - pen) / 2) + (pen >> 1);
  for (const side of NOTCHES[letter] ?? []) {
    const column = side === "left" ? 0 : width - 1;
    dots[waist][column] = false;
    if (pen % 2 === 0) dots[waist - 1][column] = false;
  }
  return dots;
}

const BIG_DOT = 1;
const SMALL_DOT = 2;

// Marks the dots the title covers, or returns null when the title needs letters
// this file does not have, such as Japanese.
export function traceTitle(title) {
  if (Array.from(plainTitle(title)).some((letter) => !SMALL[letter])) return null;
  const lines = layOutTitle(title);
  const dots = new Uint8Array(SIZE * SIZE);
  const depth = new Float32Array(SIZE * SIZE); // how far down its letter a dot is
  const rules = []; // lines either side of a short word such as "AND THE"
  let top = TITLE_TOP + Math.floor((TITLE_HEIGHT - heightOf(lines)) / 2);
  for (const line of lines) {
    const letters = Array.from(line.text);
    const total = line.small ? letters.length * 6 - 1 : line.total;
    let left = Math.round((SIZE - total) / 2);
    if (line.small && total < 62 && lines.length > 1) {
      rules.push([TITLE_TOP, left - 6, top + 3], [left + total + 5, SIZE - TITLE_TOP - 1, top + 3]);
    }
    for (const letter of letters) {
      const width = line.small ? 5 : letterWidth(letter, line.width, line.pen);
      const shape = line.small
        ? SMALL[letter].split("/").map((row) => Array.from(row, (dot) => dot === "1"))
        : letter === " " ? [] : drawLetter(letter, width, line.height, line.pen);
      shape.forEach((row, y) => row.forEach((on, x) => {
        if (!on) return;
        const at = (top + y) * SIZE + left + x;
        dots[at] = line.small ? SMALL_DOT : BIG_DOT;
        depth[at] = Math.min(1, y / (line.height - 1));
      }));
      left += width + (line.small ? 1 : line.gap);
    }
    top += line.height + gapFor(lines);
  }
  return { dots, depth, rules };
}

export function drawTitle(picture, { dots, depth, rules }, { ink, side, rule, face, small }) {
  for (const [from, to, y] of rules) if (to - from > 5) picture.rect(from, y, to - from + 1, 1, rule);
  const each = (draw) => dots.forEach((kind, at) => { if (kind) draw(at % SIZE, Math.floor(at / SIZE), kind, depth[at]); });
  // An outline, then the side of the letters, then their faces.
  each((x, y, kind) => picture.rect(x - 1, y - 1, 3, kind === SMALL_DOT ? 3 : 5, ink));
  each((x, y, kind) => { if (kind === BIG_DOT) picture.rect(x, y + 1, 1, 2, side); });
  each((x, y, kind, down) => picture.set(x, y, kind === SMALL_DOT ? small : face(x, y, down)));
}

// Other alphabets are left to the fonts on the device, laid over the picture.
export function titleOverlay(title, { fill, ink }) {
  const letters = Array.from(String(title).replace(/\p{C}/gu, "").trim());
  const middleOf = letters.length / 2;
  // Two lines for a long title, split at the space nearest its middle.
  const space = letters.reduce((best, letter, at) => (
    letter === " " && Math.abs(at - middleOf) < Math.abs(best - middleOf) ? at : best
  ), -1);
  const split = letters.length <= 7 ? letters.length : space > 0 ? space : Math.ceil(middleOf);
  const lines = [letters.slice(0, split), letters.slice(split)].map((line) => line.join("").trim()).filter(Boolean);
  const size = Math.min(lines.length > 1 ? 19 : 24, 96 / Math.max(...lines.map((line) => Array.from(line).length)));
  const middle = TITLE_TOP + TITLE_HEIGHT / 2;
  return lines.map((line, index) => {
    const y = middle + size * 0.36 + (index - (lines.length - 1) / 2) * size * 1.12;
    const text = line.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    return `<text x="${SIZE / 2}" y="${y.toFixed(2)}" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="${size.toFixed(2)}" fill="${fill}" stroke="${ink}" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${text}</text>`;
  }).join("");
}

export function drawTiny(picture, text, left, top, colour) {
  Array.from(text).forEach((letter, index) => Array.from(TINY[letter]).forEach((row, y) => {
    for (let x = 0; x < 3; x += 1) if (Number(row) & (4 >> x)) picture.set(left + index * 4 + x, top + y, colour);
  }));
}
export const tinyWidth = (text) => text.length * 4 - 1;
