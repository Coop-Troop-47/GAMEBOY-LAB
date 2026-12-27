/* global Buffer, process */

import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import {
  classifySameSuiteRom,
  documentedSameBoyExpectation,
} from "../scripts/samesuite-policy.mjs";

const root = "/tmp/samesuite";

// Runs a matrix script over a suite of one blank ROM and returns its report. `runner`
// is the shell script that stands in for the SameBoy adapter.
function runMatrix(t, { rom = "smoke.gb", boot = Buffer.alloc(0x900), singleBoot = false, runner, args = [] } = {}) {
  const suite = mkdtempSync(join(tmpdir(), "gameboy-lab-samesuite-"));
  t.after(() => rmSync(suite, { recursive: true, force: true }));
  mkdirSync(join(suite, "apu"));
  mkdirSync(join(suite, "boot"));
  writeFileSync(join(suite, "apu", rom), Buffer.alloc(0x8000));
  const bootPath = join(suite, "boot", "cgb_boot.bin");
  writeFileSync(bootPath, boot);
  const reportPath = join(suite, "report.json");
  if (runner) {
    const runnerPath = join(suite, "runner.sh");
    writeFileSync(runnerPath, `#!/bin/sh\n${runner}\n`);
    chmodSync(runnerPath, 0o755);
    args = ["--runner", runnerPath, ...args];
  }
  const result = spawnSync(process.execPath, [
    `scripts/${runner ? "sameboy" : "samesuite"}-matrix.mjs`,
    ...(singleBoot ? ["--boot", "path", "--boot-path", bootPath] : ["--boot-dir", join(suite, "boot")]),
    "--report", reportPath,
    "--quiet",
    ...args,
    suite,
  ], { encoding: "utf8" });
  assert.notEqual(result.status, 0);
  return JSON.parse(readFileSync(reportPath, "utf8"));
}

const adapter = (report, exit = 0) => `printf '%s\\n' '${JSON.stringify(report)}'\nexit ${exit}`;
const PASSED = { result: "pass", model: "cgb", requestedRevision: "cgbE", selectedRevision: "cgbE" };

test("SameSuite policy records explicit revision families", () => {
  assert.equal(classifySameSuiteRom(`${root}/apu/channel_3_extra-cgbB.gb`, root).revision, "cgbB");
  assert.deepEqual(
    classifySameSuiteRom(`${root}/apu/channel_1_freq_change_timing-cgb0BC.gb`, root).revisions,
    ["cgb0", "cgbB", "cgbC"],
  );
  assert.deepEqual(
    classifySameSuiteRom(`${root}/apu/channel_1_freq_change_timing-cgbDE.gb`, root).revisions,
    ["cgbD", "cgbE"],
  );
  assert.equal(classifySameSuiteRom(`${root}/apu/channel_1_freq_change_timing-A.gb`, root).revision, "cgbA");
  assert.equal(classifySameSuiteRom(`${root}/apu/channel_1_freq_change_timing-cgb0BC.gb`, root).revision, "cgbC");
  assert.equal(classifySameSuiteRom(`${root}/apu/channel_1_freq_change_timing-cgbDE.gb`, root).revision, "cgbE");
  assert.equal(classifySameSuiteRom(`${root}/apu/channel_3_extra-cgb0.gb`, root).revision, "cgb0");
});

test("revision matrix rejects a compact or truncated directory boot image", (t) => {
  const report = runMatrix(t, { boot: Buffer.alloc(0x800) });
  assert.equal(report.unsupported, 1);
  assert.equal(report.bootPolicyVerified, false);
  assert.match(report.cases[0].bootSource, /invalid-size/i);
});

test("LAB matrix classifies its host safety stop as a timeout", (t) => {
  const report = runMatrix(t, { args: ["--cycles", "80000000", "--wall-clock-ms", "1"] });
  assert.equal(report.timeout, 1);
  assert.equal(report.cases[0].result, "timeout");
  assert.match(report.cases[0].timeoutReason, /host safety/i);
});

