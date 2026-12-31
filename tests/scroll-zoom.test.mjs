import assert from "node:assert/strict";
import test from "node:test";
import { scrolled, yielding } from "../app/lib/scrollZoom.js";

const limits = [55, 100];
const wheel = (deltaY, wheelDeltaY = -deltaY, extra = {}) => ({ deltaY, wheelDeltaY, deltaMode: 0, ctrlKey: false, ...extra });

test("a trackpad is followed by distance, however the events are cut up", () => {
  let many = 80;
  for (let i = 0; i < 30; i += 1) many = scrolled(many, wheel(-4, 12), limits);
  assert.ok(Math.abs(many - scrolled(80, wheel(-120, 360), limits)) < 1e-9);
  assert.ok(Math.abs(many - 92) < 1e-9);
});

test("a wheel notch is the same size on every system", () => {
  const notches = [
    wheel(-4.000244, 120), wheel(-100, 120), wheel(-53, 120), wheel(-3, undefined, { deltaMode: 1 }),
  ];
  for (const event of notches) assert.equal(scrolled(80, event, limits), 85);
});

test("a pinch stretches the size and sideways scrolling leaves it alone", () => {
  assert.ok(Math.abs(scrolled(80, wheel(-10, 30, { ctrlKey: true }), limits) - 80 * Math.exp(0.1)) < 1e-9);
  assert.equal(scrolled(80, wheel(0, 0, { deltaX: 40 }), limits), 80);
});

test("the ends give a little, and turning back starts from the end", () => {
  let aim = 80;
  for (let i = 0; i < 20; i += 1) aim = scrolled(aim, wheel(-100, 120), limits);
  assert.ok(yielding(aim, limits) > 100 && yielding(aim, limits) < 102);
  assert.equal(scrolled(aim, wheel(100, -120), limits), 95);
  assert.equal(yielding(72.5, limits), 72.5);
  assert.ok(yielding(40, limits) > 53 && yielding(40, limits) < 55);
});
