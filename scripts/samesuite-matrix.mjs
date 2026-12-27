/* global console, process */

// SameSuite is a hardware-revision suite, not a single CGB score. Keep the
// classification and execution policy in this file so a result can always be
// reproduced from its report. In particular, an unrecognised suffix becomes a
// recorded policy error; it must never silently become CGB-E.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { GameBoy } from "../app/lib/gameboy.js";
import { getEmbeddedBootROM } from "./firmware.mjs";
import {
  coreSourceSnapshot, countResults, describeRom, gitCommit, romManifestSha256, romSourceSnapshot, sha256,
} from "./conformance-source.mjs";
import {
  CGB_BOOT_BYTES, REVISIONS, classifySameSuiteRom, countByRevision, describeExcluded, findBootROM, selectSameSuiteRoms,
  verifyBootPolicy,
} from "./samesuite-policy.mjs";
import {
  BREAKPOINT_OPCODE, FAIL_REGISTERS, PASS_REGISTERS, registerSignature, signaturesEqual,
} from "./test-protocol.mjs";

const RESULT_CODE_ADDRESS = 0xcffe;
// The public budget is expressed in DMG base-clock T-cycles. The browser
// core exposes this domain as `baseCycles`, so a CGB speed switch cannot give
// one implementation twice as much emulated time as the other.
const DEFAULT_CYCLE_BUDGET = 80_000_000;
const DEFAULT_WALL_CLOCK_MS = 30_000;

function parseArguments(argv) {
  const options = {
    root: null,
    cycles: DEFAULT_CYCLE_BUDGET,
    wallClockMs: DEFAULT_WALL_CLOCK_MS,
    match: null,
    quiet: false,
    boot: null,
    bootPath: null,
    bootDir: null,
    sourceRoot: null,
    reportPath: null,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--help" || argument === "-h") {
      console.log("Usage: node scripts/samesuite-matrix.mjs [options] SUITE_ROOT");
      console.log("  --boot none|embedded|path     Explicit boot policy (required)");
      console.log("  --boot-path PATH              Use one explicitly named boot ROM");
      console.log("  --boot-dir DIR                Use revision-aware CGB boot mapping");
      console.log("  --source-root DIR             Root of the exact GAMEBOY LAB core being measured");
      console.log("  --cycles N                    Per-ROM DMG base-clock T-cycle budget");
      console.log("  --wall-clock-ms N             Per-ROM host safety timeout");
      console.log("  --match REGEXP                Limit the ROM set");
      console.log("  --report PATH                 Write the complete JSON report");
      console.log("  --quiet                       Suppress per-ROM progress lines");
      process.exit(0);
    }
    else if (argument === "--cycles") options.cycles = Number(argv[++index]);
    else if (argument === "--wall-clock-ms") options.wallClockMs = Number(argv[++index]);
    else if (argument === "--match") options.match = new RegExp(argv[++index], "i");
    else if (argument === "--quiet") options.quiet = true;
    else if (argument === "--boot") options.boot = argv[++index];
    else if (argument === "--boot-path") options.bootPath = resolve(argv[++index]);
    else if (argument === "--boot-dir") {
      options.boot = "dir";
      options.bootDir = resolve(argv[++index]);
    }
    else if (argument === "--source-root") options.sourceRoot = resolve(argv[++index]);
    else if (argument === "--report") options.reportPath = resolve(argv[++index]);
    else if (!options.root) options.root = resolve(argument);
    else throw new Error(`Unexpected argument: ${argument}`);
  }
  if (!options.root) throw new Error("Provide the SameSuite root directory.");
  if (!options.boot) throw new Error("Choose an explicit boot policy with --boot or --boot-dir; implicit boot state is not benchmark-safe.");
  if (!Number.isInteger(options.cycles) || options.cycles < 1) {
    throw new Error("--cycles must be a positive integer.");
  }
  if (!Number.isInteger(options.wallClockMs) || options.wallClockMs < 1) {
    throw new Error("--wall-clock-ms must be a positive integer.");
  }
  if (!["none", "embedded", "path", "dir"].includes(options.boot)) {
    throw new Error("--boot must be none, embedded, path, or dir.");
  }
  if (options.boot === "path" && !options.bootPath) throw new Error("--boot path requires --boot-path.");
  if (options.boot !== "path" && options.bootPath) throw new Error("--boot-path is only valid with --boot path.");
  if (options.boot === "dir" && !options.bootDir) throw new Error("--boot dir requires --boot-dir.");
  if (options.boot !== "dir" && options.bootDir) throw new Error("--boot-dir is only valid with --boot dir.");
  return options;
}

