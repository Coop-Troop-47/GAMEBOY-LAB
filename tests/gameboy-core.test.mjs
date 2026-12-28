import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { openCartridges } from "../scripts/cartridges.mjs";
import test from "node:test";
import { CGB_COMPATIBILITY_PALETTES, GameBoy, unsupportedChip } from "../app/lib/gameboy.js";
import { EMBEDDED_BIOS_INFO, getEmbeddedBootROM, hasFirmware } from "../scripts/firmware.mjs";
import { encodeStateValue, decodeStateValue } from "../app/lib/stateCodec.js";

const fixtures = openCartridges();
const logo = [
  0xce, 0xed, 0x66, 0x66, 0xcc, 0x0d, 0x00, 0x0b, 0x03, 0x73, 0x00, 0x83,
  0x00, 0x0c, 0x00, 0x0d, 0x00, 0x08, 0x11, 0x1f, 0x88, 0x89, 0x00, 0x0e,
  0xdc, 0xcc, 0x6e, 0xe6, 0xdd, 0xdd, 0xd9, 0x99, 0xbb, 0xbb, 0x67, 0x63,
  0x6e, 0x0e, 0xec, 0xcc, 0xdd, 0xdc, 0x99, 0x9f, 0xbb, 0xb9, 0x33, 0x3e,
];

function makeRom(program = [], { banks = 2, type = 0, cgb = 0, ram = 0 } = {}) {
  const rom = new Uint8Array(banks * 0x4000);
  rom.fill(0);
  rom.set([0xc3, 0x50, 0x01], 0x100);
  rom.set(logo, 0x104);
  rom.set(new TextEncoder().encode("CORETEST"), 0x134);
  rom[0x143] = cgb;
  rom[0x147] = type;
  rom[0x148] = banks <= 2 ? 0 : Math.log2(banks) - 1;
  rom[0x149] = ram;
  rom.set(program, 0x150);
  let checksum = 0;
  for (let i = 0x134; i <= 0x14c; i += 1) checksum = (checksum - rom[i] - 1) & 0xff;
  rom[0x14d] = checksum;
  return rom;
}

test("validates cartridge headers and executes arithmetic, memory, and CB opcodes", () => {
  const rom = makeRom([
    0x3e, 0x0f,       // LD A,$0F
    0xc6, 0x01,       // ADD A,$01
    0x06, 0x80,       // LD B,$80
    0xcb, 0x00,       // RLC B
    0xea, 0x00, 0xc0, // LD ($C000),A
    0x76,             // HALT
  ]);
  const gb = new GameBoy("dmg");
  const header = gb.loadROM(rom);
  assert.equal(header.logoValid, true);
  assert.equal(header.checksumValid, true);
  assert.equal(header.title, "CORETEST");
  for (let i = 0; i < 7; i += 1) gb.step();
  assert.equal(gb.a, 0x10);
  assert.equal(gb.b, 0x01);
  assert.equal(gb.f & 0x10, 0x10);
  assert.equal(gb.read8(0xc000), 0x10);
});

test("bases unconditional relative jumps on the byte after their displacement", () => {
  const gb = new GameBoy("dmg");
  gb.loadROM(makeRom([
    0x18, 0x02, // JR +2: skip both increment instructions below
    0x04,       // INC B
    0x04,       // INC B
    0x0c,       // INC C
    0x76,       // HALT
  ]));

  gb.step(); // Cartridge entry jump.
  gb.step(); // Relative jump under test.
  assert.equal(gb.pc, 0x0154);
  gb.step();
  assert.equal(gb.b, 0x00);
  assert.equal(gb.c, 0x14);
});

test("reproduces the HALT bug when IME is clear and an interrupt is pending", () => {
  const gb = new GameBoy("dmg");
  gb.loadROM(makeRom([0x76, 0x04, 0x00]));
  gb.pc = 0x150;
  gb.ime = false;
  gb.ie = 1;
  gb.iflag = 1;
  gb.b = 0;
  gb.step();
  assert.equal(gb.haltBug, true);
  gb.step();
  assert.equal(gb.b, 1);
  assert.equal(gb.pc, 0x151);
  gb.step();
  assert.equal(gb.b, 2);
});

test("returns buffered EI/HALT interrupts to the HALT opcode", () => {
  const rom = makeRom([0xfb, 0x76, 0x00]);
  rom[0x40] = 0xd9;
  const gb = new GameBoy("cgb");
  gb.loadROM(rom);
  gb.pc = 0x150;
  gb.ime = false;
  gb.ie = 3;
  gb.iflag = 3;

  gb.step();
  assert.equal(gb.imeDelay, 1);
  gb.step();
  assert.equal(gb.pc, 0x151);
  assert.equal(gb.halted, true);
  assert.equal(gb.ime, true);

  gb.step();
  assert.equal(gb.pc, 0x40);
  gb.step();
  assert.equal(gb.pc, 0x151);
  gb.step();
  assert.equal(gb.pc, 0x48, "the next source is serviced before HALT is re-fetched");
});

test("locks the CPU on unassigned SM83 opcodes while peripherals keep running", () => {
  const gb = new GameBoy("dmg");
  gb.loadROM(makeRom([0xd3, 0x04]));
  gb.pc = 0x150;
  const startCycles = gb.cycles;
  assert.equal(gb.step(), 4);
  assert.equal(gb.locked, true);
  assert.equal(gb.pc, 0x151);
  gb.ie = 1;
  gb.iflag = 1;
  gb.ime = true;
  assert.equal(gb.step(), 4);
  assert.equal(gb.pc, 0x151);
  assert.equal(gb.b, 0);
  assert.equal(gb.iflag & 1, 1, "interrupts cannot unlock the CPU");
  assert.equal(gb.cycles, startCycles + 8);
});

test("keeps interrupt-entry bus cycles observable and permits IE-push cancellation", () => {
  const gb = new GameBoy("dmg");
  gb.loadROM(makeRom());
  gb.pc = 0x0200;
  gb.sp = 0x0000;
  gb.ie = 0x04;
  gb.iflag = 0x04;
  gb.ime = true;

  assert.equal(gb.serviceInterrupt(), 20);
  assert.equal(gb.ie, 0x02, "high PC byte is written through SP=$FFFF");
  assert.equal(gb.iflag & 0x1f, 0x04, "cancelled interrupt is not acknowledged");
  assert.equal(gb.pc, 0x0000, "cancelled dispatch uses the hardware cancellation vector");
  assert.equal(gb.sp, 0xfffe);
});

test("models timer falling edges, DIV-write glitches, and delayed TIMA reload", () => {
  const gb = new GameBoy("dmg");
  gb.loadROM(makeRom());
  gb.tac = 0x05;
  gb.tima = 1;
  gb.divCounter = 0x000f;
  gb.tick(1);
  assert.equal(gb.tima, 2);

  gb.tima = 0;
  gb.divCounter = 0x0008;
  gb.writeIO(0x04, 0);
  assert.equal(gb.tima, 1);

  gb.divCounter = 0;
  gb.tima = 0xff;
  gb.tma = 0x42;
  gb.iflag = 0;
  gb.incrementTima();
  assert.equal(gb.tima, 0);
  gb.tick(4);
  assert.equal(gb.tima, 0x42);
  assert.equal(gb.iflag & 4, 4);
});

test("clocks serial transfers bit-by-bit from the free-running divider phase", () => {
  const gb = new GameBoy("dmg");
  gb.loadROM(makeRom());
  gb.divCounter = 0;
  gb.writeIO(0x01, 0xa5);
  gb.writeIO(0x02, 0x81);

  gb.tick(507);
  assert.equal(gb.serialData, 0xa5);
  gb.tick(1);
  assert.equal(gb.serialData, 0x4b, "first disconnected-link bit is pulled high");
  gb.tick(7 * 512);
  assert.equal(gb.serialData, 0xff);
  assert.equal(gb.serialControl & 0x80, 0);
  assert.equal(gb.iflag & 0x08, 0x08);
  assert.equal(gb.serialOutput, String.fromCharCode(0xa5));
});

test("aliases DMG DMA sources above DFFF and gates joypad IRQs by selected lines", () => {
  const gb = new GameBoy("dmg");
  gb.loadROM(makeRom());
  gb.wram[0x1e00] = 0x5a;
  gb.wram[0x1f00] = 0xa5;
  assert.equal(gb.readDmaSource(0xfe00), 0x5a);
  assert.equal(gb.readDmaSource(0xff00), 0xa5);

  gb.iflag = 0;
  gb.setButton("a", true);
  assert.equal(gb.iflag & 0x10, 0, "unselected action line does not request JOYP");
  gb.setButton("a", false);
  gb.writeIO(0x00, 0x10);
  gb.setButton("a", true);
  assert.equal(gb.iflag & 0x10, 0x10);
});

test("handles MBC1 ROM-bank selection without exposing bank zero in the switch window", () => {
  const rom = makeRom([], { banks: 4, type: 1 });
  rom[0x4000] = 0x11;
  rom[0x8000] = 0x22;
  rom[0xc000] = 0x33;
  const gb = new GameBoy("dmg");
  gb.loadROM(rom);
  assert.equal(gb.read8(0x4000), 0x11);
  gb.write8(0x2000, 2);
  assert.equal(gb.read8(0x4000), 0x22);
  gb.write8(0x2000, 0);
  assert.equal(gb.read8(0x4000), 0x11);
});

test("preserves mapper-specific bank-zero behavior and direct cartridge RAM", () => {
  const mbc5Rom = makeRom([], { banks: 4, type: 0x1b, ram: 2 });
  mbc5Rom[0x0000] = 0x55;
  mbc5Rom[0x4000] = 0x11;
  const mbc5 = new GameBoy("dmg");
  mbc5.loadROM(mbc5Rom);
  assert.equal(mbc5.read8(0x4000), 0x11);
  mbc5.write8(0x2000, 0);
  assert.equal(mbc5.read8(0x4000), 0x55, "MBC5 may map bank zero in the switch window");

  const directRam = new GameBoy("dmg");
  directRam.loadROM(makeRom([], { type: 0x09, ram: 2 }));
  directRam.write8(0xa000, 0x7b);
  assert.equal(directRam.read8(0xa000), 0x7b);
});

