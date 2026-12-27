import assert from "node:assert/strict";
import test from "node:test";
import { advanceWheel, arrangeRing, reseat, wheelAtRest, wrap } from "../app/lib/ringPhysics.js";

function settle(wheel) {
  let time = 0;
  while (!wheelAtRest(wheel)) {
    advanceWheel(wheel);
    time += 1 / 240;
    assert.ok(time < 6, "the ring keeps turning");
  }
  return time;
}

test("a pushed ring coasts and always stops with a cartridge at the front", () => {
  let furthest = 0;
  for (let speed = -16; speed <= 16; speed += 0.37) {
    for (const from of [0, 0.2, 0.49, 0.5, 0.51]) {
      const wheel = { turn: from, speed, target: null };
      settle(wheel);
      assert.ok(Math.abs(wheel.turn - Math.round(wheel.turn)) < 0.01);
      if (Math.abs(speed) > 4) assert.equal(Math.sign(wheel.turn - from), Math.sign(speed), "it goes the way it was pushed");
      furthest = Math.max(furthest, Math.abs(wheel.turn));
    }
  }
  assert.ok(furthest > 5 && furthest < 14, `a hard push goes ${furthest} places`);
});

test("a chosen cartridge is reached quickly from any speed", () => {
  for (const speed of [-16, 0, 16]) {
    const wheel = { turn: 0.3, speed, target: 4 };
    assert.ok(settle(wheel) < 1.6);
    assert.ok(Math.abs(wheel.turn - 4) < 0.01);
  }
});

const ids = () => {
  let id = 0;
  return () => (id += 1);
};
const saved = (savedAt) => ({ savedAt });
const show = (carts) => carts.map(({ id, slot, gone }) => `${id}:${slot ?? "new"}${gone ? "!" : ""}`).join(" ");

test("the ring holds this moment, then saves from new to old, and carts keep their identity", () => {
  const newId = ids();
  const first = arrangeRing([], [null, saved(10), saved(30), null], newId);
  assert.equal(show(first), "1:new 2:2 3:1");
  // Saving stamps the cartridge that was at the front, and a blank one follows it.
  const second = arrangeRing(first, [saved(40), saved(10), saved(30)], newId);
  assert.equal(show(second), "4:new 1:0 2:2 3:1");
  // Writing over an old one makes it the newest, without a new cartridge.
  const third = arrangeRing(second, [saved(40), saved(50), saved(30)], newId);
  assert.equal(show(third), "4:new 3:1 1:0 2:2");
  // A cleared one stays in the list while it falls.
  const fourth = arrangeRing(third, [saved(40), null, saved(30)], newId);
  assert.equal(show(fourth), "4:new 1:0 2:2 3:1!");
  assert.equal(show(arrangeRing(fourth, [saved(40), null, saved(30)], newId)), "4:new 1:0 2:2 3:1!");
});

test("changing what the ring holds never moves a cartridge at that instant", () => {
  for (let count = 1; count <= 10; count += 1) {
    for (const turn of [0, 0.3, -7.4, 23.5]) {
      const before = Array.from({ length: count }, (_, i) => i + 1);
      const carts = new Map(before.map((id, i) => [id, { at: i }]));
      const front = before.reduce((best, id) =>
        Math.abs(wrap(carts.get(id).at - turn, count)) < Math.abs(wrap(carts.get(best).at - turn, count)) ? id : best);
      for (const order of [[99, ...before], [...before].reverse(), before.filter((id) => id === front || id % 2)]) {
        const moved = reseat({ carts, turn, count, order, front });
        for (const id of order) {
          const { at, seat } = moved.seats.get(id);
          if (id !== 99) assert.ok(Math.abs(wrap(at - moved.turn - (carts.get(id).at - turn), count)) < 1e-9);
          assert.equal(wrap(seat - order.indexOf(id), order.length), 0, "it ends in its own place");
        }
        assert.equal(order[(moved.target % order.length + order.length) % order.length], front, "the front stays the front");
      }
    }
  }
});
