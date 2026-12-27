import assert from "node:assert/strict";
import test from "node:test";
import { drawPausedFrame, PAUSE_STEPS } from "../app/lib/screenScenes.js";

const WIDTH = 160;
const HEIGHT = 144;
const INK = [23, 50, 41].join();
const game = new Uint8ClampedArray(WIDTH * HEIGHT * 4).fill(0);

const at = (data, x, y) => data.slice((y * WIDTH + x) * 4, (y * WIDTH + x) * 4 + 3).join();
const changedBlocks = (data) => {
  let count = 0;
  for (let y = 0; y < HEIGHT; y += 8) {
    for (let x = 0; x < WIDTH; x += 8) if (at(data, x, y) !== "0,0,0") count += 1;
  }
  return count;
};
const captionTop = (data) => {
  for (let y = 0; y < HEIGHT; y += 1) if (at(data, 35, y) === INK) return y;
  return null;
};

test("pausing fades the picture in blocks, then drops the caption into place", () => {
  const frames = Array.from({ length: PAUSE_STEPS + 1 }, (_, step) => drawPausedFrame(game, "dmg", false, false, step));
  const blocks = frames.slice(0, 4).map(changedBlocks);
  assert.deepEqual(blocks, [...blocks].sort((a, b) => a - b));
  assert.ok(blocks[0] > 0 && blocks[0] < blocks[3]);
  assert.equal(changedBlocks(frames.at(-1)), 360);
  assert.equal(captionTop(frames[3]), null);
  const tops = frames.map(captionTop).filter((top) => top !== null);
  assert.ok(Math.min(...tops) < 10, "arrives from the top");
  assert.ok(Math.max(...tops) > tops.at(-1), "bounces past its resting place");
  assert.equal(tops.at(-1), 65);
  assert.deepEqual(frames.at(-1), drawPausedFrame(game, "dmg", false, false));
  assert.ok(game.every((value) => value === 0), "the game picture is untouched");
});