test("keeps the fast CPU cartridge-read path coherent across boot handoff and bank changes", () => {
  const rom = makeRom([], { banks: 4, type: 1 });
  rom[0x0000] = 0x11;
  rom[0x4000] = 0x22;
  rom[0x8000] = 0x33;
  const gb = new GameBoy("dmg");
  gb.setBootROM(new Uint8Array(0x100).fill(0xa5));
  gb.loadROM(rom);
  assert.equal(gb.cpuRead(0x0000), 0xa5, "boot mapping must still win before FF50");
  gb.writeIO(0x50, 1);
  assert.equal(gb.cpuRead(0x0000), 0x11);
  assert.equal(gb.cpuRead(0x4000), 0x22);
  gb.write8(0x2000, 2);
  assert.equal(gb.cpuRead(0x4000), 0x33, "mapper writes must refresh the visible bank base");
});

test("round-trips complete save states without confusing them with cartridge saves", () => {
  const gb = new GameBoy("dmg");
  gb.loadROM(makeRom([0x18, 0xfe], { type: 3, ram: 2 }));
  gb.ramEnabled = true;
  gb.write8(0xa123, 0x5a);
  gb.a = 0x42;
  gb.pc = 0x2345;
  gb.ppuDot = 191;
  gb.ly = 77;
  gb.ppuMixerLag = 4;
  gb.ppuOutputMask = 0x71;
  gb.framebuffer[1234] = 91;
  const cartridgeSave = gb.exportBattery();
  const state = gb.exportState();

  gb.write8(0xa123, 0x11);
  gb.a = 0;
  gb.pc = 0x100;
  gb.ppuDot = 0;
  gb.ly = 0;
  gb.framebuffer[1234] = 0;
  assert.equal(gb.importState(state), true);
  assert.equal(gb.read8(0xa123), 0x5a);
  assert.equal(gb.a, 0x42);
  assert.equal(gb.pc, 0x2345);
  assert.equal(gb.ppuDot, 191);
  assert.equal(gb.ly, 77);
  assert.equal(gb.ppuMixerLag, 4);
  assert.equal(gb.ppuOutputMask, 0x71);
  assert.equal(gb.framebuffer[1234], 91);
  assert.equal(cartridgeSave.length, 0x2000);
  assert.equal(state.memory.framebuffer.length, 160 * 144 * 4);

  const other = new GameBoy("cgb");
  other.loadROM(makeRom([], { type: 3, ram: 2 }));
  assert.equal(other.importState(state), false);
});

test("saves and restores a line that is changing part-way", () => {
  // The loop writes a new SCX value every few dots.
  const program = [0x3c, 0xe0, 0x43, 0x18, 0xfb];
  const gb = new GameBoy("dmg");
  gb.loadROM(makeRom(program));
  gb.vram.set([0xf0, 0xcc, 0xf0, 0xcc]);
  gb.rebuildDecodedTiles();
  gb.oam.set([80, 40, 0, 0]);
  let guard = 0;
  while (!(gb.ly === 66 && gb.ppuMode === 3 && gb.scanlineWrites.length > 9) && guard < 100_000) {
    gb.step();
    guard += 1;
  }
  assert.ok(guard < 100_000, "fixture reaches a line with several writes");
  const state = gb.exportState();
  const restored = new GameBoy("dmg");
  restored.loadROM(makeRom(program));
  assert.equal(restored.importState(state), true);
  for (const core of [gb, restored]) for (let step = 0; step < 3000; step += 1) core.step();
  assert.equal(restored.cycles, gb.cycles);
  assert.equal(restored.ly, gb.ly);
  assert.equal(restored.ppuDot, gb.ppuDot);
  assert.deepEqual(restored.framebuffer32, gb.framebuffer32);
});

test("a line redrawn with no effective change matches the ordinary renderer", () => {
  for (const mode of ["dmg", "compatibility", "cgb"]) {
    for (const [lcdc, scx, wx] of [[0x93, 0, 7], [0x97, 5, 7], [0xb3, 3, 60], [0xf3, 0, 7]]) {
      const gb = new GameBoy(mode === "dmg" ? "dmg" : "cgb");
      gb.loadROM(makeRom([], mode === "cgb" ? { cgb: 0x80 } : undefined));
      gb.ppuMode = 3;
      gb.ly = 0;
      gb.ppuDot = 80;
      gb.io[0x40] = lcdc;
      gb.io[0x43] = scx;
      gb.io[0x4b] = wx;
      gb.io[0x47] = 0xe4;
      gb.io[0x48] = 0x1b;
      for (let index = 0; index < gb.vram.length; index += 1) {
        gb.vram[index] = ((index & 0x1fff) < 0x1800 ? index * 73 : index * 31) & 0xff;
      }
      gb.rebuildDecodedTiles();
      gb.bgPalettePacked.set(Array.from({ length: 32 }, (_, index) => index + 1));
      gb.objPalettePacked.set(Array.from({ length: 32 }, (_, index) => index + 101));
      gb.oam.set([16, 8, 1, 0, 16, 20, 2, 0xa0, 16, 22, 3, 0x40, 16, 167, 4, 0x10]);
      gb.checkWindowTrigger();
      gb.beginPixelTransfer(0);
      gb.renderStaticTransferRange(0, 0, 160);
      const ordinary = gb.framebuffer32.slice(0, 160);
      gb.framebuffer32.fill(0);
      gb.replayScanline(true);
      assert.deepEqual(gb.framebuffer32.slice(0, 160), ordinary, `${mode} LCDC ${lcdc.toString(16)}`);
    }
  }
});

test("persists battery RAM and RTC metadata while preserving standard .sav bytes", () => {
  const mbc3 = new GameBoy("dmg");
  mbc3.loadROM(makeRom([], { type: 0x10, ram: 2 }));
  mbc3.ramEnabled = true;
  mbc3.write8(0xa000, 0x7c);
  mbc3.writeRTC(0x08, 37);
  const stored = mbc3.exportBatteryState();
  assert.equal(stored.ram[0], 0x7c);
  assert.equal(stored.rtc.seconds, 37);
  assert.equal(mbc3.exportBattery()[0], 0x7c);

  const restored = new GameBoy("dmg");
  restored.loadROM(makeRom([], { type: 0x10, ram: 2 }), stored);
  restored.ramEnabled = true;
  assert.equal(restored.read8(0xa000), 0x7c);
  assert.equal(restored.rtc.seconds, 37);

  const mbc2 = new GameBoy("dmg");
  mbc2.loadROM(makeRom([], { type: 0x06 }));
  mbc2.write8(0x0000, 0x0a);
  mbc2.write8(0xa000, 0xab);
  assert.equal(mbc2.read8(0xa000), 0xfb);
});

test("advances, latches, halts, and overflows the MBC3 real-time clock", () => {
  const originalNow = Date.now;
  let now = 1_000_000;
  Date.now = () => now;
  try {
    const gb = new GameBoy("dmg");
    gb.loadROM(makeRom([], { type: 0x10, ram: 2 }));
    gb.ramEnabled = true;
    gb.writeRTC(0x08, 58);
    gb.writeRTC(0x09, 59);
    gb.writeRTC(0x0a, 23);
    gb.writeRTC(0x0b, 0xff);
    gb.writeRTC(0x0c, 0x01);

    now += 3000;
    gb.updateRTC();
    assert.equal(gb.rtc.seconds, 1);
    assert.equal(gb.rtc.minutes, 0);
    assert.equal(gb.rtc.hours, 0);
    assert.equal(gb.rtc.days, 0);
    assert.equal(gb.rtc.carry, true);

    gb.latchRTC();
    now += 2000;
    assert.equal(gb.readRTC(0x08), 1);
    gb.latchedRTC = null;
    assert.equal(gb.readRTC(0x08), 3);

    gb.writeRTC(0x0c, 0xc0);
    now += 5000;
    gb.latchedRTC = null;
    assert.equal(gb.readRTC(0x08), 3);
    gb.writeRTC(0x0c, 0x80);
    now += 1000;
    assert.equal(gb.readRTC(0x08), 4);
  } finally {
    Date.now = originalNow;
  }
});

test("preserves MBC3 sub-second phase and hardware invalid-value rollover rules", () => {
  const originalNow = Date.now;
  let now = 2_000_000;
  Date.now = () => now;
  try {
    const gb = new GameBoy("dmg");
    gb.loadROM(makeRom([], { type: 0x10, ram: 2 }));

    gb.writeRTC(0x08, 10);
    now += 100;
    gb.writeRTC(0x09, 20);
    now += 899;
    gb.updateRTC();
    assert.equal(gb.rtc.seconds, 10, "non-seconds writes preserve the RTC divider phase");
    now += 1;
    gb.updateRTC();
    assert.equal(gb.rtc.seconds, 11);

    now += 600;
    gb.writeRTC(0x0c, 0x40);
    now += 5000;
    gb.writeRTC(0x0c, 0x00);
    now += 399;
    gb.updateRTC();
    assert.equal(gb.rtc.seconds, 11, "halted clocks resume with their fractional phase intact");
    now += 1;
    gb.updateRTC();
    assert.equal(gb.rtc.seconds, 12);

    gb.writeRTC(0x09, 7);
    gb.writeRTC(0x08, 60);
    now += 1000;
    gb.updateRTC();
    assert.equal(gb.rtc.seconds, 61);
    assert.equal(gb.rtc.minutes, 7);

    gb.writeRTC(0x08, 63);
    now += 1000;
    gb.updateRTC();
    assert.equal(gb.rtc.seconds, 0);
    assert.equal(gb.rtc.minutes, 7, "invalid seconds overflow without carrying");

    gb.writeRTC(0x09, 60);
    gb.writeRTC(0x08, 59);
    now += 1000;
    gb.updateRTC();
    assert.equal(gb.rtc.seconds, 0);
    assert.equal(gb.rtc.minutes, 61);

    gb.writeRTC(0x0a, 28);
    gb.writeRTC(0x09, 59);
    gb.writeRTC(0x08, 59);
    now += 1000;
    gb.updateRTC();
    assert.equal(gb.rtc.hours, 29);
    assert.equal(gb.rtc.minutes, 0);

    gb.writeRTC(0x0b, 5);
    gb.writeRTC(0x0a, 31);
    gb.writeRTC(0x09, 59);
    gb.writeRTC(0x08, 59);
    now += 1000;
    gb.updateRTC();
    assert.equal(gb.rtc.hours, 0);
    assert.equal(gb.rtc.days, 5, "invalid hours overflow without carrying into the day counter");
  } finally {
    Date.now = originalNow;
  }
});

