// A .sav file is the cartridge RAM. For cartridges with a clock, other
// emulators add ten 32-bit clock registers and the time the save was made.
// Layout: https://bgb.bircd.org/rtcsave.html
const FOOTER_SIZE = 48;
const OLD_FOOTER_SIZE = 44;

function registers({ seconds, minutes, hours, days, halt, carry }) {
  const high = ((days >> 8) & 1) | (halt ? 0x40 : 0) | (carry ? 0x80 : 0);
  return [seconds, minutes, hours, days & 0xff, high];
}

export function encodeSaveFile({ ram, rtc }, latched = null) {
  if (!rtc) return ram;
  const bytes = new Uint8Array(ram.length + FOOTER_SIZE);
  bytes.set(ram);
  const view = new DataView(bytes.buffer, ram.length);
  [...registers(rtc), ...registers(latched ?? rtc)]
    .forEach((value, index) => view.setUint32(index * 4, value, true));
  // A stopped clock keeps its old reference time, so use the present instead.
  const savedAt = rtc.halt ? Date.now() : rtc.last;
  view.setBigUint64(40, BigInt(Math.floor(savedAt / 1000)), true);
  return bytes;
}

// The clock is null when the file has none.
export function decodeSaveFile(bytes) {
  const footer = [FOOTER_SIZE, OLD_FOOTER_SIZE].find((size) => bytes.length % 0x800 === size);
  if (!footer) return { ram: bytes, rtc: null };
  const start = bytes.length - footer;
  const view = new DataView(bytes.buffer, bytes.byteOffset + start, footer);
  const [seconds, minutes, hours, low, high] = [0, 4, 8, 12, 16].map((at) => view.getUint32(at, true));
  const savedAt = 1000 * (footer === FOOTER_SIZE
    ? Number(view.getBigUint64(40, true))
    : view.getUint32(40, true));
  const now = Date.now();
  return {
    ram: bytes.subarray(0, start),
    rtc: {
      seconds: seconds & 0x3f,
      minutes: minutes & 0x3f,
      hours: hours & 0x1f,
      days: (low & 0xff) | ((high & 1) << 8),
      halt: Boolean(high & 0x40),
      carry: Boolean(high & 0x80),
      subsecond: 0,
      last: savedAt > 0 && savedAt < now ? savedAt : now,
    },
  };
}
