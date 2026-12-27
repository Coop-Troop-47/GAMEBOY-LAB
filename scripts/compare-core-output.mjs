/* global console, process */

import { openCartridges, readCartridge } from "./cartridges.mjs";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { importCore } from "./import-core.mjs";

const { values, positionals } = parseArgs({
  options: { "baseline-ref": { type: "string" }, frames: { type: "string", default: "300" } },
  allowPositionals: true,
});
const frames = Number(values.frames);
if (!values["baseline-ref"] || !Number.isSafeInteger(frames) || frames < 1) {
  throw new Error("Usage: npm run compare:core -- --baseline-ref REF [--frames N] [ROM ...]");
}
const library = positionals.length ? null : openCartridges();
const files = library ? library.names : positionals;
if (!files.length) throw new Error("No cartridges to compare.");
const { GameBoy: Baseline } = await importCore(values["baseline-ref"]);
const { GameBoy: Current } = await importCore();

// Give both RTCs the same time regardless of how fast the host runs.
let now;
const realNow = Date.now;
function compare(file) {
  now = 1777500000000;
  const bytes = library ? library.read(file) : readCartridge(file);
  const model = bytes[0x143] & 0x80 ? "cgb" : "dmg";
  const baseline = new Baseline(model);
  const current = new Current(model);
  for (const core of [baseline, current]) core.loadROM(new Uint8Array(bytes));
  for (let frame = 0; frame < frames; frame++) {
    now += 17;
    for (const core of [baseline, current]) {
      core.setButton(frame % 48 < 24 ? "start" : "a", frame % 24 < 3);
      core.runFrame();
    }
    const issue = (field) => `${file}, frame ${frame + 1} differs in ${field}`;
    if (baseline.cycles !== current.cycles) return issue("cycle count");
    if (baseline.pc !== current.pc) return issue("program counter");
    if (!isDeepStrictEqual(baseline.framebuffer, current.framebuffer)) return issue("framebuffer");
    if (!isDeepStrictEqual(baseline.drainAudio(), current.drainAudio())) return issue("audio");
    if ((frame + 1) % 60 === 0 || frame + 1 === frames) {
      if (!isDeepStrictEqual(baseline.exportState(), current.exportState())) return issue("save state");
    }
  }
}

let mismatches = 0;
try {
  Date.now = () => now;
  for (const file of files) {
    const mismatch = compare(file);
    if (mismatch) {
      console.error(mismatch);
      mismatches++;
    }
  }
} finally {
  Date.now = realNow;
}
console.log(
  `${files.length - mismatches}/${files.length} cartridges matched for ${frames} frames each.`,
);
if (mismatches) process.exitCode = 1;