test("reaches every bank of the largest MBC3 boards", () => {
  const rom = makeRom([], { banks: 256, type: 0x10, ram: 5 });
  for (let bank = 0; bank < 256; bank += 1) rom[bank * 0x4000 + 0x3fff] = bank;
  const large = new GameBoy("cgb");
  large.loadROM(rom);
  for (const bank of [1, 0x7f, 0x80, 0xff]) {
    large.write8(0x2000, bank);
    assert.equal(large.read8(0x7fff), bank);
  }
  large.write8(0x0000, 0x0a);
  for (let bank = 0; bank < 8; bank += 1) {
    large.write8(0x4000, bank);
    large.write8(0xa000, 0x40 + bank);
  }
  for (let bank = 0; bank < 8; bank += 1) {
    large.write8(0x4000, bank);
    assert.equal(large.read8(0xa000), 0x40 + bank);
  }

  const standard = new GameBoy("cgb");
  standard.loadROM(makeRom([], { banks: 128, type: 0x10, ram: 3 }));
  standard.write8(0x0000, 0x0a);
  standard.write8(0x4000, 0x04);
  assert.equal(standard.read8(0xa000), 0xff);
});

test("names cartridge chips that cannot run here", () => {
  assert.equal(unsupportedChip(makeRom([], { type: 0x22 })), "MBC7");
  assert.equal(unsupportedChip(makeRom([], { type: 0xff })), "HuC1");
  assert.equal(unsupportedChip(makeRom([], { banks: 4, type: 0x42 })), "unknown (0x42)");
  // Fits without bank switching, so it runs whatever the header says.
  assert.equal(unsupportedChip(makeRom([], { type: 0x42 })), null);
  for (const name of fixtures.names) assert.equal(unsupportedChip(fixtures.read(name)), null, name);
});

test("maps timer-only MBC3 cartridges and rejects invalid RTC bank selections", () => {
  const timerOnly = new GameBoy("dmg");
  timerOnly.loadROM(makeRom([], { type: 0x0f }));
  timerOnly.write8(0x0000, 0x0a);
  timerOnly.write8(0x4000, 0x08);
  timerOnly.write8(0xa000, 42);
  timerOnly.write8(0x6000, 0);
  timerOnly.write8(0x6000, 1);
  assert.equal(timerOnly.read8(0xa000), 42);
  assert.equal(timerOnly.batteryDirty, true);

  const withRam = new GameBoy("dmg");
  withRam.loadROM(makeRom([], { type: 0x10, ram: 2 }));
  withRam.write8(0x0000, 0x0a);
  withRam.write8(0x4000, 0);
  withRam.write8(0xa000, 0x66);
  withRam.write8(0x4000, 0x07);
  withRam.write8(0xa000, 0x99);
  assert.equal(withRam.read8(0xa000), 0xff);
  withRam.write8(0x4000, 0);
  assert.equal(withRam.read8(0xa000), 0x66, "invalid RTC selections do not alias RAM bank zero");
});

test("keeps PPU and APU at base clock in GBC double-speed mode", () => {
  const gb = new GameBoy("cgb");
  gb.loadROM(makeRom([0x18, 0xfe], { cgb: 0x80 }));
  gb.doubleSpeed = true;
  const startCycles = gb.cycles;
  assert.equal(gb.runFrame(), true);
  assert.ok(gb.cycles - startCycles > 120000);
  assert.equal(gb.frameNumber, 1);
  const audio = gb.drainAudio();
  assert.ok(audio.length > 1200 && audio.length < 1800);
});

test("advances one hardware frame when LCDC is disabled instead of running twice as fast", () => {
  for (const doubleSpeed of [false, true]) {
    const gb = new GameBoy("cgb");
    gb.loadROM(makeRom([0x18, 0xfe], { cgb: 0x80 }));
    gb.io[0x40] = 0;
    gb.doubleSpeed = doubleSpeed;
    gb.speedSubcycle = 0;
    const startCpu = gb.cycles;
    const startBase = gb.baseCycles;
    assert.equal(gb.runFrame(), false, "an LCD-off interval has no VBlank");
    const baseElapsed = gb.baseCycles - startBase;
    const cpuElapsed = gb.cycles - startCpu;
    assert.ok(baseElapsed >= 70224 && baseElapsed <= 70244);
    if (doubleSpeed) {
      assert.ok(cpuElapsed >= 140448 && cpuElapsed <= 140488);
    } else {
      assert.ok(cpuElapsed >= 70224 && cpuElapsed <= 70244);
    }
  }
});

test("blanks the screen while the LCD is off and for the first frame after", () => {
  for (const model of ["dmg", "cgb"]) {
    const gb = new GameBoy(model);
    gb.loadROM(makeRom([0x18, 0xfe], { cgb: model === "cgb" ? 0x80 : 0 }));
    const picture = () => {
      gb.framebuffer32.fill(0x12345678);
      gb.framebuffer32[0] = 0;
    };
    const uniform = () => gb.framebuffer32.every((pixel) => pixel === gb.framebuffer32[0]);
    gb.runFrame();
    picture();
    gb.writeIO(0x40, 0x11);
    assert.equal(gb.framebuffer32[0], 0, "the old picture stays until the frame ends");
    gb.runFrame();
    assert.ok(uniform(), `${model} is blank while off`);
    const blank = gb.framebuffer32[0];
    const restored = new GameBoy(model);
    gb.vram.fill(0x5a);
    gb.rebuildDecodedTiles();
    for (let palette = 0; palette < 64; palette += 8) gb.bgPalette.fill(0, palette, palette + 2);
    gb.refreshPackedCgbPalettes();
    gb.writeIO(0x40, 0x91);
    const state = gb.exportState();
    gb.runFrame();
    assert.ok(gb.framebuffer32.every((pixel) => pixel === blank), `${model} hides the first frame`);
    gb.runFrame();
    assert.ok(!uniform(), `${model} shows the second frame`);
    restored.loadROM(makeRom([0x18, 0xfe], { cgb: model === "cgb" ? 0x80 : 0 }));
    assert.ok(restored.importState(state));
    restored.runFrame();
    assert.ok(restored.framebuffer32.every((pixel) => pixel === blank), `${model} state keeps it`);
  }
});

test("repeats the last GBC frame when the LCD is only off for a moment", () => {
  for (const [model, delay, repeats] of [["cgb", 456, true], ["cgb", 456 * 8, false], ["dmg", 456, false]]) {
    const gb = new GameBoy(model);
    gb.loadROM(makeRom([0x18, 0xfe], { cgb: model === "cgb" ? 0x80 : 0 }));
    gb.runFrame();
    gb.framebuffer32.fill(0x12345678);
    gb.writeIO(0x40, 0x11);
    gb.runCycles(delay);
    gb.writeIO(0x40, 0x91);
    assert.equal(gb.runFrame(), true);
    assert.equal(gb.framebuffer32[0] === 0x12345678, repeats, `${model} after ${delay} dots`);
  }
});

test("stalls the GBC CPU for general and HBlank VRAM DMA transfers", () => {
  const gdma = new GameBoy("cgb");
  gdma.loadROM(makeRom([], { cgb: 0x80 }));
  gdma.io[0x40] = 0;
  for (let index = 0; index < 0x20; index += 1) gdma.wram[index] = 0x80 + index;
  gdma.writeIO(0x51, 0xc0);
  gdma.writeIO(0x52, 0x00);
  gdma.writeIO(0x53, 0x00);
  gdma.writeIO(0x54, 0x00);
  const startCycles = gdma.cycles;
  gdma.writeIO(0x55, 0x01);
  assert.deepEqual(Array.from(gdma.vram.subarray(0, 0x20)), Array.from(gdma.wram.subarray(0, 0x20)));
  assert.equal(gdma.cycles - startCycles, 68, "four setup clocks plus 32 dots per block");
  assert.equal(gdma.readIO(0x55), 0xff);

  const hdma = new GameBoy("cgb");
  hdma.loadROM(makeRom([], { cgb: 0x80 }));
  for (let index = 0; index < 0x10; index += 1) hdma.wram[index] = 0x40 + index;
  hdma.writeIO(0x51, 0xc0);
  hdma.writeIO(0x52, 0x00);
  hdma.writeIO(0x53, 0x00);
  hdma.writeIO(0x54, 0x00);
  hdma.writeIO(0x55, 0x80);
  hdma.ppuMode = 3;
  hdma.ppuDot = hdma.ppuMode3End - 1;
  hdma.tickPPU();
  assert.deepEqual(Array.from(hdma.vram.subarray(0, 0x10)), Array.from(hdma.wram.subarray(0, 0x10)));
  assert.equal(hdma.hdmaStallCycles, 32);
  const beforeStall = hdma.cycles;
  assert.equal(hdma.step(), 32);
  assert.equal(hdma.cycles - beforeStall, 32);
  assert.equal(hdma.readIO(0x55), 0xff);
});

test("holds the GBC CPU and divider for the hardware speed-switch interval", () => {
  const gb = new GameBoy("cgb");
  gb.loadROM(makeRom([0x10, 0x00, 0x04], { cgb: 0x80 }));
  gb.pc = 0x150;
  gb.speedSwitchArmed = true;
  gb.divCounter = 0x1234;
  const startDot = gb.ppuDot;
  const startLine = gb.ly;
  assert.equal(gb.step(), 8);
  assert.equal(gb.stopped, true);
  assert.equal(gb.doubleSpeed, false);
  assert.equal(gb.divCounter, 0);
  const beforeStall = gb.cycles;
  assert.equal(gb.step(), 8200);
  assert.equal(gb.cycles - beforeStall, 8200);
  assert.equal(gb.divCounter, 0, "DIV remains frozen during the switch");
  assert.equal(gb.doubleSpeed, true);
  assert.equal(gb.stopped, false);
  assert.notDeepEqual(
    [gb.ly, gb.ppuDot],
    [startLine, startDot],
    "the PPU continues at its base clock",
  );
  gb.step();
  assert.equal(gb.b, 1);
});

