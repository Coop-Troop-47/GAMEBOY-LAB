import { playAlong, playSound } from "./deskSounds";
import { clamp, mix } from "./numbers";

// Painting a label. Its surface is a board of small solid plates, like a flip-dot
// sign. A head slides across it and the plates turn over in its wake. Each pass
// has plates half the size, from 14 across, one for each Game Boy tile, to 112,
// one for each of its pixels. The first two are in the four greens, then colour.
export const PRESS_ROWS = 14;
const SIZE = 896;
// The label and the ends of the head's travel, in cartridge units.
const LABEL = { left: 90, width: 380 };
const ENDS = [34, 526];

const PASSES = [
  { grid: 14, sweep: 330, flip: 230, tones: true },
  { grid: 28, sweep: 330, flip: 190, tones: true },
  { grid: 56, sweep: 370, flip: 150 },
  { grid: 112, sweep: 430, flip: 100 },
];
const CLAMP = 260;
const LEAVE = 240;
const SEARCH_SWEEP = 400;
const FLUTTER = 260;
// The head finishes the stroke it is on before it starts to paint.
const LEAD_IN = 160;
const DWELL = 45;
const ADMIRE = 70;
// A bad file gets a cross, then the frame shakes its head and lets go.
const SHAKE = 330;
export const SEARCH_TIME = CLAMP + SEARCH_SWEEP;
export const PAINT_TIME = LEAD_IN + PASSES.reduce((time, { sweep }) => time + sweep + DWELL, 0) + ADMIRE + LEAVE;

const CROSS = Array.from({ length: PASSES[0].grid ** 2 }, (_, i) => {
  const [column, row] = [i % PASSES[0].grid, Math.floor(i / PASSES[0].grid)];
  const inside = Math.min(column, row, 13 - column, 13 - row) >= 2;
  return inside && (Math.abs(column - row) < 2 || Math.abs(column + row - 13) < 2);
});
const STOP = [255, 80, 129];
const GREENS = [[24, 48, 32], [62, 104, 56], [139, 165, 60], [205, 218, 118]];
const BLANK = [44, 47, 56];
const RECESS = "#0d0e12";
const EDGE = "#8f8a9e";
const css = ([r, g, b]) => `rgb(${r} ${g} ${b})`;

function square(size = SIZE) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

// The picture as it sits on the label: whole, centred, on dark paper.
function mountPicture(image) {
  const canvas = square();
  const context = canvas.getContext("2d");
  context.fillStyle = "#24272e";
  context.fillRect(0, 0, SIZE, SIZE);
  const [width, height] = [image.naturalWidth || SIZE, image.naturalHeight || SIZE];
  const scale = SIZE / Math.max(width, height);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, (SIZE - width * scale) / 2, (SIZE - height * scale) / 2, width * scale, height * scale);
  return canvas;
}

// Average the picture down to one colour for each plate, halving as it goes so
// that no detail is skipped.
function shrink(picture) {
  const colours = new Map();
  let from = picture;
  for (let size = SIZE / 2; size >= PASSES[0].grid; size /= 2) {
    const canvas = square(size);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(from, 0, 0, size, size);
    from = canvas;
    if (!PASSES.some(({ grid }) => grid === size)) continue;
    const { data } = context.getImageData(0, 0, size, size);
    colours.set(size, Array.from({ length: size * size }, (_, i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]));
  }
  return colours;
}

// Share the four greens out by brightness, so a dark cover still shows its shape.
function inGreens(colours) {
  const light = colours.map(([r, g, b]) => r * 0.3 + g * 0.59 + b * 0.11);
  const order = [...light].sort((a, b) => a - b);
  const at = (share) => order[Math.floor(share * (order.length - 1))];
  const [low, high] = [at(0.04), at(0.96)];
  return light.map((value) => GREENS[Math.max(0, Math.min(3, Math.floor((value - low) / (high - low || 1) * 4)))]);
}

