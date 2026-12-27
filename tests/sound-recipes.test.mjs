import assert from "node:assert/strict";
import test from "node:test";
import { RECIPE_RATE, SOUND_NAMES, isLoop, renderSound, pitchRatio } from "../app/lib/soundRecipes.js";

test("every desk sound is audible, unclipped and the same each time it is built", () => {
  for (const name of SOUND_NAMES) {
    const sound = renderSound(name);
    const peak = sound.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
    assert.ok(peak > 0.03 && peak < 0.9, `${name} peaks at ${peak}`);
    assert.deepEqual(renderSound(name), sound, name);
  }
});

test("one-off sounds start and end in silence, and held ones repeat without a click", () => {
  for (const name of SOUND_NAMES) {
    const sound = renderSound(name);
    if (!isLoop(name)) {
      assert.ok(Math.abs(sound[0]) < 0.001 && Math.abs(sound.at(-1)) < 0.001, name);
      continue;
    }
    let step = 0;
    for (let i = 1; i < sound.length; i += 1) step = Math.max(step, Math.abs(sound[i] - sound[i - 1]));
    assert.ok(Math.abs(sound[0] - sound.at(-1)) <= step, `${name} joins up`);
  }
});

test("button sounds are short enough for fast play", () => {
  for (const name of ["padDown", "padUp", "buttonDown", "buttonUp", "rubberDown", "rubberUp"]) {
    assert.ok(renderSound(name).length / RECIPE_RATE <= 0.1, name);
  }
});

test("knocks start at once and die away, the way a struck part does", () => {
  for (const name of ["padDown", "buttonDown", "key", "notch", "tick", "drop", "seat", "land", "stop", "fit", "grab"]) {
    const sound = renderSound(name);
    const energy = (from, to) => sound.subarray(from * sound.length, to * sound.length).reduce((sum, sample) => sum + sample ** 2, 0);
    assert.ok(energy(0, 0.5) > energy(0.5, 1) * 8, name);
  }
});

test("a note moves a sound in semitones", () => {
  assert.equal(pitchRatio(12), 2);
  assert.equal(pitchRatio(-12), 0.5);
});
