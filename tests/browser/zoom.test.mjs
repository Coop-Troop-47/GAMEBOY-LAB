import assert from "node:assert/strict";
import test from "node:test";
import { openDesk } from "./helpers.mjs";

// Scroll events sent at their real pace, with the console's size read every frame.
function replay(page, events, gap = 16) {
  return page.evaluate(async ({ events, gap }) => {
    const rig = document.querySelector(".device-rig");
    const wait = (ms) => new Promise((done) => window.setTimeout(done, ms));
    const sizes = [];
    let watching = true;
    const watch = () => {
      sizes.push(new window.DOMMatrixReadOnly(window.getComputedStyle(rig).transform).a);
      if (watching) window.requestAnimationFrame(watch);
    };
    watch();
    for (const { deltaY, notch, ctrlKey } of events) {
      const event = new window.WheelEvent("wheel", { deltaY, ctrlKey, bubbles: true, cancelable: true });
      if (notch) Object.defineProperty(event, "wheelDeltaY", { value: -Math.sign(deltaY) * 120 });
      rig.dispatchEvent(event);
      await wait(gap);
    }
    await wait(700);
    watching = false;
    return sizes;
  }, { events, gap });
}

// A swipe on a Mac trackpad: the fingers speed up, then the scroll coasts to a stop.
function swipe(sign) {
  const deltas = [2, 8, 20, 40, 60];
  for (let delta = 60; delta >= 1; delta *= 0.95) deltas.push(Math.round(delta));
  // The long tail of single pixels.
  deltas.push(...Array(30).fill(1));
  return deltas.map((delta) => ({ deltaY: -sign * delta }));
}

const wheel = (sign) => Array(16).fill({ deltaY: -sign * 100, notch: true });
const pinch = (sign) => Array(60).fill({ deltaY: -sign * 3, ctrlKey: true });

// How many times the size sets off the other way, ignoring anything too small to see.
function turns(sizes) {
  let count = 0;
  let way = 0;
  let mark = sizes[0];
  for (const size of sizes) {
    const moved = size - mark;
    if (way && moved * way > 0) mark = size;
    else if (Math.abs(moved) > 0.001) {
      if (way) count += 1;
      way = Math.sign(moved);
      mark = size;
    }
  }
  return count;
}

test("a scroll that coasts into either end settles there once", async (t) => {
  const page = await openDesk(t);
  for (const [sign, end] of [[1, "largest"], [-1, "smallest"]]) {
    for (const [name, events, gap] of [["trackpad", swipe(sign), 16], ["wheel", wheel(sign), 90], ["pinch", pinch(sign), 16]]) {
      // From the middle, so there is a way to go.
      await replay(page, Array(4).fill({ deltaY: sign * 100, notch: true }), 40);
      const sizes = await replay(page, events, gap);
      const last = sizes.at(-1);
      const furthest = sign > 0 ? Math.max(...sizes) : Math.min(...sizes);
      assert.ok((furthest - last) * sign > 0.002, `${name} gives at the ${end} end`);
      assert.equal(turns(sizes), 1, `${name} at the ${end} end`);
      // Turning back straight away moves at once.
      const back = await replay(page, [...events.slice(0, 20), { deltaY: sign * 100, notch: true }], gap);
      assert.ok((last - back.at(-1)) * sign > 0.01, `${name} turns back from the ${end} end`);
    }
  }
});
