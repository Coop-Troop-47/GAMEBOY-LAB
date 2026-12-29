import { mixPaint } from "./labPaint";

// Every piece of living paint on the page runs from one loop and one clock, so a copy
// of a console in the arms scene or a console swap bubbles on in step with the original.
// Half the display rate is plenty, and leaves time for the game.
const PACE = 30;
// After a long task the bubbles carry on from where they were instead of jumping.
const LONGEST_STEP = 50;
// A copy is made before it goes on the page. One that has left stops being painted.
const FORGET_AFTER = 1000;

const paints = new Set();
const paintOn = new WeakMap();
const pointer = { x: 0, y: 0 };
let clock = 0;
let last = 0;
let frame = 0;

const isShown = (canvas) => canvas.checkVisibility?.({ visibilityProperty: true }) ?? canvas.isConnected;

function show(paint, canvas) {
  canvas.getContext("2d").drawImage(paint.source, 0, 0);
}

function join(paint, canvas) {
  paintOn.get(canvas)?.canvases.delete(canvas);
  paintOn.set(canvas, paint);
  paint.canvases.set(canvas, window.performance.now());
  canvas.width = paint.source.width;
  canvas.height = paint.source.height;
  show(paint, canvas);
}

function draw(paint, elapsed) {
  const { canvases, lamp, target } = paint;
  const shown = [...canvases.keys()].find(isShown);
  if (!shown) return;
  if (paint.aimed) {
    paint.aimed = false;
    const bounds = shown.getBoundingClientRect();
    const within = (value) => Math.max(-1.8, Math.min(1.8, value));
    if (bounds.width) {
      target.x = within((pointer.x - bounds.left) / bounds.width * 2 - 1);
      target.y = within((pointer.y - bounds.top) / bounds.height * 2 - 1);
    }
  }
  const ease = 1 - 0.76 ** (elapsed / 32);
  lamp.x += (target.x - lamp.x) * ease;
  lamp.y += (target.y - lamp.y) * ease;
  paint.light(lamp.x, lamp.y, paint.turn, clock);
  // The original waits out of sight while a copy moves. Keep it in step for its return.
  for (const canvas of canvases.keys()) {
    show(paint, canvas);
    canvas.closest(".handheld")?.dispatchEvent(new window.CustomEvent("shellpaint"));
  }
}

function tick(time) {
  const elapsed = time - last;
  const turned = [...paints].some((paint) => paint.turned);
  if (elapsed >= PACE || turned) {
    last = time;
    clock += Math.min(LONGEST_STEP, Math.max(0, elapsed)) / 1000;
    for (const paint of paints) {
      paint.turned = false;
      for (const [canvas, seen] of paint.canvases) {
        if (canvas.isConnected) paint.canvases.set(canvas, time);
        else if (time - seen > FORGET_AFTER) paint.canvases.delete(canvas);
      }
      if (paint.canvases.size) draw(paint, elapsed);
      else paints.delete(paint);
    }
  }
  if (paints.size) frame = window.requestAnimationFrame(tick);
  else stop();
}

// The pointer or a finger carries the lamp.
function aim(event) {
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  for (const paint of paints) paint.aimed = true;
}

function start() {
  if (frame) return;
  last = window.performance.now();
  frame = window.requestAnimationFrame(tick);
  window.addEventListener("pointermove", aim, { passive: true });
  window.addEventListener("pointerdown", aim, { passive: true });
}

function stop() {
  frame = 0;
  window.removeEventListener("pointermove", aim);
  window.removeEventListener("pointerdown", aim);
}

// Paints a canvas until it leaves the page. Returns a function that says how far its
// console has turned, in degrees.
export function startPaint(canvas, design, width, height) {
  const lamp = { x: -0.35, y: -0.5 };
  const source = document.createElement("canvas");
  const paint = {
    source, light: mixPaint(source, design, width, height), canvases: new Map(), lamp, target: { ...lamp }, turn: 0,
  };
  paint.light(lamp.x, lamp.y, 0, clock);
  paints.add(paint);
  join(paint, canvas);
  start();
  return (turn) => {
    paint.turn = turn;
    paint.turned = true;
  };
}

// Keeps the paint alive on a copy of a console, even after the original has gone.
export function sharePaint(console, copy) {
  const paint = paintOn.get(console.querySelector(".shell-paint canvas"));
  if (paint) join(paint, copy.querySelector(".shell-paint canvas"));
}