test("matches audio generation to the host sample rate without per-sample mixer allocation", () => {
  const gb = new GameBoy("dmg");
  assert.equal(gb.setAudioSampleRate(44100), true);
  assert.equal(gb.audioRate, 44100);
  gb.io[0x26] = 0x80;
  gb.audioClock = 4194304 - 44100;
  gb.tickAPU();
  assert.equal(gb.drainAudio().length, 2);
  assert.equal(gb.audioMix instanceof Float64Array, true);
  assert.equal(gb.audioSamples instanceof Float32Array, true);
  assert.equal(gb.audioSampleCount, 0);
  assert.equal(gb.setAudioSampleRate(Number.NaN), false);
  assert.equal(gb.audioRate, 44100);
});

test("keeps cached audio mixing bit-identical across channel edges", () => {
  const gb = new GameBoy("cgb");
  gb.loadROM(makeRom([0x18, 0xfe], { cgb: 0x80 }));
  gb.io[0x26] = 0x80;
  gb.io[0x24] = 0x77;
  gb.io[0x25] = 0xff;
  gb.writeAPU(0x11, 0x80);
  gb.writeAPU(0x12, 0xf3);
  gb.writeAPU(0x13, 0x40);
  gb.writeAPU(0x14, 0x87);
  gb.writeAPU(0x16, 0x40);
  gb.writeAPU(0x17, 0x72);
  gb.writeAPU(0x18, 0x80);
  gb.writeAPU(0x19, 0x87);
  gb.writeAPU(0x21, 0x91);
  gb.writeAPU(0x22, 0x15);
  gb.writeAPU(0x23, 0x87);
  for (let cycle = 0; cycle < 120_000; cycle += 1) gb.step();
  const audio = gb.drainAudio();
  assert.equal(audio.length, 32_958);
  assert.equal(
    createHash("sha256")
      .update(new Uint8Array(audio.buffer, audio.byteOffset, audio.byteLength))
      .digest("hex"),
    "91a61d8f1ffaabd757abd844e9be6e9b2c2968e670157381141c42ac752f08c0",
  );
});

test("keeps CGB silicon revision profiles internal and state-compatible", () => {
  const production = new GameBoy("cgb");
  const revisionE = new GameBoy("cgb", { hardwareRevision: "cgbE" });
  const invalid = new GameBoy("cgb", { hardwareRevision: "not-a-real-revision" });
  assert.equal(production.hardwareRevision, "production");
  assert.equal(revisionE.hardwareRevision, "cgbE");
  assert.equal(invalid.hardwareRevision, "production");

  production.loadROM(makeRom([0x18, 0xfe], { cgb: 0x80 }));
  revisionE.loadROM(makeRom([0x18, 0xfe], { cgb: 0x80 }));
  const snapshot = revisionE.exportState();
  assert.equal(snapshot.hardwareRevision, "cgbE");
  assert.equal(production.importState(snapshot), false);
  assert.equal(revisionE.importState(snapshot), true);
});

test("keeps the pre-CGB-C extra length-write quirk revision-scoped", () => {
  const older = new GameBoy("cgb", { hardwareRevision: "cgbB" });
  older.audioFrameStep = 1;
  older.ch1.length = 2;
  older.applyLengthControl(older.ch1, 0x00, 0x00, 64, false);
  assert.equal(older.ch1.length, 1);

  const newer = new GameBoy("cgb", { hardwareRevision: "cgbE" });
  newer.audioFrameStep = 1;
  newer.ch1.length = 2;
  newer.applyLengthControl(newer.ch1, 0x00, 0x00, 64, false);
  assert.equal(newer.ch1.length, 2);
});

test("models the CGB-B wave length-write pipeline without changing later CGB revisions", () => {
  const older = new GameBoy("cgb", { hardwareRevision: "cgbB" });
  older.audioFrameStep = 1;
  older.divCounter = 0x4000;
  older.ch3.length = 1;
  older.applyLengthControl(older.ch3, 0, 0x03, 256, false);
  assert.equal(older.ch3.length, 1);
  assert.equal(older.ch3.legacyLengthWritePending, true);
  older.divCounter = 0x4014;
  older.applyLengthControl(older.ch3, 0, 0x03, 256, false);
  assert.equal(older.ch3.length, 0);
  assert.equal(older.ch3.enabled, false);

  const newer = new GameBoy("cgb", { hardwareRevision: "cgbE" });
  newer.audioFrameStep = 1;
  newer.divCounter = 0x4000;
  newer.ch3.length = 1;
  newer.applyLengthControl(newer.ch3, 0, 0x03, 256, false);
  assert.equal(newer.ch3.length, 1);
  assert.equal(newer.ch3.legacyLengthWritePending, false);
});

test("rebuilds the derived audio mix after loading a save state", () => {
  const gb = new GameBoy("cgb");
  gb.loadROM(makeRom([0x18, 0xfe], { cgb: 0x80 }));
  gb.io[0x26] = 0x80;
  gb.io[0x24] = 0x77;
  gb.io[0x25] = 0xff;
  gb.writeAPU(0x11, 0x80);
  gb.writeAPU(0x12, 0xf3);
  gb.writeAPU(0x13, 0x40);
  gb.writeAPU(0x14, 0x87);
  gb.runCycles(20_000);
  gb.drainAudio();
  const snapshot = gb.exportState();

  gb.runCycles(20_000);
  const expected = gb.drainAudio();
  assert.equal(gb.importState(snapshot), true);
  gb.runCycles(20_000);
  const actual = gb.drainAudio();
  assert.deepEqual(Array.from(actual), Array.from(expected));
});

test("discards a stale partial audio sample when the APU becomes silent", () => {
  const gb = new GameBoy("dmg");
  gb.audioClock = 0;
  gb.audioIntegralLeft = 0.75;
  gb.audioIntegralRight = -0.5;
  gb.integrateSilentAudioLevel(1);
  assert.equal(gb.audioIntegralLeft, 0);
  assert.equal(gb.audioIntegralRight, 0);
});

test("disconnects the wave DAC at NR32 volume code zero", () => {
  const gb = new GameBoy("cgb");
  gb.io[0x26] = 0x80;
  gb.io[0x25] = 0x44;
  gb.io[0x1a] = 0x80;
  gb.ch3.enabled = true;
  gb.ch3.currentSample = 15;
  gb.io[0x1c] = 0;
  gb.audioMixDirty = true;
  assert.equal(gb.calculateAudioLevel()[2], 0);
  gb.io[0x1c] = 0x20;
  gb.audioMixDirty = true;
  assert.equal(gb.calculateAudioLevel()[2], 1);
});

test("clocks the noise channel at the hardware NR43 rate used by impact effects", () => {
  const gb = new GameBoy("dmg");
  gb.io[0x26] = 0x80;
  gb.io[0x24] = 0x77;
  gb.io[0x25] = 0x88;
  gb.writeAPU(0x21, 0xf0);
  gb.writeAPU(0x22, 0x00);
  gb.writeAPU(0x23, 0x80);
  const initialLfsr = gb.ch4.lfsr;
  for (let cycle = 0; cycle < 12; cycle += 1) gb.tickAPU();
  assert.notEqual(gb.ch4.lfsr, initialLfsr);
  assert.equal(gb.ch4.timer, 8);

  gb.writeAPU(0x22, 0xe0);
  gb.writeAPU(0x23, 0x80);
  const lockedLfsr = gb.ch4.lfsr;
  for (let cycle = 0; cycle < 128; cycle += 1) gb.tickAPU();
  assert.equal(gb.ch4.lfsr, lockedLfsr);
});

test("keeps a zero-period envelope silent on GBC and clocks channel-one frequency sweep", () => {
  const gb = new GameBoy("cgb");
  gb.io[0x26] = 0x80;
  gb.writeAPU(0x17, 0x08);
  gb.writeAPU(0x19, 0x80);
  const runSequencer = (events) => {
    for (let index = 0; index < events; index += 1) {
      gb.clockAPUSecondaryEvent();
      gb.clockAPUFrameSequencer();
    }
  };
  runSequencer(128);
  assert.equal(gb.ch2.enabled, true);
  assert.equal(gb.ch2.volume, 0, "period 0 holds the volume instead of raising it into a drone");

  gb.writeAPU(0x17, 0x09);
  gb.writeAPU(0x19, 0x80);
  runSequencer(8 * 20);
  assert.equal(gb.ch2.volume, 15, "period 1 rises one step per 64 Hz tick and stops at the top");

  gb.writeAPU(0x10, 0x11);
  gb.writeAPU(0x12, 0xf0);
  gb.writeAPU(0x13, 0x00);
  gb.writeAPU(0x14, 0x84);
  const sweepOnce = () => {
    gb.apuPendingClocks += 64;
    gb.flushAPU();
    do gb.clockAPUFrameSequencer(); while ((gb.audioFrameStep & 3) !== 3);
    gb.apuPendingClocks += 64;
    gb.flushAPU();
  };
  sweepOnce();
  assert.equal(gb.squareFrequency(0x13, 0x14), 0x600);
  assert.equal(gb.ch1.enabled, false, "the following step would overflow, so the channel stops");
});

test("DMG envelopes and sweep keep their own sequencer path", () => {
  const gb = new GameBoy("dmg");
  gb.io[0x26] = 0x80;
  gb.writeAPU(0x17, 0x81);
  gb.writeAPU(0x19, 0x80);
  gb.clockEnvelopes();
  assert.equal(gb.ch2.volume, 7);
  gb.writeAPU(0x10, 0x11);
  gb.writeAPU(0x12, 0xf0);
  gb.writeAPU(0x13, 0x00);
  gb.writeAPU(0x14, 0x85);
  gb.clockSweeps();
  assert.equal(gb.squareFrequency(0x13, 0x14), 0x780);
  assert.equal(gb.ch1.enabled, false);
});

