import assert from "node:assert/strict";
import test from "node:test";
import { GameBoy } from "../app/lib/gameboy.js";
import { openResumePoint, packResumePoint, timeAway } from "../app/lib/resumePoint.js";
import { collectSaveEntries } from "../app/lib/saveArchive.js";

// Counts up in work RAM forever. The type byte adds battery-backed RAM.
function cartridge(type = 0x03) {
  const rom = new Uint8Array(0x8000);
  rom.set([0xc3, 0x50, 0x01], 0x100);
  rom.set([..."RESUME"].map((letter) => letter.charCodeAt(0)), 0x134);
  rom[0x147] = type;
  rom[0x149] = 0x02;
  rom.set([0x21, 0x00, 0xc0, 0x34, 0x18, 0xfd], 0x150);
  return rom;
}

function insert(rom, model, battery) {
  const machine = new GameBoy(model);
  machine.loadROM(rom, battery);
  return machine;
}

test("a resume point carries on from the same cycle with nothing held down", () => {
  for (const model of ["dmg", "cgb"]) {
    const rom = cartridge();
    const played = insert(rom, model);
    for (let frame = 0; frame < 20; frame += 1) played.runFrame();
    played.setButton("a", true);
    const text = packResumePoint(played, "game", 1000);
    const battery = { ram: played.eram.slice() };
    const point = openResumePoint(text, "game", battery, (saved) => insert(rom, saved, battery));
    assert.equal(point.model, model);
    assert.equal(point.savedAt, 1000);
    assert.equal(point.emulator.joypad, 0xff);
    assert.equal(point.emulator.batteryDirty, false);
    assert.equal(point.emulator.cycles, played.cycles);
    played.setButton("a", false);
    for (let frame = 0; frame < 5; frame += 1) {
      played.runFrame();
      point.emulator.runFrame();
    }
    assert.deepEqual(point.emulator.wram, played.wram);
    assert.equal(point.emulator.pc, played.pc);
  }
});

test("a resume point never undoes a newer cartridge save", () => {
  const rom = cartridge();
  const text = packResumePoint(insert(rom, "dmg"), "game");
  const start = (model) => insert(rom, model);
  const newer = { ram: insert(rom, "dmg").eram.slice().fill(9) };
  assert.ok(openResumePoint(text, "game", null, start));
  assert.equal(openResumePoint(text, "game", newer, start), null);
});

test("a resumed game keeps the time on its cartridge clock", () => {
  const rom = cartridge(0x10);
  const at = (hours) => ({
    seconds: 0, minutes: 0, hours, days: 0, halt: true, carry: false, subsecond: 0, last: Date.now(),
  });
  const played = insert(rom, "cgb", { ram: new Uint8Array(0x2000), rtc: at(3) });
  const text = packResumePoint(played, "game");
  const battery = { ram: new Uint8Array(0x2000), rtc: at(19) };
  const start = (saved) => (model) => insert(rom, model, saved);
  assert.equal(openResumePoint(text, "game", battery, start(battery)).emulator.rtc.hours, 19);
  // Without a stored clock, the one in the resume point is all there is.
  const bare = { ram: battery.ram, rtc: null };
  assert.equal(openResumePoint(text, "game", bare, start(bare)).emulator.rtc.hours, 3);
});

test("missing, damaged and foreign resume points are ignored", () => {
  const rom = cartridge();
  const text = packResumePoint(insert(rom, "dmg"), "game");
  const start = (model) => insert(rom, model);
  const damaged = JSON.stringify({ ...JSON.parse(text), state: {} });
  for (const bad of [null, "", "{", "{}", damaged]) {
    assert.equal(openResumePoint(bad, "game", null, start), null);
  }
  assert.equal(openResumePoint(text, "other", null, start), null);
});

test("backups leave resume points out", () => {
  assert.deepEqual(collectSaveEntries([["gbc-lab-resume:game", "{}"]]), []);
});

test("time away fits the console's screen", () => {
  const minute = 60000;
  const ago = (minutes) => timeAway(0, minutes * minute);
  assert.deepEqual(
    [0, 5, 60, 1439, 1440, 4320, 1440 * 400].map(ago),
    ["JUST NOW", "5 MIN AGO", "1 HR AGO", "23 HR AGO", "1 DAY AGO", "3 DAYS AGO", "LONG AGO"],
  );
  assert.equal(timeAway(undefined), "");
});

test("a resume point with invalid CPU registers leaves the game at power on", () => {
  const rom = cartridge();
  const game = insert(rom, "cgb");
  const point = JSON.parse(packResumePoint(game, "game", 1000));
  point.state.scalars.sp = -1;
  assert.equal(openResumePoint(JSON.stringify(point), "game", null, model => insert(rom, model)), null);
});
