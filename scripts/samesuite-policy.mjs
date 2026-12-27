import { existsSync } from "node:fs";
import { basename, extname, join, relative } from "node:path";
import { collectRoms, countResults, describeRom } from "./conformance-source.mjs";

// SameBoy stores CGB boot ROMs in a 0x900-byte image. The browser core also takes a
// compact 0x800 one, but a controlled comparison needs the same input on both sides.
export const CGB_BOOT_BYTES = 0x900;

// The boot ROMs each revision may be measured with, as named by findBootROM().
const EXPECTED_BOOT_SOURCES = {
  cgb0: ["revision:cgb0"],
  cgbA: ["standard:cgbA->cgb"],
  cgbB: ["standard:cgbB->cgb"],
  cgbC: ["standard:cgbC->cgb"],
  cgbD: ["standard:cgbD->cgb"],
  cgbE: ["revision:cgbE", "standard:cgbE->cgb"],
};
export const REVISIONS = Object.keys(EXPECTED_BOOT_SOURCES);

const SUITE_DIRECTORIES = new Set(["apu", "dma", "interrupt", "ppu"]);

const SAME_SUITE_APU_DOCUMENTATION = {
  url: "https://github.com/LIJI32/SameSuite/blob/master/apu/README.md",
  statement: "SameBoy CGB-E is documented as passing every APU case except channel_4_freq_change and channel_1_sweep_restart_2.",
};

const SGB_REASON = "SGB tests require an SGB host";

// The ROMs to run, and the matching ones left out because nothing here is an SGB.
export function selectSameSuiteRoms(root, match) {
  const isSgb = (path) => relative(root, path).toLowerCase().startsWith("sgb/");
  const roms = collectRoms(root).filter((path) => !match || match.test(relative(root, path)));
  const files = roms.filter((path) => !isSgb(path));
  if (!files.length) throw new Error("No matching non-SGB SameSuite ROMs found.");
  return { files, excluded: roms.filter(isSgb) };
}

export function describeExcluded(root, excluded) {
  return {
    policy: { count: excluded.length, reason: SGB_REASON },
    cases: excluded.map((path) => ({ ...describeRom(root, path), status: "unsupported", reason: SGB_REASON })),
  };
}

// Counts the results of each revision's cases.
export function countByRevision(cases) {
  const groups = Map.groupBy(cases, ({ revision }) => revision || "unclassified");
  return Object.fromEntries(Array.from(groups, ([revision, group]) => (
    [revision, { total: group.length, ...countResults(group) }]
  )));
}