test("holds the idle length phase after powering sound on with the divider bit high", () => {
  const gb = new GameBoy("cgb");
  gb.writeAPU(0x26, 0);
  gb.divCounter = 0x1000;
  gb.writeAPU(0x26, 0x80);
  assert.equal(gb.lengthClockIsIdle(), true);
  gb.clockAPUFrameSequencer();
  assert.equal(gb.audioFrameStep, 0);
  assert.equal(gb.lengthClockIsIdle(), true);
  gb.clockAPUFrameSequencer();
  assert.equal(gb.audioFrameStep, 1);
});

test("GBC noise restarts from its background counter and survives a state restore", () => {
  const rom = makeRom([0x18, 0xfe], { cgb: 0x80 });
  const gb = new GameBoy("cgb");
  gb.loadROM(rom);
  gb.io[0x26] = 0x80;
  gb.writeAPU(0x21, 0xf0);
  gb.writeAPU(0x22, 0x23);
  gb.writeAPU(0x23, 0x80);
  const run = (core, clocks) => {
    core.apuPendingClocks += clocks;
    core.flushAPU();
  };
  run(gb, 1000);
  const copy = new GameBoy("cgb");
  copy.loadROM(rom);
  assert.equal(copy.importState(gb.exportState()), true);
  for (const core of [gb, copy]) {
    core.writeAPU(0x22, 0x41);
    run(core, 5000);
    core.writeAPU(0x23, 0x80);
    run(core, 5000);
  }
  assert.deepEqual(copy.ch4, gb.ch4);
  assert.notEqual(gb.ch4.lfsr, 0x7fff);
});

test("loads GBC sound state written before the sweep and noise counters existed", () => {
  const rom = makeRom([0x18, 0xfe], { cgb: 0x80 });
  const gb = new GameBoy("cgb");
  gb.loadROM(rom);
  const old = gb.exportState();
  for (const key of Object.keys(old.channels.ch1)) {
    if (/^sweep(Countdown|Calculation|Reload|Addend|Checked|Unshifted|Instant|Hold)/.test(key)) delete old.channels.ch1[key];
  }
  for (const key of Object.keys(old.channels.ch4)) if (/^counter|^started/.test(key)) delete old.channels.ch4[key];
  delete old.scalars.apuFrameEventHeld;
  delete old.scalars.apuEnvelopePending;
  old.channels.ch1.sweepCounter = 3;
  gb.ch1.sweepHold = 4;
  gb.ch4.counter = 99;
  gb.apuEnvelopePending = true;
  assert.equal(gb.importState(old), true);
  assert.equal(gb.ch1.sweepCountdown, 4);
  assert.equal(gb.ch1.sweepHold, 0);
  assert.equal(gb.ch4.counter, 0);
  assert.equal(gb.apuEnvelopePending, false);
});

test("renders a complete 160×144 frame and raises VBlank", () => {
  const gb = new GameBoy("dmg");
  gb.loadROM(makeRom([0x18, 0xfe]));
  gb.io[0x47] = 0xe4;
  gb.write8(0x8000, 0xff, true);
  gb.write8(0x8001, 0xff, true);
  gb.write8(0x9800, 0, true);
  const ready = gb.runFrame();
  assert.equal(ready, true);
  assert.equal(gb.framebuffer.length, 160 * 144 * 4);
  assert.equal(gb.iflag & 1, 1);
  assert.ok(gb.frameNumber >= 1);
});

function dmgTransfer(lcdc = 0x91) {
  const gb = new GameBoy("dmg");
  gb.loadROM(makeRom());
  gb.ppuMode = 3;
  gb.ly = 0;
  gb.ppuDot = 80;
  gb.io[0x40] = lcdc;
  gb.io[0x47] = 1;
  gb.beginPixelTransfer(0);
  return gb;
}

function finishShades(gb, count) {
  gb.advancePPU(300 - gb.ppuDot);
  return Array.from(gb.framebuffer32.slice(0, count), c => gb.dmgBgPalettePacked.indexOf(c));
}

test("DMG palette writes mix the old and new value for one pixel, including the LCD tail", () => {
  const gb = dmgTransfer();
  gb.advancePPU(20);
  gb.writeIO(0x47, 2);
  gb.advancePPU(156);
  assert.equal(gb.ppuMode, 0);
  gb.writeIO(0x47, 1);
  const shades = Array.from(gb.framebuffer32.slice(0, 160), c => gb.dmgBgPalettePacked.indexOf(c));
  assert.deepEqual(shades, [1, 3, ...Array(155).fill(2), 3, 1, 1]);
});

test("DMG palette writes count emitted dots across a window stall", () => {
  const gb = dmgTransfer(0xb1);
  gb.io[0x4b] = 11;
  gb.checkWindowTrigger();
  gb.beginPixelTransfer(0);
  gb.advancePPU(28);
  const snapshot = gb.exportState();
  for (let run = 0; run < 2; run += 1) {
    if (run) assert.ok(gb.importState(snapshot));
    gb.writeIO(0x47, 2);
    assert.deepEqual(finishShades(gb, 8), [1, 1, 1, 1, 2, 2, 2, 2]);
  }
});

test("DMG background palette writes leave a sprite pixel alone", () => {
  const gb = dmgTransfer(0x93);
  gb.vram[16] = 0xff;
  gb.rebuildDecodedTiles();
  gb.oam.set([16, 8, 1, 0]);
  gb.io[0x48] = 4;
  gb.beginPixelTransfer(0);
  gb.advancePPU(31);
  gb.writeIO(0x47, 3);
  gb.advancePPU(4);
  gb.writeIO(0x48, 8);
  // One pixel sees the old and new object palettes together.
  assert.deepEqual(finishShades(gb, 10), [1, 1, 1, 1, 1, 3, 2, 2, 3, 3]);
});

test("DMG first-line STAT edge is delayed without delaying mode 2", () => {
  const gb = new GameBoy("dmg");
  gb.loadROM(makeRom());
  gb.ly = 153;
  gb.ppuDot = 455;
  gb.ppuMode = 1;
  gb.io[0x41] = 0x20;
  gb.iflag = 0;
  gb.statSignal = false;
  gb.advancePPU(4);
  assert.equal(gb.ppuMode, 2);
  assert.equal(gb.iflag & 2, 0);
  gb.tickPPU();
  assert.equal(gb.iflag & 2, 2);
});

test("GBC compatibility palette writes have a clean edge without a DMG bus conflict", () => {
  const gb = new GameBoy("cgb");
  gb.loadROM(makeRom());
  gb.ppuMode = 3;
  gb.ppuDot = 80;
  gb.ly = 0;
  gb.io[0x47] = 1;
  gb.bgPalettePacked.set([10, 20, 30, 40]);
  gb.beginPixelTransfer(0);
  gb.advancePPU(20);
  gb.writeIO(0x47, 2);
  gb.advancePPU(200);
  assert.equal(gb.cgbMode, false);
  assert.deepEqual(Array.from(gb.framebuffer32.slice(0, 8)), [20, 30, 30, 30, 30, 30, 30, 30]);
});

test("DMG SCY can mix bitplanes without changing an already fetched tile number", () => {
  const gb = dmgTransfer();
  gb.io[0x47] = 0xe4;
  // Tile zero has colour 1 on row zero and colour 2 on row one.
  // The next map row points at a blank tile.
  gb.vram.set([0xff, 0, 0, 0xff]);
  gb.vram.fill(1, 0x1820, 0x1840);
  gb.rebuildDecodedTiles();
  gb.beginPixelTransfer(0);
  gb.advancePPU(14);
  const snapshot = gb.exportState();
  for (let run = 0; run < 2; run += 1) {
    if (run) assert.ok(gb.importState(snapshot));
    gb.writeIO(0x42, 9);
    assert.deepEqual(finishShades(gb, 16), [...Array(8).fill(3), ...Array(8).fill(0)]);
  }
});

test("CGB C can mix flipped bank-one rows while CGB D holds the original row", () => {
  for (const hardwareRevision of ["cgbC", "cgbD", "production"]) {
    const gb = new GameBoy("cgb", { hardwareRevision });
    gb.loadROM(makeRom([], { cgb: 0x80 }));
    gb.ppuMode = 3;
    gb.ly = 0;
    gb.ppuDot = 80;
    gb.io[0x40] = 0x91;
    gb.vram[0x3800] = 0x48;
    gb.vram[0x2000 + 7 * 2] = 0xff;
    gb.vram[0x2000 + 6 * 2 + 1] = 0xff;
    gb.rebuildDecodedTiles();
    gb.bgPalettePacked.set([10, 20, 30, 40]);
    gb.beginPixelTransfer(0);
    gb.advancePPU(12);
    gb.writeIO(0x42, 1);
    gb.advancePPU(200);
    assert.equal(gb.framebuffer32[0], hardwareRevision === "cgbC" ? 40 : 20, hardwareRevision);
  }
});

test("two short DMG background blanking pulses both reach the mixer", () => {
  const gb = dmgTransfer();
  gb.io[0x47] = 0xe4;
  gb.vram[0] = 0xff;
  gb.rebuildDecodedTiles();
  gb.beginPixelTransfer(0);
  gb.advancePPU(22);
  for (let pulse = 0; pulse < 2; pulse += 1) {
    gb.writeIO(0x40, 0x90);
    gb.advancePPU(8);
    gb.writeIO(0x40, 0x91);
    gb.advancePPU(8);
  }
  const off = Array(8).fill(0);
  const on = Array(8).fill(1);
  assert.deepEqual(finishShades(gb, 36), [1, 1, 1, 1, ...off, ...on, ...off, ...on]);
});

test("a window left of WX=7 starts part-way through its first tile", () => {
  for (const wx of [0, 3, 6, 7]) {
    const gb = dmgTransfer(0xb1);
    gb.io[0x47] = 0xe4;
    gb.io[0x4b] = wx;
    gb.vram[0] = 0x80;
    gb.rebuildDecodedTiles();
    gb.checkWindowTrigger();
    gb.beginPixelTransfer(0);
    const shades = finishShades(gb, 16);
    assert.equal(shades.indexOf(1), (wx + 1) & 7, `WX ${wx}`);
    assert.equal(gb.windowLine, 1);
  }
});

