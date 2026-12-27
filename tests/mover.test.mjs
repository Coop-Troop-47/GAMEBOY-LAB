import assert from "node:assert/strict";
import test from "node:test";
import { isActiveMotion } from "../app/lib/timeline.js";
import { createMover, SPRINGS, swing } from "../app/lib/mover.js";

// A clock that only moves when told to.
let now = 0;
let queue = [];
globalThis.window = {
  performance: { now: () => now },
  requestAnimationFrame: (run) => queue.push(run),
};
function run(milliseconds, frame = 10) {
  for (let passed = 0; passed < milliseconds; passed += frame) {
    now += frame;
    const due = queue;
    queue = [];
    for (const each of due) each(now);
  }
}

test("a mover that is turned round keeps its place and its speed", () => {
  const places = [];
  const mover = createMover({ x: 0 }, ({ x }) => places.push(x));
  mover.to({ x: 100 }, SPRINGS.lift);
  run(40);
  const { x } = mover.values;
  const speed = mover.speeds.x;
  assert.ok(x > 10 && x < 100 && speed > 0);
  mover.to({ x: 0 }, SPRINGS.lift);
  assert.deepEqual([mover.values.x, mover.speeds.x], [x, speed]);
  run(10);
  assert.ok(mover.values.x > x, "it carries on before it turns");
  run(2000);
  assert.equal(mover.values.x, 0);
  assert.equal(mover.isMoving, false);
});

test("a new course for one value leaves the others alone", () => {
  const each = [false, true].map((interrupted) => {
    const mover = createMover({ x: 0, turn: 10 }, () => {});
    mover.to({ x: 50, turn: 0 }, SPRINGS.rise);
    run(60);
    if (interrupted) mover.to({ x: 20 }, SPRINGS.lift);
    run(60);
    return mover.values.turn;
  });
  assert.equal(each[0], each[1]);
});

test("a delayed move waits, and a newer one replaces it", () => {
  const mover = createMover({ x: 0 }, () => {});
  mover.to({ x: 100 }, SPRINGS.lift, { delay: 200 });
  run(150);
  assert.equal(mover.values.x, 0);
  mover.to({ x: -100 }, SPRINGS.lift);
  run(2000);
  assert.equal(mover.values.x, -100);
});

test("letting go carries on at the hand's speed, unless the hand had stopped", () => {
  const released = [0, 200].map((pause) => {
    const mover = createMover({ x: 0 }, () => {});
    for (let x = 0; x <= 100; x += 10) {
      now += 10;
      mover.set({ x });
    }
    now += pause;
    mover.to({ x: 100 }, SPRINGS.tray);
    return mover.speeds.x;
  });
  assert.ok(Math.abs(released[0] - 1000) < 60, `${released[0]} pixels a second`);
  assert.ok(Math.abs(released[1]) < 5);
});

test("a hard stop is never passed and reports how hard it was hit", () => {
  const hits = [];
  let furthest = 0;
  const mover = createMover({ out: 0 }, ({ out }) => { furthest = Math.max(furthest, out); }, {
    limits: { out: { min: 0, max: 1, bounce: 0.2, onHit: (speed) => hits.push(speed) } },
  });
  mover.to({ out: 1 }, SPRINGS.tray);
  run(3000);
  assert.equal(furthest, 1);
  assert.equal(mover.values.out, 1);
  assert.ok(hits[0] > 0.5 && hits.every((speed, i) => !i || speed < hits[i - 1]));
});

test("a slow screen shows the same movement as a fast one", () => {
  for (const spring of Object.values(SPRINGS)) {
    const whole = swing(1, 0, spring, 0.12);
    let steps = [1, 0];
    for (let i = 0; i < 12; i += 1) steps = swing(...steps, spring, 0.01);
    assert.ok(Math.abs(whole[0] - steps[0]) < 1e-9 && Math.abs(whole[1] - steps[1]) < 1e-9);
  }
});

test("a shift moves it without touching its speed", () => {
  const mover = createMover({ x: 0 }, () => {});
  mover.to({ x: 100 }, SPRINGS.glide);
  run(50);
  const { x } = mover.values;
  const speed = mover.speeds.x;
  mover.shift({ x: -300 });
  assert.deepEqual([mover.values.x, mover.speeds.x], [x - 300, speed]);
  run(3000);
  assert.equal(mover.values.x, 100);
});

test("queued console changes wait only for finite animations that are moving", () => {
  const animation = (endTime, playState = "running", playbackRate = 1) => ({
    effect: { getComputedTiming: () => ({ endTime }) }, playState, playbackRate,
  });
  const slide = animation(220);
  assert.deepEqual([
    slide, animation(0), animation(100, "paused"), animation(220, "finished"),
    animation(Infinity), animation(220, "running", 0), { playState: "idle", effect: null },
  ].filter(isActiveMotion), [slide]);
});
