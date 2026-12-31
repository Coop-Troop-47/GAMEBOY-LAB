import { mixPaint } from "./labPaint";

// Every piece of living paint on the page runs from one loop and one clock.
// Half the display rate is plenty, and leaves time for the game.
const PACE = 30;
// After a long task the bubbles carry on from where they were instead of jumping.
const LONGEST_STEP = 50;

const paints = new Set();
// Where the pointer last was, if there has been one.
let pointer = null;
// Where the light last sat. New paint carries on from there.
const glow = { x: -0.35, y: -0.5 };
let listening = false;
let clock = 0;
let last = 0;
let frame = 0;

// A console's paint is on its case, and the canvas on the page is never seen.
const isShown = (canvas) => Boolean(canvas.closest(".handheld[data-lent]"))
  || (canvas.checkVisibility?.({ visibilityProperty: !canvas.closest(".handheld") }) ?? canvas.isConnected);

// The light is aimed at the console as it rests. A turning console
// would throw the aim somewhere the case never is.
function rest(paint) {
  const { canvas } = paint;
  if (!paint.turn && !canvas.closest("[data-turning]")) {
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width) paint.bounds = bounds;
  }
  return paint.bounds;
}

function draw(paint, elapsed) {
  const { canvas, lamp, target } = paint;
  if (!isShown(canvas)) return;
  const bounds = rest(paint);
  if (paint.aimed && bounds) {
    paint.aimed = false;
    const within = (value) => Math.max(-1.8, Math.min(1.8, value));
    if (pointer) {
      target.x = within((pointer.x - bounds.left) / bounds.width * 2 - 1);
      target.y = within((pointer.y - bounds.top) / bounds.height * 2 - 1);
    }
  }
  // A long task must not carry the light straight to the pointer.
  const ease = 1 - 0.76 ** (Math.min(LONGEST_STEP, elapsed) / 32);
  lamp.x += (target.x - lamp.x) * ease;
  lamp.y += (target.y - lamp.y) * ease;
  Object.assign(glow, lamp);
  paint.light(lamp.x, lamp.y, paint.turn, clock);
  canvas.closest(".handheld")?.dispatchEvent(new window.CustomEvent("shellpaint"));
}

function tick(time) {
  const elapsed = time - last;
  const turned = [...paints].some((paint) => paint.turned);
  if (elapsed >= PACE || turned) {
    last = time;
    clock += Math.min(LONGEST_STEP, Math.max(0, elapsed)) / 1000;
    for (const paint of paints) {
      paint.turned = false;
      if (paint.canvas.isConnected) draw(paint, elapsed);
      else paints.delete(paint);
    }
  }
  if (paints.size) frame = window.requestAnimationFrame(tick);
  else frame = 0;
}

// The pointer or a finger carries the lamp.
function aim(event) {
  pointer = { x: event.clientX, y: event.clientY };
  for (const paint of paints) paint.aimed = true;
}

function start() {
  if (frame) return;
  last = window.performance.now();
  frame = window.requestAnimationFrame(tick);
  if (listening) return;
  listening = true;
  // These stay, so paint that arrives later knows where the pointer is.
  window.addEventListener("pointermove", aim, { passive: true });
  window.addEventListener("pointerdown", aim, { passive: true });
}

// Paints a canvas until it leaves the page. Returns a function that says how far its
// console has turned, in degrees.
export function startPaint(canvas, design, width, height, withScale) {
  const lamp = { ...glow };
  const paint = {
    canvas, light: mixPaint(canvas, design, width, height, withScale), lamp, target: { ...lamp }, turn: 0, bounds: null, aimed: true,
    again: (other) => startPaint(other, design, width, height, withScale),
  };
  paint.light(lamp.x, lamp.y, 0, clock);
  paints.add(paint);
  start();
  return (turn) => {
    paint.turn = turn;
    paint.turned = true;
  };
}

// The same paint on a copy of the console, which bubbles on in step.
export function sharePaint(canvas, copy) {
  [...paints].find((paint) => paint.canvas === canvas)?.again(copy);
}