test("the window needs LY to have met WY while it was enabled", () => {
  const gb = dmgTransfer(0xb1);
  gb.io[0x4a] = 3;
  gb.io[0x4b] = 7;
  gb.checkWindowTrigger();
  assert.equal(gb.windowTriggered, false);
  gb.ly = 5;
  gb.checkWindowTrigger();
  assert.equal(gb.windowTriggered, false, "LY passed WY without meeting it");
  gb.writeIO(0x4a, 5);
  assert.equal(gb.windowTriggered, true);
  gb.writeIO(0x4a, 100);
  assert.equal(gb.windowTriggered, true, "a later WY write does not undo it");
});

test("wraps the window line counter at the hardware's 8-bit boundary", () => {
  for (const replayed of [false, true]) {
    const gb = dmgTransfer(0xb1);
    gb.io[0x4b] = replayed ? 6 : 7;
    gb.windowLine = 0xff;
    gb.checkWindowTrigger();
    gb.beginPixelTransfer(0);
    finishShades(gb, 1);
    assert.equal(gb.windowLine, 0);
  }
});

test("raises the GBC line-144 OAM STAT source one M-cycle before VBlank", () => {
  const cgb = new GameBoy("cgb");
  cgb.loadROM(makeRom([], { cgb: 0x80 }));
  cgb.io[0x40] = 0x80;
  cgb.io[0x41] = 0xa0;
  cgb.ly = 143;
  cgb.ppuDot = 455;
  cgb.ppuMode = 0;
  cgb.statSignal = false;
  cgb.iflag = 0;
  cgb.tickPPU();
  assert.equal(cgb.ly, 144);
  assert.equal(cgb.iflag & 0x03, 0x02);
  assert.equal(cgb.ppuMode, 0, "the quirk does not expose mode 2 through STAT");
  cgb.advancePPU(4);
  assert.equal(cgb.iflag & 0x03, 0x03);
  assert.equal(cgb.ppuMode, 1);

  const dmg = new GameBoy("dmg");
  dmg.loadROM(makeRom());
  dmg.io[0x40] = 0x80;
  dmg.io[0x41] = 0xa0;
  dmg.ly = 143;
  dmg.ppuDot = 455;
  dmg.ppuMode = 0;
  dmg.statSignal = false;
  dmg.iflag = 0;
  dmg.tickPPU();
  assert.equal(dmg.iflag & 0x03, 0);
  dmg.advancePPU(4);
  assert.equal(dmg.iflag & 0x03, 0x03);
});

test("keeps one VBlank-to-line-0 interval and holds LY=LYC across the frame wrap", () => {
  const gb = new GameBoy("dmg");
  gb.loadROM(makeRom());
  gb.io[0x40] = 0x80;
  gb.io[0x41] = 0xb0;
  gb.ly = 143;
  gb.ppuDot = 455;
  gb.ppuMode = 0;
  gb.statSignal = false;
  gb.iflag = 0;
  gb.advancePPU(5);
  assert.equal(gb.iflag & 3, 3);
  gb.iflag = 0;
  gb.io[0x41] = 0xa0;
  gb.advancePPU(4559);
  assert.equal(gb.iflag & 2, 0);
  gb.tickPPU();
  assert.equal(gb.iflag & 2, 2);

  gb.io[0x41] = 0xc0;
  gb.io[0x45] = 0;
  gb.ly = 153;
  gb.ppuDot = 3;
  gb.ppuMode = 1;
  gb.lycMatch = false;
  gb.statSignal = false;
  gb.tickPPU();
  gb.iflag = 0;
  gb.advancePPU(460);
  assert.equal(gb.iflag & 2, 0, "line 0 does not raise a second LYC=0 interrupt");
});

test("implements GBC undocumented hardware registers and compatibility-mode masks", () => {
  const native = new GameBoy("cgb");
  native.loadROM(makeRom([], { cgb: 0x80 }));
  native.writeIO(0x72, 0x12);
  native.writeIO(0x73, 0x34);
  native.writeIO(0x75, 0xff);
  assert.equal(native.readIO(0x72), 0x12);
  assert.equal(native.readIO(0x73), 0x34);
  assert.equal(native.readIO(0x75), 0xff);
  native.writeIO(0x75, 0);
  assert.equal(native.readIO(0x75), 0x8f);

  const compatibility = new GameBoy("cgb");
  compatibility.loadROM(makeRom());
  compatibility.writeIO(0x4d, 1);
  compatibility.writeIO(0x02, 0x83);
  assert.equal(compatibility.readIO(0x4d), 0xff, "KEY1 is hidden in compatibility mode");
  assert.equal(compatibility.readIO(0x02), 0xff, "fast serial is hidden in compatibility mode");
  assert.equal(compatibility.readIO(0x4f), 0xfe, "VBK remains a physical GBC register");
  assert.equal(compatibility.readIO(0x68), 0x40, "palette indices remain readable");
  assert.equal(compatibility.readIO(0x69), 0xff, "palette RAM data is locked");
});

test("clocks serial transfers from either clock owner and supports a link endpoint", () => {
  const master = new GameBoy("dmg");
  master.loadROM(makeRom());
  const incoming = 0x3c;
  const outgoingBits = [];
  let bit = 7;
  master.setSerialEndpoint((outgoing) => {
    outgoingBits.push(outgoing);
    const result = (incoming >> bit) & 1;
    bit -= 1;
    return result;
  });
  master.writeIO(0x01, 0xa5);
  master.writeIO(0x02, 0x81);
  for (let index = 0; index < 8; index += 1) master.clockSerialMaster();
  assert.equal(master.serialData, incoming);
  assert.deepEqual(outgoingBits, [1, 0, 1, 0, 0, 1, 0, 1]);
  assert.equal(master.serialControl & 0x80, 0);
  assert.equal(master.iflag & 0x08, 0x08);

  const external = new GameBoy("dmg");
  external.loadROM(makeRom());
  external.writeIO(0x01, 0x96);
  external.writeIO(0x02, 0x80);
  const externalOutgoing = [];
  for (let index = 7; index >= 0; index -= 1) {
    externalOutgoing.push(external.clockSerialExternal((0x69 >> index) & 1));
  }
  assert.deepEqual(externalOutgoing, [1, 0, 0, 1, 0, 1, 1, 0]);
  assert.equal(external.serialData, 0x69);
  assert.equal(external.clockSerialExternal(), null, "completed transfers ignore extra clocks");
});

test("models the GBC infrared port without exposing it on DMG hardware", () => {
  const cgb = new GameBoy("cgb");
  cgb.loadROM(makeRom([], { cgb: 0x80 }));
  const outputs = [];
  cgb.setInfraredOutputHandler((active) => outputs.push(active));
  cgb.writeIO(0x56, 0xc1);
  assert.deepEqual(outputs, [true]);
  assert.equal(cgb.readIO(0x56), 0xfd, "enabled sensor sees the local emitter");
  cgb.writeIO(0x56, 0xc0);
  assert.deepEqual(outputs, [true, false]);
  assert.equal(cgb.readIO(0x56), 0xfe);
  cgb.setInfraredInput(true);
  assert.equal(cgb.readIO(0x56), 0xfc, "external IR activity pulls the sensor bit low");

  const dmg = new GameBoy("dmg");
  dmg.loadROM(makeRom());
  dmg.writeIO(0x56, 0xc1);
  assert.equal(dmg.readIO(0x56), 0xff);
});

const packedBytes = (color) => Array.from(new Uint8Array(Uint32Array.of(color).buffer));

test("packs framebuffer pixels without changing their RGBA bytes", () => {
  const gb = new GameBoy("dmg");
  assert.equal(gb.framebuffer32.buffer, gb.framebuffer.buffer);
  assert.deepEqual(packedBytes(gb.dmgBgPalettePacked[2]), [...gb.dmgBgPalette[2], 255]);
});

test("keeps the live CGB palette cache coherent across indexed writes", () => {
  const cgb = new GameBoy("cgb");
  cgb.loadROM(makeRom([], { cgb: 0x80 }));
  cgb.writeIO(0x68, 0x80);
  cgb.writeIO(0x69, 0x1f);
  cgb.writeIO(0x69, 0x00);
  assert.deepEqual(packedBytes(cgb.bgPalettePacked[0]), [...cgb.cgbColor(cgb.bgPalette, 0, 0), 255]);
  cgb.writeIO(0x6a, 0x88);
  cgb.writeIO(0x6b, 0x00);
  cgb.writeIO(0x6b, 0x7c);
  assert.deepEqual(packedBytes(cgb.objPalettePacked[4]), [...cgb.cgbColor(cgb.objPalette, 1, 0), 255]);
});

test("distinguishes native GBC mode and the GBC compatibility palette", () => {
  const native = new GameBoy("cgb");
  native.loadROM(makeRom([], { cgb: 0x80 }));
  assert.equal(native.cgbMode, true);

  const tetrisHeader = makeRom();
  tetrisHeader.set(new TextEncoder().encode("TETRIS\0\0"), 0x134);
  let checksum = 0;
  for (let i = 0x134; i <= 0x14c; i += 1) checksum = (checksum - tetrisHeader[i] - 1) & 0xff;
  tetrisHeader[0x14d] = checksum;
  const compatibility = new GameBoy("cgb");
  compatibility.loadROM(tetrisHeader);
  assert.equal(compatibility.cgbMode, false);
  assert.deepEqual(compatibility.dmgBgPalette[1], [230, 216, 54]);
  assert.equal(CGB_COMPATIBILITY_PALETTES.length, 13);

  assert.equal(compatibility.setCompatibilityPalette("blue"), true);
  assert.notDeepEqual(compatibility.dmgBgPalette, compatibility.dmgObj0Palette);
  assert.equal(compatibility.setCompatibilityPalette("not-a-palette"), false);
});