function detectResult(emulator) {
  if (emulator.read8(emulator.pc, true) !== BREAKPOINT_OPCODE) return null;
  const registers = registerSignature(emulator);
  const resultCode = emulator.read8(RESULT_CODE_ADDRESS, true);
  if (resultCode === 0x50 && signaturesEqual(registers, PASS_REGISTERS)) return "pass";
  if (resultCode === 0x46 && signaturesEqual(registers, FAIL_REGISTERS)) return "fail";
  return "protocol-error";
}

function bootForRevision(options, revision) {
  if (options.boot === "none") return { bytes: null, path: null, source: "none" };
  if (options.boot === "embedded") {
    if (revision !== "cgbE") {
      return {
        bytes: null,
        path: null,
        source: `invalid:embedded-for-${revision}`,
      };
    }
    const bytes = getEmbeddedBootROM("cgb");
    return { bytes, path: null, source: "embedded:cgb", size: bytes.length };
  }
  const found = options.boot === "path"
    ? { path: options.bootPath, source: "explicit-path" }
    : findBootROM(options.bootDir, revision);
  if (!found) return { bytes: null, path: null, source: `unavailable:${revision}`, size: null };
  if (!existsSync(found.path)) return { bytes: null, ...found, source: `unavailable:${found.source}`, size: null };
  const bytes = new Uint8Array(readFileSync(found.path));
  return bytes.length === CGB_BOOT_BYTES
    ? { bytes, ...found, size: bytes.length }
    : { bytes: null, ...found, source: `invalid-size:${found.source}`, size: bytes.length };
}

function run(path, classification, cycleBudget, wallClockMs, boot) {
  const started = performance.now();
  const rom = new Uint8Array(readFileSync(path));
  let emulator;
  let result = null;
  let timeoutReason = null;
  let steps = 0;
  try {
    emulator = new GameBoy("cgb", { hardwareRevision: classification.revision });
    if (emulator.hardwareRevision !== classification.revision) {
      throw new Error(`Core selected ${emulator.hardwareRevision} instead of requested ${classification.revision}`);
    }
    if (boot) emulator.setBootROM(boot);
    emulator.loadROM(rom);
    while (emulator.baseCycles < cycleBudget) {
      result = detectResult(emulator);
      if (result) break;
      emulator.step();
      steps += 1;
      if ((steps & 0x3ff) === 0
        && performance.now() - started >= wallClockMs) {
        timeoutReason = `Host safety timeout after ${wallClockMs} ms.`;
        result = "timeout";
        break;
      }
    }
  } catch (error) {
    return {
      result: "error",
      error: error instanceof Error ? error.message : String(error),
      cycles: emulator?.cycles ?? 0,
      milliseconds: performance.now() - started,
      registers: emulator ? registerSignature(emulator) : [],
      selectedRevision: emulator?.hardwareRevision ?? null,
      pc: emulator?.pc ?? null,
      opcode: emulator ? emulator.read8(emulator.pc, true) : null,
      resultCode: emulator ? emulator.read8(RESULT_CODE_ADDRESS, true) : null,
      baseCycles: emulator?.baseCycles ?? 0,
      timeoutReason,
    };
  }
  return {
    result: result ?? "timeout",
    cycles: emulator.cycles,
    baseCycles: emulator.baseCycles,
    milliseconds: performance.now() - started,
    registers: registerSignature(emulator),
    selectedRevision: emulator.hardwareRevision,
    pc: emulator.pc,
    opcode: emulator.read8(emulator.pc, true),
    resultCode: emulator.read8(RESULT_CODE_ADDRESS, true),
    serial: emulator.serialOutput || "",
    timeoutReason,
  };
}

function marker(result) {
  return {
    pass: "PASS",
    fail: "FAIL",
    timeout: "TIME",
    crash: "CRASH",
    error: "ERR ",
    unsupported: "SKIP",
    "protocol-error": "PROTO",
  }[result] || "????";
}

const options = parseArguments(process.argv.slice(2));
const coreSource = options.sourceRoot
  ? coreSourceSnapshot(options.sourceRoot)
  : null;
const { files, excluded } = selectSameSuiteRoms(options.root, options.match);

// What a case that never ran has in place of a measurement.
const NOT_RUN = {
  cycles: 0,
  milliseconds: 0,
  registers: [],
  selectedRevision: null,
  pc: null,
  opcode: null,
  resultCode: null,
  baseCycles: 0,
  serial: "",
  timeoutReason: null,
};

