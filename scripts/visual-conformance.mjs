/* global Buffer, console, process */

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { GameBoy } from "../app/lib/gameboy.js";
import { compareStructure, decodeReference } from "./reference-image.mjs";
import { BREAKPOINT_OPCODE } from "./test-protocol.mjs";

function parseArguments(argv) {
  const options = {
    breakpoint: false,
    cycleBudget: 60_000_000,
    exact: false,
    frames: 30,
    model: null,
    output: null,
    reference: null,
    rom: null,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--breakpoint") options.breakpoint = true;
    else if (argument === "--cycles") options.cycleBudget = Number(argv[++index]);
    else if (argument === "--exact") options.exact = true;
    else if (argument === "--frames") options.frames = Number(argv[++index]);
    else if (argument === "--model") options.model = argv[++index];
    else if (argument === "--output") options.output = resolve(argv[++index]);
    else if (argument === "--reference") options.reference = resolve(argv[++index]);
    else if (argument === "--rom") options.rom = resolve(argv[++index]);
    else throw new Error(`Unexpected argument: ${argument}`);
  }
  if (!options.rom || !options.reference) {
    throw new Error("Provide --rom and --reference paths.");
  }
  if (options.model !== "dmg" && options.model !== "cgb") {
    throw new Error("--model must be dmg or cgb.");
  }
  if (!Number.isInteger(options.frames) || options.frames < 1) {
    throw new Error("--frames must be a positive integer.");
  }
  if (!Number.isInteger(options.cycleBudget) || options.cycleBudget < 1) {
    throw new Error("--cycles must be a positive integer.");
  }
  return options;
}

function encodeFramebuffer(path, framebuffer) {
  const result = spawnSync("ffmpeg", [
    "-v", "error",
    "-f", "rawvideo",
    "-pix_fmt", "rgba",
    "-s", "160x144",
    "-i", "-",
    "-frames:v", "1",
    "-y",
    path,
  ], {
    input: Buffer.from(
      framebuffer.buffer,
      framebuffer.byteOffset,
      framebuffer.byteLength,
    ),
  });
  if (result.status !== 0) {
    throw new Error(result.stderr.toString() || "ffmpeg could not encode the framebuffer.");
  }
}

function compareExact(actual, expected) {
  let mismatched = 0;
  for (let offset = 0; offset < actual.length; offset += 4) {
    if (
      actual[offset] !== expected[offset]
      || actual[offset + 1] !== expected[offset + 1]
      || actual[offset + 2] !== expected[offset + 2]
    ) mismatched += 1;
  }
  return {
    mismatched,
    pixels: actual.length / 4,
  };
}

function compareFrame(actual, expected, exact) {
  return exact
    ? compareExact(actual, expected)
    : compareStructure(actual, expected);
}

const options = parseArguments(process.argv.slice(2));
const emulator = new GameBoy(options.model);
emulator.loadROM(new Uint8Array(readFileSync(options.rom)));
const reference = decodeReference(options.reference);
let best = null;
if (options.breakpoint) {
  let instructions = 0;
  while (emulator.baseCycles < options.cycleBudget) {
    if (instructions > 0 && emulator.read8(emulator.pc, true) === BREAKPOINT_OPCODE) break;
    emulator.step();
    instructions += 1;
  }
  const comparison = compareFrame(emulator.framebuffer, reference, options.exact);
  best = {
    breakpoint: emulator.read8(emulator.pc, true) === BREAKPOINT_OPCODE,
    cycles: emulator.cycles,
    baseCycles: emulator.baseCycles,
    instructions,
    ...comparison,
  };
} else {
  for (let frame = 1; frame <= options.frames; frame += 1) {
    emulator.runFrame();
    const comparison = compareFrame(emulator.framebuffer, reference, options.exact);
    if (!best || comparison.mismatched < best.mismatched) {
      best = { frame, ...comparison };
    }
    if (comparison.mismatched === 0) break;
  }
}
if (options.output) encodeFramebuffer(options.output, emulator.framebuffer);
console.log(JSON.stringify({
  model: options.model,
  comparison: options.exact ? "exact-rgb" : "color-structure",
  rom: options.rom,
  reference: options.reference,
  output: options.output,
  ...best,
  matchPercent: Number(((best.pixels - best.mismatched) / best.pixels * 100).toFixed(4)),
  pass: best.mismatched === 0,
}, null, 2));
if (best.mismatched !== 0 || (options.breakpoint && !best.breakpoint)) process.exitCode = 1;