test("maps and executes DMG and GBC boot ROMs", () => {
  const dmgBoot = new Uint8Array(0x100);
  dmgBoot.set([0xc3, 0xfc, 0x00], 0);
  dmgBoot.set([0x3e, 0x01, 0xe0, 0x50], 0xfc);
  const dmg = new GameBoy("dmg");
  dmg.setBootROM(dmgBoot);
  dmg.loadROM(makeRom([0x00]));
  assert.equal(dmg.pc, 0);
  assert.equal(dmg.read8(0), 0xc3);
  dmg.step();
  dmg.step();
  dmg.step();
  assert.equal(dmg.bootEnabled, false);
  assert.equal(dmg.pc, 0x100);
  assert.equal(dmg.read8(0x100), 0xc3);

  const cgbBoot = new Uint8Array(0x900);
  cgbBoot[0x200] = 0x5a;
  const cgb = new GameBoy("cgb");
  cgb.setBootROM(cgbBoot);
  cgb.loadROM(makeRom([], { cgb: 0x80 }));
  assert.equal(cgb.read8(0x200), 0x5a);
  assert.throws(() => new GameBoy("dmg").setBootROM(new Uint8Array(255)), /256 bytes/);
});

const needsFirmware = { skip: !hasFirmware && "This copy has no console firmware" };

test("embeds the supplied production BIOS revisions byte-for-byte", needsFirmware, () => {
  const expected = {
    dmg0: ["26e71cf01e301e5dc40e987cd2ecbf6d0276245890ac829db2a25323da86818e", 0x100],
    mgb: ["a8cb5f4f1f16f2573ed2ecd8daedb9c5d1dd2c30a481f9b179b5d725d95eafe2", 0x100],
    dmg: ["cf053eccb4ccafff9e67339d4e78e98dce7d1ed59be819d2a1ba2232c6fce1c7", 0x100],
    cgb: ["b4f2e416a35eef52cba161b159c7c8523a92594facb924b3ede0d722867c50c7", 0x900],
  };
  for (const [model, [hash, size]] of Object.entries(expected)) {
    const bios = getEmbeddedBootROM(model);
    assert.equal(bios.length, size);
    assert.equal(EMBEDDED_BIOS_INFO[model].size, size);
    assert.equal(createHash("sha256").update(bios).digest("hex"), hash);
  }
});

test("boots through every embedded BIOS image", needsFirmware, () => {
  for (const [model, bios, cgb] of [
    ["dmg", "dmg", 0],
    ["dmg", "mgb", 0],
    ["cgb", "cgb", 0],
    ["cgb", "cgb", 0x80],
  ]) {
    const gb = new GameBoy(model);
    gb.setBootROM(getEmbeddedBootROM(bios));
    gb.loadROM(makeRom([0x18, 0xfe], { cgb }));
    let frames = 0;
    while (gb.bootEnabled && frames < 400) {
      gb.runFrame();
      frames += 1;
    }
    assert.equal(gb.bootEnabled, false, `${bios} BIOS did not hand off`);
    assert.ok(gb.pc >= 0x0100);
  }
});

test("keeps the production GBC BIOS jingle's final envelope tail", needsFirmware, () => {
  const gb = new GameBoy("cgb");
  gb.setBootROM(getEmbeddedBootROM("cgb"));
  gb.loadROM(makeRom([0x18, 0xfe], { cgb: 0x80 }));
  let latePeak = 0;
  for (let frame = 0; frame < 132; frame += 1) {
    gb.runFrame();
    const audio = gb.drainAudio();
    if (frame >= 105 && frame <= 115) {
      for (const sample of audio) latePeak = Math.max(latePeak, Math.abs(sample));
    }
  }
  assert.ok(
    latePeak > 0.1,
    "the production GBC envelope must not truncate the closing BIOS note",
  );
});

test("boots and renders the supplied Tetris cartridge in both console models", (t) => {
  const name = "Tetris (World) (Rev 1).gb";
  if (!fixtures.names.includes(name)) return t.skip("Tetris fixture unavailable");
  const rom = new Uint8Array(fixtures.read(name));
  for (const model of ["dmg", "cgb"]) {
    const gb = new GameBoy(model);
    const header = gb.loadROM(rom);
    assert.equal(header.title, "TETRIS");
    assert.equal(header.checksumValid, true);
    for (let frame = 0; frame < 120; frame += 1) gb.runFrame();
    assert.ok(gb.frameNumber > 100);
    assert.notEqual(gb.pc, 0x100);
    const colors = new Set();
    for (let index = 0; index < gb.framebuffer.length; index += 4) {
      colors.add(`${gb.framebuffer[index]},${gb.framebuffer[index + 1]},${gb.framebuffer[index + 2]}`);
    }
    assert.ok(colors.size >= 2);

    if (model === "dmg") {
      // Exercise the full timed startup, title initialization, audio driver,
      // joypad edge detection, and transition into Tetris's first menu.
      for (let frame = 120; frame < 530; frame += 1) gb.runFrame();
      assert.equal(gb.hram[0x61], 0x07);
      gb.setButton("start", true);
      for (let frame = 0; frame < 3; frame += 1) gb.runFrame();
      gb.setButton("start", false);
      for (let frame = 0; frame < 45; frame += 1) gb.runFrame();
      assert.equal(gb.hram[0x61], 0x0e);
      assert.equal(gb.sp, 0xcfff);
    }
  }
});

test("validates and starts every cartridge in the built-in ROM folder", (t) => {
  if (!fixtures.names.length) return t.skip("No local cartridge fixtures");
  for (const fileName of fixtures.names) {
    const rom = new Uint8Array(fixtures.read(fileName));
    const model = rom[0x143] === 0xc0 ? "cgb" : "dmg";
    const gb = new GameBoy(model);
    const header = gb.loadROM(rom);
    assert.equal(header.logoValid, true, `${fileName}: Nintendo logo`);
    assert.equal(header.checksumValid, true, `${fileName}: header checksum`);
    assert.doesNotMatch(header.mapper, /^Unsupported/, `${fileName}: mapper`);
    gb.runFrame();
    assert.equal(gb.runFrameCalls, 1, `${fileName}: first host run`);
    assert.ok(gb.cycles > 0, `${fileName}: CPU advanced`);
  }
});

test("boots, renders, accepts input, and deterministically restores Super Mario Land", needsFirmware, (t) => {
  const name = "Super Mario Land (World) (Rev 1).gb";
  if (!fixtures.names.includes(name)) return t.skip("Super Mario Land fixture unavailable");
  const rom = new Uint8Array(fixtures.read(name));
  const gb = new GameBoy("dmg");
  gb.setBootROM(getEmbeddedBootROM("dmg"));
  const header = gb.loadROM(rom);
  assert.equal(header.title, "SUPER MARIOLAND");
  assert.equal(header.mapper, "MBC1");
  assert.equal(header.checksumValid, true);
  let titlePeak = 0;
  for (let frame = 0; frame < 370; frame += 1) {
    gb.runFrame();
    const audio = gb.drainAudio();
    if (frame >= 350) {
      for (const sample of audio) titlePeak = Math.max(titlePeak, Math.abs(sample));
    }
  }
  assert.equal(titlePeak, 0, "Mario title should not turn $08 silence into noise");
  gb.setButton("start", true);
  let gameplayPeak = 0;
  for (let frame = 0; frame < 3; frame += 1) {
    gb.runFrame();
    for (const sample of gb.drainAudio()) gameplayPeak = Math.max(gameplayPeak, Math.abs(sample));
  }
  gb.setButton("start", false);
  for (let frame = 0; frame < 30; frame += 1) {
    gb.runFrame();
    for (const sample of gb.drainAudio()) gameplayPeak = Math.max(gameplayPeak, Math.abs(sample));
  }
  assert.ok(gameplayPeak > 0.05, "Mario gameplay should produce tonal APU output");

  const state = gb.exportState();
  for (let frame = 0; frame < 12; frame += 1) gb.runFrame();
  const expected = {
    pc: gb.pc,
    frame: gb.frameNumber,
    framebuffer: createHash("sha256").update(gb.framebuffer).digest("hex"),
  };
  assert.equal(gb.importState(state), true);
  for (let frame = 0; frame < 12; frame += 1) gb.runFrame();
  assert.equal(gb.pc, expected.pc);
  assert.equal(gb.frameNumber, expected.frame);
  assert.equal(createHash("sha256").update(gb.framebuffer).digest("hex"), expected.framebuffer);
});

test("DMG tile addressing can change between the two plane reads and survives a state restore", () => {
  const gb = dmgTransfer(0x81);
  gb.io[0x47] = 0xe4;
  gb.vram[0x1000] = 0xff;
  gb.vram[1] = 0xff;
  gb.rebuildDecodedTiles();
  gb.beginPixelTransfer(0);
  gb.advancePPU(14);
  gb.writeIO(0x40, 0x91);
  const snapshot = gb.exportState();
  for (let run = 0; run < 2; run += 1) {
    if (run) assert.ok(gb.importState(snapshot));
    assert.deepEqual(finishShades(gb, 16), [...Array(8).fill(3), ...Array(8).fill(2)]);
  }
});

test("disabling a window at X=3 resumes the background on a whole tile", () => {
  const gb = dmgTransfer(0xb1);
  gb.io[0x47] = 0xe4;
  gb.io[0x4b] = 10;
  gb.vram[0] = 0x80;
  gb.rebuildDecodedTiles();
  gb.checkWindowTrigger();
  gb.beginPixelTransfer(0);
  gb.advancePPU(25);
  gb.writeIO(0x40, 0x91);
  assert.deepEqual(finishShades(gb, 20).slice(11), [1, 0, 0, 0, 0, 0, 0, 0, 1]);
});

test("persisted slots preserve empty cartridge RAM and mid-scanline writes", () => {
  for (const model of ["dmg", "cgb"]) {
    const gb = new GameBoy(model);
    gb.loadROM(makeRom());
    const state = gb.exportState();
    assert.equal(state.memory.eram.length, 0);
    state.scalars.ppuMode = 3;
    state.scalars.ly = 20;
    state.memory.scanlineWrites = [100, 0x43, 5];
    const serialized = JSON.parse(JSON.stringify(encodeStateValue(state)));
    assert.equal(serialized.memory.eram.__bytes, "");
    assert.equal(gb.importState(decodeStateValue(serialized)), true);
    assert.deepEqual(gb.scanlineWrites, [100, 0x43, 5]);
    // States from before the line log simply have none.
    delete serialized.memory.scanlineWrites;
    assert.equal(gb.importState(decodeStateValue(serialized)), true);
    assert.deepEqual(gb.scanlineWrites, []);
    const broken = gb.exportState();
    broken.scalars.pc = gb.pc ^ 1;
    broken.memory.vram[0] ^= 0xff;
    broken.memory.framebuffer = new Uint8Array(1);
    const original = gb.exportState();
    assert.equal(gb.importState(broken), false);
    assert.equal(gb.pc,original.scalars.pc);
    assert.deepEqual(gb.vram,original.memory.vram);
  }
});

