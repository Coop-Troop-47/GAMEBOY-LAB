/* global console, process */
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Assembles firmware/ with RGBDS and writes app/lib/openBios.js. Builds use the
// committed module, so RGBDS is only needed after changing the firmware.
const source = fileURLToPath(new URL("../firmware/", import.meta.url));
const output = fileURLToPath(new URL("../app/lib/openBios.js", import.meta.url));
const SIZES = { dmg: 0x100, cgb: 0x900 };

if (process.argv.includes("--help")) {
  console.log("Usage: node scripts/build-firmware.mjs [--check]");
  console.log("  --check   Fail if app/lib/openBios.js does not match the source");
  console.log("RGBDS 1.0 or newer must be on PATH, or in the folder named by RGBDS.");
  process.exit(0);
}

function run(tool, args) {
  const command = process.env.RGBDS ? join(process.env.RGBDS, tool) : tool;
  const result = spawnSync(command, args, { cwd: source, encoding: "utf8" });
  if (result.error) throw new Error(`Could not run ${command}. Install RGBDS 1.0 or newer.`);
  if (result.status !== 0) throw new Error(`${tool} failed:\n${result.stderr}`);
}

function assemble(model) {
  const folder = mkdtempSync(join(tmpdir(), "gameboy-lab-firmware-"));
  try {
    const object = join(folder, "firmware.o");
    const image = join(folder, "firmware.bin");
    run("rgbasm", ["-Wall", "-Werror", "-o", object, `${model}.asm`]);
    run("rgblink", ["-t", "-p", "0", "-o", image, object]);
    return readFileSync(image).subarray(0, SIZES[model]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const literal = (model) => Buffer.from(assemble(model)).toString("base64")
  .match(/.{1,96}/g)
  .map((line) => `    "${line}",`)
  .join("\n");

const module = `import { base64ToBytes } from "./stateCodec.js";
// GAMEBOY LAB's own start-up firmware, for builds that leave out the console's.
// Generated from firmware/ by scripts/build-firmware.mjs. Do not edit by hand.
// It exports the same names as embeddedBios.js, so a build can swap the two.
const BIOS_BASE64 = {
  dmg: [
${literal("dmg")}
  ].join(""),
  cgb: [
${literal("cgb")}
  ].join(""),
};

const BIOS_BYTES = {
  dmg: base64ToBytes(BIOS_BASE64.dmg),
  cgb: base64ToBytes(BIOS_BASE64.cgb),
};

export const EMBEDDED_BIOS_INFO = Object.freeze({
  dmg: Object.freeze({ size: BIOS_BYTES.dmg.length, revision: "GAMEBOY LAB DMG" }),
  cgb: Object.freeze({ size: BIOS_BYTES.cgb.length, revision: "GAMEBOY LAB GBC" }),
});

export function getEmbeddedBootROM(model) {
  const bios = BIOS_BYTES[model];
  if (!bios) throw new Error(\`No embedded BIOS is available for \${model}.\`);
  return bios.slice();
}
`;

if (process.argv.includes("--check")) {
  if (readFileSync(output, "utf8") !== module) {
    console.error("app/lib/openBios.js is out of date. Run npm run build:firmware.");
    process.exit(1);
  }
  console.log("app/lib/openBios.js matches firmware/.");
} else {
  writeFileSync(output, module);
  console.log(`Wrote ${output}`);
}
