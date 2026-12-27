import { existsSync } from "node:fs";

// The public source leaves out the consoles' firmware. Conformance results need
// the real one, so scripts never fall back to our own.
const firmware = new URL("../app/lib/embeddedBios.js", import.meta.url);
export const hasFirmware = existsSync(firmware);

const { EMBEDDED_BIOS_INFO = {}, getEmbeddedBootROM = missingFirmware } =
  hasFirmware ? await import(firmware.href) : {};

function missingFirmware(model) {
  throw new Error(`This copy has no ${model} console firmware. Supply a boot ROM file, or run without one.`);
}

export { EMBEDDED_BIOS_INFO, getEmbeddedBootROM };