test("HALT batching matches individual machine cycles across hardware events", (t) => {
  t.mock.method(Date, "now", () => 1700000000000);
  for (const [model, doubleSpeed] of [["dmg", false], ["cgb", false], ["cgb", true]]) {
    const rom = makeRom([0x76, 0x18, 0xfd], { cgb: model === "cgb" ? 0x80 : 0 });
    rom[0x40] = rom[0x50] = rom[0x58] = 0xd9; // RETI after VBlank, timer or serial interrupt
    const fast = new GameBoy(model);
    const reference = new GameBoy(model);
    const step = reference.step.bind(reference);
    reference.step = () => step(); // Single-step without a frame budget.
    let longest = 0;
    const haltSpan = fast.haltSpan.bind(fast);
    fast.haltSpan = (budget) => {
      const span = haltSpan(budget);
      longest = Math.max(longest, span);
      return span;
    };
    for (const gb of [fast, reference]) {
      gb.loadROM(rom);
      gb.doubleSpeed = doubleSpeed;
      gb.ime = true;
      gb.ie = gb.iflag = 0;
    }
    function compareFrame(setup) {
      for (const gb of [fast, reference]) {
        setup(gb);
        gb.runFrame();
      }
      assert.deepEqual(fast.drainAudio(), reference.drainAudio());
      assert.deepEqual(fast.exportState(), reference.exportState());
    }
    compareFrame((gb) => gb.write8(0xff26, 0x80));
    assert.ok(longest > 4);
    compareFrame((gb) => gb.write8(0xff46, 0xc0));
    compareFrame((gb) => {
      gb.ie = 4;
      gb.iflag = 0;
      gb.write8(0xff05, 254);
      gb.write8(0xff07, 5);
    });
    compareFrame((gb) => {
      gb.ie = 9;
      gb.iflag = 0;
      gb.write8(0xff02, 0x81);
    });
    compareFrame((gb) => gb.write8(0xff40, 0));
  }
});

test("state import validates the CPU, clock and memory before changing the machine", () => {
  const gb = new GameBoy("dmg");
  gb.loadROM(makeRom());
  const state = gb.exportState();
  state.memory.vram[0] = 0x75;
  const before = gb.exportState();
  for (const invalid of [
    { ppuBusData: -1 }, { ppuTileLow: 256 }, { ppuTileHigh: "255" },
    { pc: 0x10000 }, { pc: -1 }, { sp: 1.5 }, { sp: "0" }, { f: 0x0f },
    ...["a", "f", "b", "c", "d", "e", "h", "l"].map(key => ({ [key]: 256 })),
  ]) {
    assert.equal(gb.importState({ ...state, scalars: { ...state.scalars, ...invalid } }), false);
  }
  assert.equal(gb.importState({ ...state, rtc: { ...state.rtc, days: 512 } }), false);
  assert.equal(gb.importState({ ...state, memory: { ...state.memory, wram: { length: gb.wram.length } } }), false);
  assert.deepEqual(gb.exportState(), before);
  Object.assign(state.scalars, { pc: 0xffff, sp: 0xffff, f: 0xf0, a: 0xff });
  assert.ok(gb.importState(state));
  assert.equal(gb.vram[0], 0x75);
});

test("CGB tile-data switching sees the same previous fetch after a fast line, replay and save", () => {
  const machine = () => {
    const gb = new GameBoy("cgb");
    gb.loadROM(makeRom([], { cgb: 0x80 }));
    return gb;
  };
  const firstRow = (replay, restore) => {
    let gb = machine();
    gb.io[0x40] = 0x81;
    gb.bgPalette.set([255, 127, 31, 0, 224, 3, 0, 0]);
    gb.refreshPackedCgbPalettes();
    gb.vram.fill(255, 0x100e, 0x1010);
    gb.rebuildDecodedTiles();
    while (gb.ly !== 143 || gb.ppuDot !== 112) gb.advancePPU(1);
    // In native colour mode BGP is ignored but the write forces a replay.
    if (replay) gb.writeIO(0x47, gb.io[0x47] ^ 1);
    gb.advancePPU(456 - 112);
    if (restore) {
      const state = decodeStateValue(JSON.parse(JSON.stringify(encodeStateValue(gb.exportState()))));
      gb = machine();
      assert.ok(gb.importState(state));
    }
    gb.advancePPU(4560 + 92);
    gb.writeIO(0x40, 0x91);
    gb.advancePPU(208);
    return gb.framebuffer32.slice(0, 160);
  };
  const expected = firstRow(true, false);
  assert.notEqual(expected[0], expected[8]);
  assert.deepEqual(firstRow(false, false), expected);
  assert.deepEqual(firstRow(true, true), expected);
  assert.deepEqual(firstRow(false, true), expected);
});

test("the CGB fast fetch matches the FIFO at every scroll and window alignment", () => {
  const gb = new GameBoy("cgb");
  gb.loadROM(makeRom([], { cgb: 0x80 }));
  for (let i = 0; i < gb.vram.length; i += 1) gb.vram[i] = (i * 37) ^ (i >> 5) ^ (i >> 9);
  gb.io[0x40] = 0xe1;
  gb.io[0x42] = 251;
  gb.windowTriggered = true;
  gb.ly = 0;
  const data = () => [gb.ppuTileLow, gb.ppuTileHigh, gb.ppuBusData];
  for (const wx of [7, 8, 9, 10, 11, 12, 13, 14, 164, 165, 200]) {
    for (let scx = 248; scx <= 255; scx += 1) {
      gb.io[0x43] = scx;
      gb.io[0x4b] = wx;
      gb.windowLine = 20;
      gb.beginPixelTransfer(0);
      gb.finishPixelTransfer();
      const fast = data();
      gb.replayScanline(true);
      assert.deepEqual(fast, data(), `WX=${wx} SCX=${scx}`);
    }
  }
});

test("later SCX writes still draw but share the settled timing prediction", () => {
  for (const model of ["dmg", "cgb"]) {
    const gb = new GameBoy(model);
    gb.loadROM(makeRom([], { cgb: 0x80 }));
    gb.ly = 0;
    gb.ppuMode = 3;
    gb.oam.set([16, 18, 0, 0]);
    gb.beginPixelTransfer(0);
    const replay = gb.replayScanline.bind(gb);
    let predictions = 0;
    gb.replayScanline = (draw) => {
      if (!draw) predictions += 1;
      return replay(draw);
    };
    for (let dot = 112; dot < 240; dot += 8) {
      gb.ppuDot = dot;
      gb.writeIO(0x43, gb.io[0x43] ^ 7);
      const settled = gb.scrollSettledDot;
      assert.equal(gb.ppuMode3End, replay(false));
      gb.scrollSettledDot = settled;
    }
    assert.equal(gb.scanlineWrites.length, 16 * 3);
    assert.equal(predictions, 1);
  }
});

test("signed CGB background fetches preserve the last object or unsigned byte across lines and saves", () => {
  for (const replay of [true, false]) {
    const gb = new GameBoy("cgb");
    gb.loadROM(makeRom([], { cgb: 0x80 }));
    gb.vram[1] = 0x77;
    gb.vram[0x1001] = 0x22;
    gb.vram[0x31] = 0x55;
    const draw = (lcdc) => {
      gb.ly = 0;
      gb.io[0x40] = lcdc;
      gb.beginPixelTransfer(0);
      if (replay) gb.replayScanline(true);
      else gb.finishPixelTransfer();
    };
    draw(0x91);
    draw(0x81);
    assert.equal(gb.ppuBusData, 0x77);
    assert.equal(gb.ppuTileHigh, 0x22);
    gb.oam.set([16, 36, 3, 0, 16, 18, 0, 0]);
    draw(0x83);
    assert.equal(gb.ppuBusData, 0x55);
    const state = gb.exportState();
    gb.ppuBusData = 0;
    assert.ok(gb.importState(state));
    assert.equal(gb.ppuBusData, 0x55);
    for (const key of ["ppuBusData", "ppuTileHigh", "ppuTileLow"]) delete state.scalars[key];
    assert.ok(gb.importState(state));
    assert.equal(gb.ppuBusData, null);
    assert.equal(gb.ppuTileHigh, 0);
    assert.equal(gb.ppuTileLow, 0);
  }
});

test("uncontended lines keep exact mode 3 timing through scroll, tile, map and window changes", () => {
  for (const model of ["dmg", "cgb"]) {
    const gb = new GameBoy(model);
    gb.loadROM(makeRom([], { cgb: 0x80 }));
    for (let fine = 0; fine < 8; fine += 1) {
      gb.ly = 0;
      gb.io[0x40] = 0x91;
      gb.io[0x43] = fine;
      gb.io[0x4b] = 104;
      gb.windowTriggered = true;
      gb.ppuMode = 3;
      gb.ppuMode3End = gb.calculateMode3End(0);
      gb.beginPixelTransfer(0);
      const replay = GameBoy.prototype.replayScanline.bind(gb);
      const predictions = [];
      gb.replayScanline = (draw) => {
        if (!draw) predictions.push(gb.ppuDot);
        return replay(draw);
      };
      for (const [dot, register, value] of [
        [112, 0x43, fine ^ 7], [120, 0x40, 0x81], [128, 0x40, 0x99],
        [136, 0x40, 0xb9], [144, 0x43, fine], [152, 0x4b, 120],
      ]) {
        gb.ppuDot = dot;
        gb.writeIO(register, value);
        const settled = gb.scrollSettledDot;
        assert.equal(gb.ppuMode3End, replay(false));
        gb.scrollSettledDot = settled;
      }
      assert.deepEqual(predictions, [136, 152]);
    }
  }
});
