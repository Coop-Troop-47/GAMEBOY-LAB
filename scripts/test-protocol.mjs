import { basename, extname } from "node:path";

// Mooneye and SameSuite ROMs stop at `ld b,b` with their result in the registers.
export const BREAKPOINT_OPCODE = 0x40;
export const PASS_REGISTERS = [3, 5, 8, 13, 21, 34];
export const FAIL_REGISTERS = [0x42, 0x42, 0x42, 0x42, 0x42, 0x42];

export function registerSignature(emulator) {
  return [emulator.b, emulator.c, emulator.d, emulator.e, emulator.h, emulator.l];
}

export function signaturesEqual(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

// The console a Mooneye ROM is for, from its filename. Null for the ones made for
// the Super Game Boy and Game Boy Advance.
export function modelForMooneye(path) {
  const name = basename(path, extname(path));
  if (/(?:^|[-_])(?:C|cgb(?:0|A|B|C|D|E|ABCDE)?)$/i.test(name)) return "cgb";
  if (/(?:^|[-_])(?:A|agb|ags)$/i.test(name)) return null;
  if (/(?:^|[-_])S(?:$|[-_])/i.test(name) || /sgb/i.test(name)) return null;
  return "dmg";
}