const cases = [];
for (const path of files) {
  let classification;
  let boot = { bytes: null, path: null, source: "unresolved" };
  let result;
  try {
    classification = classifySameSuiteRom(path, options.root);
    if (!REVISIONS.includes(classification.revision)) {
      throw new Error(`Invalid revision policy: ${classification.revision}`);
    }
    boot = bootForRevision(options, classification.revision);
    result = boot.bytes
      ? run(path, classification, options.cycles, options.wallClockMs, boot.bytes)
      : {
        result: "unsupported",
        error: boot.source.startsWith("invalid:")
          ? `Boot policy cannot run ${classification.revision}: ${boot.source}. Use --boot-dir for revision-aware comparisons.`
          : `No boot ROM available for ${classification.revision}.`,
        ...NOT_RUN,
        timeoutReason: boot.source.startsWith("invalid:")
          ? "Boot image rejected before execution."
          : null,
      };
  } catch (error) {
    result = {
      result: "error",
      error: error instanceof Error ? error.message : String(error),
      ...NOT_RUN,
    };
    classification ||= {
      revision: null,
      source: "classification-error",
      rationale: "No revision was selected because the filename policy rejected this case.",
    };
  }
  const record = {
    ...describeRom(options.root, path),
    model: "cgb",
    revision: classification.revision,
    revisionCandidates: classification.revisions || (classification.revision ? [classification.revision] : []),
    classification: classification.source,
    rationale: classification.rationale,
    bootSource: boot.source,
    bootPath: boot.path,
    bootSha256: boot.bytes ? sha256(boot.bytes) : null,
    bootSize: boot.size ?? null,
    ...result,
  };
  cases.push(record);
  if (!options.quiet) {
    console.log(`${marker(record.result).padEnd(5)} ${(record.revision || "????").padEnd(4)} ${record.path}`
      + ` · ${(record.cycles / 1_000_000).toFixed(2)} M cycles`);
  }
}

const totals = countResults(cases);
const excludedRoms = describeExcluded(options.root, excluded);
const romSource = romSourceSnapshot(options.root, [...files, ...excluded]);
const selectedRevisionMismatches = cases
  .filter((record) => record.result !== "unsupported"
    && record.selectedRevision !== record.revision)
  .map((record) => ({
    path: record.path,
    requestedRevision: record.revision,
    selectedRevision: record.selectedRevision,
  }));
const bootVerification = verifyBootPolicy(options.boot, cases);
const bootPolicySha256 = Object.fromEntries(REVISIONS.map((revision) => {
  const boot = bootForRevision(options, revision);
  return [revision, boot.bytes ? sha256(boot.bytes) : null];
}));
const report = {
  harness: "samesuite-matrix",
  harnessVersion: 8,
  suite: "SameSuite",
  suiteCommit: gitCommit(options.root),
  coreSource,
  root: options.root,
  romSource,
  romManifestSha256: romManifestSha256(cases),
  policy: {
    model: "cgb",
    boot: options.boot,
    bootSha256: bootPolicySha256,
    bootMapping: options.boot === "dir"
      ? "cgb0 uses cgb0_boot.bin; cgbA-D use cgb_boot.bin; cgbE uses cgbE_boot.bin when present or cgb_boot.bin as recorded fallback"
      : options.boot === "embedded"
        ? "single embedded production CGB image; use --boot-dir for reference comparisons"
        : "single explicit image or no boot",
    cycleBudget: options.cycles,
    cycleUnit: "DMG base-clock T-cycles (4.194304 MHz equivalent)",
    wallClockMs: options.wallClockMs,
    passDetection: "SameSuite base.inc result byte ('P'/'F') plus Fibonacci registers at opcode 0x40; unknown combinations are protocol errors",
    excluded: excludedRoms.policy,
  },
  total: cases.length,
  measured: cases.length - totals.unsupported,
  excluded: excluded.length,
  excludedCases: excludedRoms.cases,
  ...totals,
  passRate: cases.length - totals.unsupported
    ? Number((totals.pass / (cases.length - totals.unsupported) * 100).toFixed(2))
    : 0,
  byRevision: countByRevision(cases),
  selectedRevisionMismatches,
  bootPolicyVerified: selectedRevisionMismatches.length === 0 && bootVerification.verified,
  bootPolicyReason: bootVerification.reason,
  cases,
};
if (options.reportPath) writeFileSync(options.reportPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report));
if (totals.timeout || totals.crash || totals.error || totals.unsupported || totals["protocol-error"]
  || !report.bootPolicyVerified) process.exitCode = 1;