// Plates lying flat, each with a lit and a shaded edge.
function layPlates(grid, colours) {
  const canvas = square();
  const context = canvas.getContext("2d");
  const size = SIZE / grid;
  const bevel = Math.max(1, size * 0.06);
  context.fillStyle = RECESS;
  context.fillRect(0, 0, SIZE, SIZE);
  colours.forEach((colour, i) => {
    const [x, y, side] = [i % grid * size + bevel / 2, Math.floor(i / grid) * size + bevel / 2, size - bevel];
    context.fillStyle = css(colour);
    context.fillRect(x, y, side, side);
    context.fillStyle = "#ffffff38";
    context.fillRect(x, y, side, bevel);
    context.fillRect(x, y, bevel, side);
    context.fillStyle = "#0000003d";
    context.fillRect(x, y + side - bevel, side, bevel);
    context.fillRect(x + side - bevel, y, bevel, side);
  });
  return canvas;
}

// One plate part way round, standing on its edge at 90 degrees.
function drawPlate(context, x, y, size, angle, front, back, lit) {
  const turn = angle * Math.PI / 180;
  const [across, sideways] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
  const width = size * across * 0.94;
  const edge = Math.max(1, size * 0.16) * sideways;
  const left = x + (size - width - edge) / 2;
  const [top, tall] = [y + size * 0.03, size * 0.94];
  context.fillStyle = angle < 90 ? front : back;
  context.fillRect(left, top, width, tall);
  // Turning towards the light on one half of the flip and away on the other.
  context.fillStyle = (angle < 90) === lit ? `rgb(0 0 0 / ${sideways * 0.5})` : `rgb(255 255 255 / ${sideways * 0.4})`;
  context.fillRect(left, top, width, tall);
  context.fillStyle = EDGE;
  context.fillRect(left + width, top, edge, tall);
}

// It drops over quickly, knocks its stop and settles.
function flipAngle(t) {
  if (t < 0.72) return 180 * (t / 0.72) ** 1.7;
  return 180 - 24 * Math.sin((t - 0.72) / 0.28 * Math.PI);
}

const glide = (t) => t - Math.sin(t * Math.PI * 2) / (Math.PI * 2) * 0.8;
const brake = (t) => 1 - (1 - t) ** 2;
// When, as a share of the stroke, the head reaches a point.
function crossing(from, to, x) {
  let [low, high] = [0, 1];
  for (let i = 0; i < 14; i++) {
    const middle = (low + high) / 2;
    if (Math.abs(mix(from, to, glide(middle)) - from) < Math.abs(x - from)) low = middle;
    else high = middle;
  }
  return high;
}

function loadPicture(source) {
  const image = new window.Image();
  image.src = source;
  return image.decode().then(() => image);
}

