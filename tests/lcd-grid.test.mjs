import assert from "node:assert/strict";
import test from "node:test";
import { dotCoverage } from "../app/lib/lcdShader.js";

const GAP = [0.065, 0.935]; // the DMG's dot between its two half gaps
const DOTS = 160;

// What is left once every wave of the dot pitch that the screen can carry is
// taken out: a pattern the dots do not have.
function falsePattern(values, size) {
  let rest = values.map((value) => value - values.reduce((a, b) => a + b) / values.length);
  for (let k = 1; k < size / 2; k += 1) {
    const phase = (i) => (2 * Math.PI * k * (i + 0.5)) / size;
    const part = (wave) => (2 / rest.length) * rest.reduce((sum, value, i) => sum + value * wave(phase(i)), 0);
    const [a, b] = [part(Math.cos), part(Math.sin)];
    rest = rest.map((value, i) => value - a * Math.cos(phase(i)) - b * Math.sin(phase(i)));
  }
  return Math.sqrt(rest.reduce((sum, value) => sum + value * value, 0) / rest.length);
}

test("the dot grid shows no pattern of its own at any size", () => {
  for (let pixels = 240; pixels <= 2000; pixels += 7) {
    const size = pixels / DOTS;
    if (Math.abs(size - Math.round(size)) < 0.02) continue;
    const found = falsePattern(Array.from(dotCoverage(pixels, DOTS, ...GAP)), size);
    assert.ok(found < 0.004, `${pixels} pixels: ${found}`);
  }
});

test("a whole number of pixels to a dot keeps every gap exact and alike", () => {
  const grid = dotCoverage(DOTS * 6, DOTS, ...GAP);
  for (let i = 0; i < grid.length; i += 1) assert.ok(Math.abs(grid[i] - grid[i % 6]) < 1e-6);
  assert.ok(Math.abs(grid[0] - 0.61) < 1e-6 && grid[2] === 1);
});

test("the grid keeps the same average tone at every size", () => {
  for (const pixels of [170, 416, 548, 1000, 1601]) {
    const grid = dotCoverage(pixels, DOTS, ...GAP);
    const mean = grid.reduce((a, b) => a + b) / grid.length;
    assert.ok(Math.abs(mean - 0.87) < 0.004, `${pixels}: ${mean}`);
  }
});
