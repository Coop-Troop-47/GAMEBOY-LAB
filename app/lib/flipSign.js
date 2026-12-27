import { playAlong } from "./deskSounds";
import { clamp } from "./numbers";
import { PIXEL_FONT } from "./screenScenes";

// A flip-dot sign, like the ones on old buses. Every dot is a small plate that turns
// over to its bright side. New words sweep across it, and a result flashes the board.
const SIGN = { columns: 89, rows: 13 };
const FLIP = 110;
const SWEEP = 200;
const FLASH = 105;
const FLASHES = 2;
const COUNT = SIGN.columns * SIGN.rows;
// Pixels to a dot, and the gap around its plate.
const DOT = 10;
const GAP = 0.6;

function dotsOf(text) {
  const dots = new Uint8Array(COUNT);
  const left = Math.floor((SIGN.columns - (text.length * 6 - 1)) / 2);
  [...text].forEach((letter, i) => PIXEL_FONT[letter].split("/").forEach((row, y) => {
    [...row].forEach((dot, x) => { dots[(y + 3) * SIGN.columns + left + i * 6 + x] = Number(dot); });
  }));
  return dots;
}

export function createFlipSign(canvas) {
  canvas.width = SIGN.columns * DOT;
  canvas.height = SIGN.rows * DOT;
  const context = canvas.getContext("2d");
  const off = window.getComputedStyle(canvas).color;
  // What each dot shows, what it is turning to and when it starts.
  const from = new Array(COUNT).fill(off);
  const to = new Array(COUNT).fill(off);
  const starts = new Float64Array(COUNT).fill(-FLIP);
  let turns = [];
  let frame = 0;
  let quiet = () => {};

  function turn(index, colour, start) {
    if (to[index] === colour) return;
    from[index] = to[index];
    to[index] = colour;
    starts[index] = start;
  }

  function draw(now) {
    while (turns[0]?.at <= now) turns.shift().show();
    context.clearRect(0, 0, canvas.width, canvas.height);
    let moving = turns.length > 0;
    for (let i = 0; i < COUNT; i += 1) {
      const t = clamp((now - starts[i]) / FLIP, 0, 1);
      if (t < 1) moving = true;
      const height = Math.max(0.12, Math.abs(1 - 2 * t)) * (DOT - GAP * 2);
      context.fillStyle = t < 0.5 ? from[i] : to[i];
      context.fillRect(
        (i % SIGN.columns) * DOT + GAP, (Math.floor(i / SIGN.columns) + 0.5) * DOT - height / 2, DOT - GAP * 2, height,
      );
    }
    frame = moving ? window.requestAnimationFrame(draw) : 0;
  }

  return {
    // `on` is the colour of the bright side.
    show(text, on, flash) {
      const start = window.performance.now();
      const dots = dotsOf(text);
      const lit = (inverted) => (at) => dots.forEach((dot, i) => turn(i, Boolean(dot) !== inverted ? on : off, at));
      dots.forEach((dot, i) => turn(i, dot ? on : off, start + (i % SIGN.columns) / SIGN.columns * SWEEP));
      turns = Array.from({ length: flash ? FLASHES * 2 : 0 }, (_, i) => {
        const at = start + SWEEP + FLIP + i * FLASH;
        return { at, show: () => lit(i % 2 === 0)(at) };
      });
      quiet();
      const length = SWEEP + FLIP + turns.length * FLASH;
      const rattle = Array.from({ length: 16 }, (_, i) => [flash && i > 5 ? 0.4 + 0.6 * (i % 2) : Math.sin((i + 1) / 17 * Math.PI) * 0.7, i % 3]);
      quiet = playAlong("plates", rattle, length, { at: canvas, loudness: 0.45 });
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(draw);
    },
    stop() {
      window.cancelAnimationFrame(frame);
      quiet();
    },
  };
}
