import assert from "node:assert/strict";
import test from "node:test";
import { applyDmgContrast, captureName, clipFormat, formatClipTime } from "../app/lib/capture.js";

test("clips use MP4 where the browser can write it, then WebM", () => {
  const recorder = (...names) => ({ isTypeSupported: (type) => names.some((name) => type.startsWith(name)) });
  assert.equal(clipFormat(recorder("video/mp4", "video/webm")).extension, "mp4");
  assert.deepEqual(clipFormat(recorder("video/webm;codecs=vp8")), {
    type: "video/webm;codecs=vp8,opus", extension: "webm",
  });
  assert.equal(clipFormat(recorder()), null);
  assert.equal(clipFormat(undefined), null);
});

test("capture names carry the game and the local time", () => {
  const when = new Date(2026, 0, 5, 9, 4, 7);
  assert.equal(captureName("Tobu Tobu Girl.gbc", "png", when), "Tobu-Tobu-Girl-2026-01-05-090407.png");
  assert.equal(formatClipTime(9999), "0:09");
  assert.equal(formatClipTime(61000), "1:01");
});

test("clean DMG pictures keep the panel colour and stretch away from it", () => {
  const output = new Uint8ClampedArray(8);
  applyDmgContrast(new Uint8ClampedArray([166, 184, 116, 255, 40, 60, 40, 255]), 1.12, output);
  assert.deepEqual([...output], [166, 184, 116, 255, 25, 45, 31, 255]);
});
