/* global Buffer */
import assert from "node:assert/strict";
import test from "node:test";
import { GameBoy } from "../app/lib/gameboy.js";
import { EMBEDDED_BIOS_INFO, getEmbeddedBootROM } from "../app/lib/openBios.js";

const LOGO = Uint8Array.from([
  0xce, 0xed, 0x66, 0x66, 0xcc, 0x0d, 0x00, 0x0b, 0x03, 0x73, 0x00, 0x83,
  0x00, 0x0c, 0x00, 0x0d, 0x00, 0x08, 0x11, 0x1f, 0x88, 0x89, 0x00, 0x0e,
  0xdc, 0xcc, 0x6e, 0xe6, 0xdd, 0xdd, 0xd9, 0x99, 0xbb, 0xbb, 0x67, 0x63,
  0x6e, 0x0e, 0xec, 0xcc, 0xdd, 0xdc, 0x99, 0x9f, 0xbb, 0xb9, 0x33, 0x3e,
]);

function makeRom({ title = "TEST", cgb = 0, licensee = 0x01, logo = LOGO, badChecksum = false } = {}) {
  const rom = new Uint8Array(0x8000);
  rom.set([0x18, 0xfe], 0x100);
  rom.set(logo, 0x104);
  rom.set(new TextEncoder().encode(title), 0x134);
  if (cgb) rom[0x143] = cgb;
  rom[0x14b] = licensee;
  let checksum = 0;
  for (let i = 0x134; i <= 0x14c; i += 1) checksum = (checksum - rom[i] - 1) & 0xff;
  rom[0x14d] = checksum ^ Number(badChecksum);
  return rom;
}

function boot(model, rom, { frames = 400, onFrame } = {}) {
  const gb = new GameBoy(model);
  gb.setBootROM(getEmbeddedBootROM(model));
  gb.loadROM(rom);
  for (let frame = 0; gb.bootEnabled && gb.frameNumber < frames; frame = gb.frameNumber) {
    onFrame?.(gb, frame);
    while (gb.bootEnabled && gb.frameNumber === frame) gb.step();
  }
  return gb;
}

const registers = (gb) => [gb.a, gb.f, gb.b, gb.c, gb.d, gb.e, gb.h, gb.l];
const palette = (memory, index) => Array.from({ length: 4 }, (_, color) => {
  const offset = index * 8 + color * 2;
  return (memory[offset] | (memory[offset + 1] << 8)) & 0x7fff;
});

test("carries no copy of the cartridge logo", () => {
  for (const [model, size] of [["dmg", 0x100], ["cgb", 0x900]]) {
    const bytes = getEmbeddedBootROM(model);
    assert.equal(bytes.length, size);
    assert.equal(EMBEDDED_BIOS_INFO[model].size, size);
    const image = Buffer.from(bytes);
    for (let start = 0; start + 6 <= LOGO.length; start += 1) {
      assert.equal(image.includes(LOGO.subarray(start, start + 6)), false, `${model}: logo bytes at ${start}`);
    }
  }
  assert.throws(() => getEmbeddedBootROM("mgb"), /No embedded BIOS/);
});

test("hands over the DMG's documented state on the console's clock", () => {
  const gb = boot("dmg", makeRom());
  assert.equal(gb.bootEnabled, false);
  assert.deepEqual(registers(gb), [0x01, 0xb0, 0x00, 0x13, 0x00, 0xd8, 0x01, 0x4d]);
  assert.equal(gb.pc, 0x100);
  assert.equal(gb.sp, 0xfffe);
  assert.equal(gb.divCounter, 0xabcb);
  assert.equal(gb.baseCycles, 23_440_324);
  const expected = {
    0x05: 0x00, 0x07: 0xf8, 0x0f: 0xe1, 0x10: 0x80, 0x11: 0xbf, 0x12: 0xf3, 0x14: 0xbf,
    0x24: 0x77, 0x25: 0xf3, 0x26: 0xf1, 0x40: 0x91, 0x41: 0x85, 0x42: 0x00, 0x44: 0x00, 0x47: 0xfc,
  };
  for (const [register, value] of Object.entries(expected)) {
    assert.equal(gb.readIO(Number(register)), value, `FF${Number(register).toString(16)}`);
  }
  assert.equal(gb.ie, 0);
});

