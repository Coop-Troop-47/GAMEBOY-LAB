// One owner for each moving object. A mover keeps the place and the speed of
// everything it moves, and anything that happens to the object only changes where
// it is heading. So it can be interrupted at any point and never starts again from
// somewhere it isn't, which is what CSS transitions and keyframes do when two of
// them meet on one element.
//
//   const cart = createMover({ x: 0, turn: 0 }, ({ x, turn }) => { ... });
//   cart.to({ x: 200 }, SPRINGS.lift);              // x changes course, turn carries on
//   cart.to({ x: 0 }, SPRINGS.rise, { delay: 80 });
//   cart.set({ x: 40 });                            // in the hand: follows exactly, and
//                                                   // keeps its speed when let go
//
// `rate` is how quickly it gets there and `damping` how little it rebounds, where 1
// is not at all. `kick` starts something at rest at that many trips a second.
export const SPRINGS = {
  lift: { rate: 44, damping: 0.74 }, // a library cartridge rising to the pointer
  shove: { rate: 30, damping: 0.56 }, // its neighbours sliding out of the way
  room: { rate: 15, damping: 0.95 }, // and closing up as one is put down among them
  rise: { rate: 11, damping: 0.66, kick: 12 }, // library cartridges arriving
  divert: { rate: 17, damping: 0.7 }, // one that is pointed at before it has arrived
  glide: { rate: 15, damping: 0.8 }, // a cartridge crossing the table to a new spot
  tray: { rate: 13, damping: 0.74 }, // the library tray on its rails
  console: { rate: 18, damping: 0.72 }, // the console sliding across the desk
};

// A page that stalls carries on from where it was.
const LONGEST_STEP = 0.05;
const STILL = 0.001;

const moving = new Set();
let frame = 0;
let last = 0;

function tick(now) {
  const seconds = Math.min(LONGEST_STEP, Math.max(0, (now - last) / 1000));
  last = now;
  for (const step of [...moving]) step(seconds, now);
  frame = moving.size ? window.requestAnimationFrame(tick) : 0;
}

function wake(step) {
  moving.add(step);
  if (frame) return;
  last = window.performance.now();
  frame = window.requestAnimationFrame(tick);
}

// Where a spring is after `seconds`, worked out exactly, so a slow screen shows the
// same movement as a fast one.
export function swing(away, speed, { rate, damping }, seconds) {
  const drag = damping * rate;
  const fade = Math.exp(-drag * seconds);
  if (damping >= 1) {
    const pull = speed + rate * away;
    return [fade * (away + pull * seconds), fade * (speed - pull * rate * seconds)];
  }
  const beat = rate * Math.sqrt(1 - damping * damping);
  const [cos, sin] = [Math.cos(beat * seconds), Math.sin(beat * seconds)];
  return [
    fade * (away * cos + (speed + drag * away) / beat * sin),
    fade * (speed * cos - (drag * speed + rate * rate * away) / beat * sin),
  ];
}

// `start` has every value it moves. `draw(values, speeds)` puts them on the page.
// `limits` are hard stops: { x: { min, max, bounce, onHit(speed) } }.
export function createMover(start, draw, { limits = {}, onRest } = {}) {
  const values = { ...start };
  const speeds = Object.fromEntries(Object.keys(start).map((key) => [key, 0]));
  const heading = new Map();
  const waiting = new Map();
  const inHand = new Set();
  let held = 0;

  function step(seconds, now) {
    for (const [key, { at, go }] of waiting) {
      if (now < at) continue;
      waiting.delete(key);
      go();
    }
    for (const [key, { target, spring }] of heading) {
      let [away, speed] = swing(values[key] - target, speeds[key], spring, seconds);
      const limit = limits[key];
      const place = target + away;
      if (limit && (place < limit.min || place > limit.max)) {
        const stop = place < limit.min ? limit.min : limit.max;
        limit.onHit?.(Math.abs(speed));
        away = stop - target;
        speed *= -limit.bounce;
      }
      const span = spring.span ?? 1;
      if (Math.abs(away) < STILL * span && Math.abs(speed) < STILL * span * spring.rate) {
        away = 0;
        speed = 0;
        heading.delete(key);
      }
      values[key] = target + away;
      speeds[key] = speed;
    }
    draw(values, speeds);
    if (heading.size || waiting.size) return;
    moving.delete(step);
    onRest?.(values);
  }

  return {
    values,
    speeds,
    get isMoving() {
      return moving.has(step);
    },
    to(targets, spring, { delay = 0 } = {}) {
      const now = window.performance.now();
      for (const [key, target] of Object.entries(targets)) {
        // A hand that stopped before letting go leaves no speed behind.
        if (inHand.delete(key)) speeds[key] *= Math.exp(-Math.max(0, now - held - 20) / 25);
        const go = () => {
          const from = values[key];
          // Values are pixels, degrees or shares of a whole. Judge rest by the trip.
          const span = Math.max(Math.abs(target - from), Math.abs(target) * 0.01, 0.01);
          if (spring.kick && !speeds[key]) speeds[key] = (target - from) * spring.kick;
          heading.set(key, { target, spring: { ...spring, span: Math.min(span, 50) } });
        };
        waiting.delete(key);
        if (delay > 0) waiting.set(key, { at: now + delay, go });
        else go();
      }
      wake(step);
    },
    // Follow a hand. Its speed is measured, so letting go carries on with it.
    set(next, now = window.performance.now()) {
      const seconds = Math.min(0.1, Math.max(0.001, (now - held) / 1000));
      for (const [key, value] of Object.entries(next)) {
        const speed = (value - values[key]) / seconds;
        speeds[key] += (speed - speeds[key]) * Math.min(1, seconds / 0.03);
        values[key] = value;
        inHand.add(key);
        heading.delete(key);
        waiting.delete(key);
      }
      held = now;
      draw(values, speeds);
    },
    // What it is measured from has moved. It stays where it is on the page, at the
    // speed it had, until it is told where to go.
    shift(by) {
      for (const [key, value] of Object.entries(by)) values[key] += value;
      draw(values, speeds);
    },
    // Put it somewhere at rest, out of sight or before it is first drawn.
    place(next) {
      for (const [key, value] of Object.entries(next)) {
        values[key] = value;
        speeds[key] = 0;
        heading.delete(key);
        waiting.delete(key);
      }
      if (!heading.size && !waiting.size) moving.delete(step);
      draw(values, speeds);
    },
    stop() {
      moving.delete(step);
      heading.clear();
      waiting.clear();
    },
  };
}
