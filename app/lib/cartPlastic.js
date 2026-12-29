import { cartridgeHasBattery } from "./gameboy.js";

// The colour of the plastic a game came in, read from its own header. Looks only:
// which machine runs it is decided elsewhere.
const PINK = /^KTN/;

export function cartPlastic(bytes) {
  const header = String.fromCharCode(...bytes.slice(0x134, 0x143));
  // Color games keep a four letter code after the title.
  const code = String.fromCharCode(...bytes.slice(0x13f, 0x143));
  const japanese = bytes[0x14a] === 0;
  if (header.startsWith("PM_CRYSTAL")) return "crystal";
  if (header.startsWith("POKEMON_GLD")) return japanese ? "navy" : "gold";
  if (header.startsWith("POKEMON_SLV")) return japanese ? "slate" : "silver";
  if (!japanese) {
    if (header.startsWith("POKEMON YEL")) return "yellow";
    if (header.startsWith("POKEMON RED")) return "red";
    if (header.startsWith("POKEMON BLUE")) return "blue";
    if (/^(DONKEYKONGLAND|DONKEY KONG LAN|DKL)/.test(header)) return "banana";
  }
  const color = bytes[0x143] & 0x80;
  // Through clear plastic you can also see whether it has a battery. The tilt
  // sensor chip (0x22) saves without one.
  const cell = cartridgeHasBattery(bytes[0x147]) && bytes[0x147] !== 0x22;
  if (bytes[0x143] === 0xc0) return PINK.test(code) ? "pink" : cell ? "clear" : "clear-plain";
  return color ? "black" : "grey";
}

// Before a game's header has been read, all that is known is which machine it is for.
export const plainPlastic = (kind) => (kind === "gbc" ? "black" : "grey");

// The colour alone, without what else is known of the cartridge.
export const toneOf = (plastic) => plastic.replace("-plain", "");
export const seeThrough = (plastic) => ["clear", "crystal", "pink"].includes(toneOf(plastic));
// A Color-only cartridge wears its label a little lower, under the thicker lid.
export const labelDrop = (plastic) => (seeThrough(plastic) ? 16 : 0);
// Which of the two boards shows through.
export const hasCell = (plastic) => plastic === "clear" || plastic === "crystal";

export const sparkles = (plastic) => plastic === "silver" || plastic === "crystal" || plastic === "slate" || plastic === "gold";