test("hands over the GBC's documented state for both kinds of game", () => {
  const color = boot("cgb", makeRom({ cgb: 0x80 }));
  assert.deepEqual(registers(color), [0x11, 0x80, 0x00, 0x00, 0xff, 0x56, 0x00, 0x0d]);
  assert.equal(color.baseCycles, 13_053_856);
  assert.deepEqual(palette(color.bgPalette, 7), [0x7fff, 0x7fff, 0x7fff, 0x7fff]);

  // B is the sum of the title when Nintendo licensed the game.
  const mono = boot("cgb", makeRom());
  assert.deepEqual(registers(mono), [0x11, 0x80, 0x40, 0x00, 0x00, 0x08, 0x00, 0x7c]);
  assert.equal(mono.baseCycles, 13_055_868);
  assert.equal(mono.opri, 1);
  const other = boot("cgb", makeRom({ licensee: 0x55 }));
  assert.equal(other.b, 0);

  // Titles that sum to $43 or $58 also get the enlarged logo's tile map.
  const mapped = boot("cgb", makeRom({ title: "X" }));
  assert.deepEqual(registers(mapped).slice(6), [0x99, 0x1a]);
  assert.equal(mapped.vram[0x1904], 1);
  assert.equal(mapped.vram[0x1910], 25);

  for (const gb of [color, mono]) {
    assert.equal(gb.sp, 0xfffe);
    assert.equal(gb.ie, 0);
    assert.equal(gb.wramBank, 1);
    assert.equal(gb.vramBank, 0);
    assert.equal(gb.vram.subarray(0x2000).some(Boolean), false);
    assert.deepEqual(Array.from(gb.io.subarray(0x30, 0x34)), [0x00, 0xff, 0x00, 0xff]);
  }
});

test("draws the logo from the inserted cartridge", () => {
  const logo = LOGO.map((byte) => byte ^ 0xff);
  for (const model of ["dmg", "cgb"]) {
    const gb = boot(model, makeRom({ logo }), { frames: 60 });
    // The first header byte is the top two rows of the first enlarged tile.
    const widen = (nibble) => [...nibble.toString(2).padStart(4, "0")]
      .reduce((row, bit) => row * 4 + Number(bit) * 3, 0);
    assert.equal(gb.vram[0x10], widen(logo[0] >> 4));
    assert.equal(gb.vram[0x14], widen(logo[0] & 0x0f));
  }
});

test("locks up on a bad logo or header checksum", () => {
  const badTop = LOGO.slice();
  badTop[3] ^= 1;
  const badBottom = LOGO.slice();
  badBottom[40] ^= 1;
  for (const model of ["dmg", "cgb"]) {
    assert.equal(boot(model, makeRom({ logo: badTop })).bootEnabled, true, `${model}: logo`);
    assert.equal(boot(model, makeRom({ badChecksum: true })).bootEnabled, true, `${model}: checksum`);
  }
  assert.equal(boot("dmg", makeRom({ logo: badBottom })).bootEnabled, true);
  // The GBC only checks the top half.
  assert.equal(boot("cgb", makeRom({ logo: badBottom })).bootEnabled, false);
});

test("colours DMG games from their title", () => {
  const colours = (title, options) => {
    const gb = boot("cgb", makeRom({ title, ...options }));
    return [palette(gb.objPalette, 0), palette(gb.objPalette, 1), palette(gb.bgPalette, 0)];
  };
  const orange = [0x7fff, 0x03ff, 0x001f, 0x0000];
  const standard = [[0x7fff, 0x421f, 0x1cf2, 0x0000], [0x7fff, 0x421f, 0x1cf2, 0x0000], [0x7fff, 0x1bef, 0x6180, 0x0000]];
  assert.deepEqual(colours("TETRIS"), [orange, orange, orange]);
  assert.deepEqual(colours("TETRIS", { licensee: 0x55 }), standard);
  assert.deepEqual(colours("UNKNOWN GAME"), standard);
  // These two titles share a sum and differ in their fourth letter.
  assert.notDeepEqual(colours("POKEMON BLUE"), standard);
  assert.deepEqual(colours("POKIMON BLUA"), standard);
});

test("lets the player choose a palette and holds the screen for it", () => {
  const press = (at) => boot("cgb", makeRom(), {
    onFrame(gb, frame) {
      if (frame === at) {
        gb.setButton("left", true);
        gb.setButton("b", true);
      }
      if (frame === at + 5) {
        gb.setButton("left", false);
        gb.setButton("b", false);
      }
    },
  });
  const grey = [0x7fff, 0x5294, 0x294a, 0x0000];
  const early = press(20);
  assert.deepEqual(palette(early.bgPalette, 0), grey);
  assert.deepEqual(palette(early.objPalette, 1), grey);
  assert.equal(early.frameNumber, 176);
  const late = press(131);
  assert.deepEqual(palette(late.bgPalette, 0), grey);
  assert.equal(late.frameNumber, 232);
});

test("plays both start-up notes", () => {
  for (const [model, first, second, rom] of [
    ["dmg", 245, 250, makeRom()],
    ["cgb", 82, 86, makeRom({ cgb: 0x80 })],
  ]) {
    const notes = [];
    const gb = new GameBoy(model);
    gb.setBootROM(getEmbeddedBootROM(model));
    gb.loadROM(rom);
    const write = gb.writeIO.bind(gb);
    let low = 0;
    gb.writeIO = (register, value) => {
      if (register === 0x13) low = value;
      if (register === 0x14) notes.push([gb.frameNumber, low, value]);
      return write(register, value);
    };
    while (gb.bootEnabled && gb.frameNumber < 400) gb.step();
    assert.deepEqual(notes, [[first, 0x83, 0x87], [second, 0xc1, 0x87]], model);
  }
});