test("unsuffixed ROMs use only the documented suite baseline", () => {
  const classification = classifySameSuiteRom(`${root}/ppu/blocking_bgpi_increase.gb`, root);
  assert.equal(classification.revision, "cgbE");
  assert.equal(classification.source, "documented-default:ppu");
});

test("unknown roots and suffixes fail closed", () => {
  assert.throws(
    () => classifySameSuiteRom(`${root}/misc/new_hardware_test-cgbF.gb`, root),
    /No SameSuite revision policy/,
  );
  assert.throws(
    () => classifySameSuiteRom(`${root}/apu/new_hardware_test-cgbF.gb`, root),
    /No SameSuite revision policy/,
  );
  assert.throws(
    () => classifySameSuiteRom(`${root}/apu/new_hardware_test-cgb0BC-extra.gb`, root),
    /No SameSuite revision policy/,
  );
});

test("SGB cases are explicitly excluded, never classified as CGB", () => {
  const classification = classifySameSuiteRom(`${root}/SGB/command.gb`, root);
  assert.equal(classification.excluded, true);
  assert.equal(classification.revision, undefined);
});

test("documentation annotations do not alter measured outcomes", () => {
  assert.equal(
    documentedSameBoyExpectation(`${root}/apu/channel_4_freq_change.gb`, root, "cgbE").status,
    "documented-exception",
  );
  assert.equal(
    documentedSameBoyExpectation(`${root}/apu/channel_1_stop_div.gb`, root, "cgbE").status,
    "pass",
  );
  assert.equal(
    documentedSameBoyExpectation(`${root}/dma/hdma_mode0.gb`, root, "cgbE").status,
    "not-specified",
  );
});

test("CLI refuses an implicit boot policy", () => {
  const result = spawnSync(process.execPath, ["scripts/samesuite-matrix.mjs", "/tmp"], {
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /explicit boot policy/i);
});

test("unknown revision policy is recorded as an error, never measured as CGB-E", (t) => {
  const report = runMatrix(t, { rom: "new_case-cgbF.gb" });
  assert.equal(report.error, 1);
  assert.equal(report.cases[0].revision, null);
  assert.equal(report.cases[0].result, "error");
});

test("SameBoy adapter exit status must agree with its JSON result", (t) => {
  const report = runMatrix(t, { runner: adapter(PASSED, 9) });
  assert.equal(report.error, 1);
  assert.equal(report.cases[0].result, "error");
  assert.match(report.cases[0].error, /expected 0/i);
});

test("SameBoy matrix refuses a single unverified boot image as a revision score", (t) => {
  const report = runMatrix(t, { runner: adapter(PASSED), boot: Buffer.from([0]), singleBoot: true });
  assert.equal(report.cases[0].result, "unsupported");
  assert.equal(report.bootPolicyVerified, false);
  assert.match(report.bootPolicyReason, /--boot-dir/i);
});

test("SameBoy matrix refuses an invalid explicit boot image instead of running post-boot", (t) => {
  const report = runMatrix(t, { runner: adapter(PASSED), boot: Buffer.alloc(0x800), singleBoot: true });
  assert.equal(report.unsupported, 1);
  assert.equal(report.cases[0].result, "unsupported");
  assert.match(report.cases[0].error, /invalid-size/i);
});

test("SameBoy matrix requires the adapter to prove its selected model and revision", (t) => {
  const report = runMatrix(t, { runner: adapter({ result: "pass" }) });
  assert.equal(report.error, 1);
  assert.equal(report.cases[0].result, "error");
  assert.match(report.cases[0].error, /selected model and revision/i);
});

test("SameBoy matrix rejects an adapter that was asked for a different revision", (t) => {
  const report = runMatrix(t, { runner: adapter({ ...PASSED, requestedRevision: "cgbA" }) });
  assert.equal(report.error, 1);
  assert.match(report.cases[0].error, /requested cgbA/i);
});

test("SameBoy wall-clock termination is classified as a timeout", (t) => {
  const report = runMatrix(t, { runner: "sleep 1", args: ["--wall-clock-ms", "20"] });
  assert.equal(report.timeout, 1);
  assert.equal(report.cases[0].result, "timeout");
});
