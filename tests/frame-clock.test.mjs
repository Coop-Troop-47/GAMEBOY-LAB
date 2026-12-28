import assert from "node:assert/strict";
import test from "node:test";
import { FrameClock, FRAME_DURATION } from "../app/lib/frameClock.js";
import { BootSequence, powerOnCartridge } from "../app/lib/bootSequence.js";

test("catch-up respects the CPU budget and bounds the backlog after a long stall", () => {
  let time = 0;
  const clock = new FrameClock(() => time);
  const core = { runFrame() { time += 3; } };
  assert.equal(clock.advance(core, 0, 4), 0);
  assert.equal(clock.advance(core, 2000, 4), 2);
  assert.equal(time, 6);
  assert.equal(clock.backlog, 12 * FRAME_DURATION);
  clock.reset(5000);
  assert.equal(clock.advance(core, 5016, 4), 0);
  assert.equal(clock.advance(core, 5017, 4), 1);
});

test("fixed frame skipping only changes presentation, and changing presets resets the phase", () => {
  let calls = 0;
  const core = { runFrame() { calls++; } };
  const clock = new FrameClock(() => 0);
  clock.reset(0);
  const visible = [];
  for (let i = 1; i <= 7; i++) {
    const frames = clock.advance(core, 17 * i, 8);
    if (clock.shouldPresent(frames, 2)) visible.push(i);
  }
  assert.equal(calls, 7);
  assert.deepEqual(visible, [3, 6]);
  clock.resetPresentation();
  assert.equal(clock.shouldPresent(1, 1), false);
  assert.equal(clock.shouldPresent(1, 1), true);
});

test("auto mode still presents under load after 50 ms", () => {
  const clock = new FrameClock(() => 0);
  const core = { runFrame() {} };
  clock.reset(0);
  assert.equal(clock.shouldPresent(clock.advance(core, 34, 4), "auto"), false);
  assert.equal(clock.shouldPresent(clock.advance(core, 68, 4), "auto"), true);
  assert.equal(clock.unpresented, 4);
  clock.markPresented();
  assert.equal(clock.unpresented, 0);
  assert.equal(clock.lastPresent, 68);
  assert.equal(clock.shouldPresent(clock.advance(core, 85, 4), "auto"), true);
});

test("a restored state bypasses the fallback intro and clears the old frame wait", () => {
  const boot = new BootSequence();
  boot.waitForPicture(true);
  boot.startCartridge(false);
  assert.ok(boot.active && boot.pending);
  boot.waited = 20;
  boot.reset(true);
  assert.ok(boot.native);
  assert.equal(boot.active, false);
  assert.equal(boot.pending, false);
  assert.equal(boot.waited, 0);
});

test("every power-on resets stale boot state and leaves native cartridge checks to firmware", () => {
  const boot = new BootSequence();
  const session = {
    boot, runningRef: {},
    setRunning(value) { running = value; },
    setStatus(value) { status = value; },
  };
  let running, status;
  const messages = [];
  const start = (emulator, options) => powerOnCartridge(session, emulator, value => messages.push(value), options);
  const emulator = { model: "dmg", bootEnabled: false, header: { logoValid: true, checksumValid: true } };
  assert.ok(start(emulator));
  assert.ok(boot.active && boot.pending && running && session.runningRef.current);
  for (const key of ["logoValid", "checksumValid"]) {
    const bad = { ...emulator, header: { ...emulator.header, [key]: false } };
    assert.equal(start(bad), false);
    assert.ok(!boot.active && !boot.pending && !running && !session.runningRef.current);
    assert.match(status, /failed/);
    assert.ok(start({ ...bad, bootEnabled: true }));
    assert.ok(boot.native && boot.pending && running);
  }
  assert.equal(messages.length, 2);
  assert.ok(start(emulator, { resume: true }));
  assert.ok(!boot.active && !boot.pending && running);
});
