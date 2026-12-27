import assert from "node:assert/strict";
import test from "node:test";
import { GameBoy } from "../app/lib/gameboy.js";
import { decodeSaveFile, encodeSaveFile } from "../app/lib/saveFile.js";

const ram = Uint8Array.from({ length: 0x8000 }, (_, index) => index & 0xff);

test("a save without a clock stays plain cartridge RAM", () => {
  assert.equal(encodeSaveFile({ ram, rtc: null }), ram);
  assert.deepEqual(decodeSaveFile(ram), { ram, rtc: null });
});

test("the clock footer matches the layout other emulators read", () => {
  const last = 1_700_000_000_000;
  const rtc = { seconds: 12, minutes: 34, hours: 21, days: 300, halt: false, carry: true, last };
  const latched = { ...rtc, seconds: 5 };
  const file = encodeSaveFile({ ram, rtc }, latched);
  assert.equal(file.length, ram.length + 48);
  const view = new DataView(file.buffer, ram.length);
  const words = Array.from({ length: 12 }, (_, index) => view.getUint32(index * 4, true));
  assert.deepEqual(words, [12, 34, 21, 44, 0x81, 5, 34, 21, 44, 0x81, 1_700_000_000, 0]);
  const decoded = decodeSaveFile(file);
  assert.deepEqual(decoded.ram, ram);
  assert.deepEqual(decoded.rtc, { ...rtc, subsecond: 0 });
  // Older emulators wrote a 32-bit time.
  assert.deepEqual(decodeSaveFile(file.slice(0, -4)), decoded);
});

test("a stopped clock and an impossible save time both resume from now", () => {
  const stopped = { seconds: 1, minutes: 2, hours: 3, days: 4, halt: true, carry: false, last: 1000 };
  const before = Date.now() - 1000;
  assert.ok(decodeSaveFile(encodeSaveFile({ ram, rtc: stopped })).rtc.last >= before);
  const running = { ...stopped, halt: false };
  for (const last of [0, Date.now() + 1e10]) {
    const { rtc } = decodeSaveFile(encodeSaveFile({ ram, rtc: { ...running, last } }));
    assert.ok(rtc.last >= before && rtc.last <= Date.now());
  }
});

test("a cartridge with a clock but no RAM still exports it", () => {
  const rtc = { seconds: 1, minutes: 2, hours: 3, days: 4, halt: false, carry: false, last: 5000 };
  const file = encodeSaveFile({ ram: new Uint8Array(0), rtc });
  assert.equal(file.length, 48);
  assert.equal(decodeSaveFile(file).rtc.days, 4);
});

test("an empty or cut-off save file leaves the cartridge as it was", () => {
  const rom = new Uint8Array(0x8000);
  rom[0x147] = 0x03;
  rom[0x149] = 0x02;
  const machine = new GameBoy("dmg");
  machine.loadROM(rom);
  machine.eram.fill(7);
  machine.markBatterySaved();
  for (const size of [0, 1, 48, 8191]) {
    assert.equal(machine.importBattery(decodeSaveFile(new Uint8Array(size))), false, `${size} bytes`);
    assert.ok(machine.eram.every((byte) => byte === 7), `${size} bytes`);
    assert.equal(machine.batteryDirty, false);
  }
  // Some devices always write 32 KB.
  assert.equal(machine.importBattery(decodeSaveFile(ram.slice().fill(9))), true);
  assert.ok(machine.eram.every((byte) => byte === 9));
});