// Return the exact hardware profile and the evidence used to select it. A
// caller must not replace the final error with a generic CGB profile.
export function classifySameSuiteRom(path, root) {
  const relativePath = relative(root, path).replaceAll("\\", "/");
  const name = basename(path, extname(path)).toLowerCase();
  if (relativePath.toLowerCase().startsWith("sgb/")) {
    return { excluded: true, reason: "SGB tests require an SGB host." };
  }
  // These family suffixes describe the revisions covered by the ROM's own
  // expected-result table. Pick one representative revision so a matrix has
  // one deterministic case per ROM, and record the family in the rationale.
  if (name.endsWith("-cgb0bc")) {
    return {
      revision: "cgbC",
      revisions: ["cgb0", "cgbB", "cgbC"],
      source: "filename:cgb0BC",
      rationale: "CGB-C and older PCM-glitch family; CGB-C is the canonical representative",
    };
  }
  if (name.endsWith("-cgbde")) {
    return {
      revision: "cgbE",
      revisions: ["cgbD", "cgbE"],
      source: "filename:cgbDE",
      rationale: "CGB-D/E family; CGB-E is the canonical representative",
    };
  }
  if (name.endsWith("-cgb0b")) {
    return {
      revision: "cgbB",
      revisions: ["cgb0", "cgbB"],
      source: "filename:cgb0B",
      rationale: "CGB-B and older revision family; CGB-B is the canonical representative",
    };
  }
  const exactSuffix = ["cgb0", "cgba", "cgbb", "cgbc", "cgbd", "cgbe"]
    .find((suffix) => name.endsWith(`-${suffix}`));
  if (exactSuffix) {
    const revision = exactSuffix === "cgb0" ? "cgb0" : `cgb${exactSuffix.slice(-1).toUpperCase()}`;
    return {
      revision,
      revisions: [revision],
      source: `filename:${exactSuffix}`,
      rationale: "explicit revision suffix",
    };
  }
  if (name.endsWith("-a")) {
    return {
      revision: "cgbA",
      revisions: ["cgbA"],
      source: "filename:A",
      rationale: "explicit CGB-A revision suffix",
    };
  }
  if (/-cgb[0-9a-z]+(?:-|$)/i.test(name) || /-[a-z]$/i.test(name)) {
    throw new Error(`No SameSuite revision policy for ${relativePath}; add an explicit mapping before running.`);
  }
  const rootName = relativePath.split("/")[0].toLowerCase();
  if (SUITE_DIRECTORIES.has(rootName)) {
    return {
      revision: "cgbE",
      revisions: ["cgbE"],
      source: `documented-default:${rootName}`,
      rationale: "SameSuite unsuffixed baseline (CPU-CGB-E)",
    };
  }
  throw new Error(`No SameSuite revision policy for ${relativePath}; add an explicit mapping before running.`);
}

// This is deliberately only an expectation annotation. It never changes a
// measured result. A report can therefore distinguish a documented
// exception from a SameBoy failure that needs investigation.
export function documentedSameBoyExpectation(path, root, revision) {
  const relativePath = relative(root, path).replaceAll("\\", "/");
  if (!relativePath.toLowerCase().startsWith("apu/")) return { status: "not-specified", source: null };
  if (revision !== "cgbE") return { status: "not-specified", source: SAME_SUITE_APU_DOCUMENTATION.url };
  const name = basename(path, extname(path)).toLowerCase();
  if (name === "channel_4_freq_change" || name === "channel_1_sweep_restart_2") {
    return { status: "documented-exception", source: SAME_SUITE_APU_DOCUMENTATION.url };
  }
  return { status: "pass", source: SAME_SUITE_APU_DOCUMENTATION.url };
}

// The boot ROM for one revision in a directory of them, or null.
export function findBootROM(directory, revision) {
  const exact = join(directory, `${revision}_boot.bin`);
  if (["cgb0", "cgbE"].includes(revision) && existsSync(exact)) {
    return { path: exact, source: `revision:${revision}` };
  }
  const standard = join(directory, "cgb_boot.bin");
  if (revision !== "cgb0" && existsSync(standard)) {
    return { path: standard, source: `standard:${revision}->cgb` };
  }
  return null;
}

// A single image (or a post-boot run) is useful for a diagnostic, but it is not
// evidence that each revision got the right boot ROM. Only the directory mapping is.
export function verifyBootPolicy(bootMode, cases) {
  if (bootMode !== "dir") {
    return {
      verified: false,
      reason: "Revision-aware comparisons require --boot-dir; a single image or no-boot run is diagnostic only.",
    };
  }
  if (!cases.length) {
    return { verified: false, reason: "No measured cases have boot evidence." };
  }
  const invalid = cases.filter(({ revision, result, bootSha256, bootSize, bootSource }) => (
    result === "unsupported"
    || !bootSha256
    || bootSize !== CGB_BOOT_BYTES
    || !EXPECTED_BOOT_SOURCES[revision]?.includes(bootSource)
  ));
  return {
    verified: invalid.length === 0,
    reason: invalid.length
      ? `Boot mapping evidence is missing or unexpected for ${invalid.length} measured case(s).`
      : "Revision-aware boot directory mapping verified for every measured case.",
  };
}