export function createLabelPress(mount) {
  const canvas = mount.querySelector(".label-plates");
  const press = mount.querySelector(".label-press");
  const head = press.querySelector(".press-head");
  const pins = [...press.querySelectorAll(".press-pin")];
  const cartridge = mount.querySelector(".inspection-tilt");
  const context = canvas.getContext("2d");
  canvas.width = SIZE;
  canvas.height = SIZE;

  let frame = 0;
  let stopped = false;
  let strokes = [];
  let knocks = [];
  let x = ENDS[0];
  let grip = null;
  let sounds = [];
  const blank = layPlates(PASSES[0].grid, Array(PASSES[0].grid ** 2).fill(BLANK));

  // A stroke moves the head between two points. `work` draws what it leaves behind.
  const stroke = (start, duration, from, to, ease = glide) => ({ start, duration, from, to, ease });

  const hear = (...stops) => { sounds.push(...stops); };
  // The head's motor and the plates both follow its speed, and it knocks its stop.
  // Big plates can be heard one column at a time. Small ones run together.
  function hearStroke({ start, duration }, columns, note, loudness = 1) {
    const delay = start - window.performance.now();
    const levels = Array.from({ length: 24 }, (_, i) => Math.sin((i + 0.5) / 24 * Math.PI) ** 0.8);
    const begin = window.setTimeout(() => hear(
      playAlong("motor", levels.map((level) => [level * 0.7, 6 + level * 7 + note * 0.4]), duration, { at: press, loudness: 0.8 }),
      playAlong("plates", levels.map((level) => [level, note + level * 2]), duration + 60, { at: press, loudness: loudness * (columns ? 0.45 : 1) }),
    ), Math.max(0, delay));
    hear(
      () => window.clearTimeout(begin),
      ...(columns ?? []).map((column) => playSound("plate", { at: press, delay: column.start - start + delay, note, loudness })),
      playSound("stop", { at: press, delay: delay + duration, note: 9, loudness: 0.7 }),
    );
  }

  // The cartridge is held, not fixed, so it rocks when something hits the frame.
  function rock(now) {
    knocks = knocks.filter(({ at }) => now - at < 420);
    let turn = 0;
    let nod = 0;
    for (const { at, side, drop } of knocks) {
      const t = now - at;
      if (t < 0) continue;
      const swing = Math.exp(-t / 95) * Math.sin(t / 26);
      turn += side * swing * 2.6;
      nod += drop * swing * 5;
    }
    cartridge.style.transform = knocks.length ? `rotateY(${turn.toFixed(2)}deg) rotateX(${nod.toFixed(2)}deg)` : "";
  }

  function light(column) {
    pins.forEach((pin, row) => { pin.style.fill = column?.(row) ?? ""; });
  }

  function tick(now) {
    if (stopped) return;
    for (const item of strokes) {
      const t = (now - item.start) / item.duration;
      if (t < 0) continue;
      if (!item.done) x = mix(item.from, item.to, item.ease(Math.min(1, t)));
      if (t >= 1 && !item.done) {
        item.done = true;
        knocks.push({ at: item.start + item.duration, side: Math.sign(item.to - item.from), drop: 0 });
        item.after?.();
      }
      item.work?.(now, x);
    }
    head.setAttribute("transform", `translate(${x.toFixed(1)} 0)`);
    rock(now);
    frame = window.requestAnimationFrame(tick);
  }

  // Columns of plates and when the head passes each.
  function wake({ from, to, start, duration }, grid) {
    const step = LABEL.width / grid;
    return Array.from({ length: grid }, (_, column) => ({
      column,
      start: start + duration * crossing(from, to, LABEL.left + (column + 0.5) * step),
    }));
  }

  // Looking for a cover: plates tip up as the head passes and fall back blank.
  function searchStroke(start, from, to) {
    const { grid } = PASSES[0];
    const size = SIZE / grid;
    const next = stroke(start, SEARCH_SWEEP, from, to);
    const columns = wake(next, grid);
    const colour = css(BLANK);
    next.columns = columns;
    next.work = (now) => {
      for (const item of columns) {
        const t = (now - item.start) / FLUTTER;
        if (t < 0 || item.done) continue;
        const left = item.column * size;
        context.drawImage(blank, left, 0, size, SIZE, left, 0, size, SIZE);
        item.done = t >= 1.2;
        for (let row = 0; row < grid && !item.done; row++) {
          const own = clamp(t - row % 4 * 0.05, 0, 1);
          const angle = 64 * Math.sin(own * Math.PI);
          if (angle < 1) continue;
          context.fillStyle = RECESS;
          context.fillRect(left, row * size, size, size);
          drawPlate(context, left, row * size, size, angle, colour, colour, to > from);
        }
      }
    };
    next.after = () => strokes.push(searchStroke(start + SEARCH_SWEEP + DWELL, to, from));
    hearStroke(next, columns, -4, 0.5);
    return next;
  }

  function paintStroke(pass, start, from, to, before, after, settled) {
    const { grid, sweep, flip } = pass;
    const size = SIZE / grid;
    const next = stroke(start, sweep, from, to);
    const columns = wake(next, grid);
    const [front, back] = [before, after].map((colours) => colours.map(css));
    const old = before.length === after.length ? 1 : 2;
    next.work = (now, at) => {
      for (const item of columns) {
        if (item.done || now < item.start) continue;
        const left = item.column * size;
        const t = (now - item.start) / flip;
        // Rows fire in groups of four, the way a flip-dot board is wired.
        item.done = t >= 1.24;
        context.drawImage(settled, left, 0, size, SIZE, left, 0, size, SIZE);
        for (let row = 0; row < grid && !item.done; row++) {
          const own = clamp(t - row % 4 * 0.08, 0, 1);
          if (own === 1) continue;
          context.fillStyle = RECESS;
          context.fillRect(left, row * size, size, size);
          const was = front[Math.floor(row / old) * (grid / old) + Math.floor(item.column / old)];
          drawPlate(context, left, row * size, size, flipAngle(own), was, back[row * grid + item.column], to > from);
        }
      }
      if (next.done) return;
      const column = Math.floor((at - LABEL.left) / LABEL.width * grid);
      const over = column >= 0 && column < grid;
      light(over ? (row) => back[Math.floor((row + 0.5) * grid / PRESS_ROWS) * grid + column] : null);
    };
    next.after = () => light();
    hearStroke(next, grid < 56 ? columns : null, Math.log2(grid / 14) * 3);
    return next;
  }

  function moveFrame(from, to, options) {
    grip?.cancel();
    grip = press.animate(
      [{ transform: `translateY(${from}%)`, visibility: "visible" }, { transform: `translateY(${to}%)`, visibility: "visible" }],
      { fill: "both", ...options },
    );
  }

  function lift(delay = 0) {
    moveFrame(0, -150, { duration: LEAVE, delay, easing: "cubic-bezier(.4,0,.9,.6)" });
    // Off the page it is put away, or it would swing along with the cartridge.
    grip.onfinish = () => grip.cancel();
    hear(playSound("letGo", { at: press, delay }));
  }

  // Let the plates that are up fall back, bring the head to the end of its stroke
  // and return where and when the next one starts. The head is already moving, so
  // it only has to brake.
  function interrupt(now) {
    strokes = strokes.filter((item) => now >= item.start);
    const to = strokes.at(-1)?.to ?? ENDS[1];
    for (const item of strokes) {
      item.after = null;
      item.done = true;
      for (const column of item.columns ?? []) column.done ||= now < column.start;
    }
    sounds.forEach((stop) => stop());
    sounds = [];
    strokes.push(stroke(now, LEAD_IN, x, to, brake));
    return [to, now + LEAD_IN + DWELL];
  }
  const across = (from) => (from === ENDS[0] ? ENDS[1] : ENDS[0]);
  const blankPlates = () => Array(PASSES[0].grid ** 2).fill(BLANK);

  return {
    // The frame drops over the cartridge, then the head sweeps until it is told
    // what to paint.
    search() {
      const start = window.performance.now() + CLAMP;
      moveFrame(-150, 0, { duration: CLAMP, easing: "cubic-bezier(.5,.05,.8,.6)" });
      knocks.push({ at: start, side: 0, drop: -1 });
      hear(playSound("grab", { at: press, delay: CLAMP, note: -4 }));
      strokes = [searchStroke(start, ENDS[0], ENDS[1])];
      frame = window.requestAnimationFrame(tick);
    },
    async paint(artwork) {
      let picture;
      try {
        picture = mountPicture(await loadPicture(artwork));
      } catch {
        // The label underneath draws the same artwork.
        canvas.hidden = true;
        return;
      }
      if (stopped) return;
      const colours = shrink(picture);
      const now = window.performance.now();
      let [from, start] = interrupt(now);
      let before = blankPlates();
      for (const pass of PASSES) {
        const own = pass.tones ? inGreens(colours.get(pass.grid)) : colours.get(pass.grid);
        const settled = pass === PASSES.at(-1) ? picture : layPlates(pass.grid, own);
        const target = across(from);
        strokes.push(paintStroke(pass, start, from, target, before, own, settled));
        [from, before] = [target, own];
        start += pass.sweep + DWELL;
      }
      lift(start - now + ADMIRE);
    },
    // Stamp a cross on the label and let go. Returns when the cartridge is free.
    reject() {
      if (!grip) return 0;
      const now = window.performance.now();
      const [from, start] = interrupt(now);
      const marks = CROSS.map((on) => (on ? STOP : BLANK));
      strokes.push(paintStroke(PASSES[0], start, from, across(from), blankPlates(), marks, layPlates(PASSES[0].grid, marks)));
      const marked = start + PASSES[0].sweep;
      for (let i = 0; i < 4; i++) {
        knocks.push({ at: marked + ADMIRE + i * SHAKE / 4, side: i % 2 ? -1.5 : 1.5, drop: 0 });
        hear(playSound("stop", { at: press, delay: marked + ADMIRE + i * SHAKE / 4 - now, note: i % 2 ? 2 : 5 }));
      }
      const free = marked + ADMIRE + SHAKE - now;
      lift(free);
      return free + LEAVE * 0.7;
    },
    stop() {
      stopped = true;
      // If decoding ran late, show the actual label under the unfinished plates.
      canvas.hidden = true;
      window.cancelAnimationFrame(frame);
      grip?.cancel();
      sounds.forEach((stop) => stop());
    },
  };
}
