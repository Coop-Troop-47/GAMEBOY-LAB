import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { SHELL_PRINTS } from "../app/lib/shellPrints.js";
import { SHELLS } from "../app/lib/shells.js";
import { DEFAULT_BINDINGS, DEFAULT_PREFERENCES, normalizePreferences } from "../app/usePreferences.js";

test("legacy settings migrate independently of versioned theme and scaling defaults", () => {
  const saved = {
    lcdMode: "blend", videoWorkload: "efficient", theme: "dark", integerScaling: true,
    manualScale: 65, keyBindings: { ...DEFAULT_BINDINGS, a: "KeyA" }, hints: true,
  };
  assert.deepEqual(normalizePreferences(saved), {
    ...DEFAULT_PREFERENCES, lcdMode: "response", frameSkip: "one", keyBindings: saved.keyBindings, hints: true,
  });
  const current = normalizePreferences({
    ...saved, frameSkip: "two", themeVersion: 2, scalingDefaultsVersion: 1,
  });
  assert.equal(current.theme, "dark");
  assert.equal(current.integerScaling, true);
  assert.equal(current.manualScale, 65);
  assert.equal(current.frameSkip, "two");
});

test("a first visit starts with the documented defaults", () => {
  const first = normalizePreferences({});
  assert.deepEqual(first, DEFAULT_PREFERENCES);
  assert.deepEqual(
    [first.ghostingEnabled, first.integerScaling, first.manualScale, first.hints, first.pauseOnMenu, first.autoSwitchToGbc],
    [true, false, 90, false, true, true],
  );
});

test("malformed preferences cannot override presets, bindings or slider limits", () => {
  assert.deepEqual(normalizePreferences(null), DEFAULT_PREFERENCES);
  assert.deepEqual(normalizePreferences({
    audioLatency: "constructor", catchUpBudget: "toString", frameSkip: "__proto__",
    ghostStrength: NaN, keyBindings: { a: "KeyY" }, hints: "yes", volume: -5,
    dmgContrastAdjustment: 100, scalingDefaultsVersion: 1, manualScale: 170,
  }), { ...DEFAULT_PREFERENCES, volume: 0, dmgContrastAdjustment: 30, manualScale: 100 });
});

test("each console keeps only a case it was sold in, and every case has its plastic", () => {
  const kept = normalizePreferences({ dmgShell: "red", cgbShell: "teal" });
  assert.deepEqual([kept.dmgShell, kept.cgbShell], ["red", "teal"]);
  const mixed = normalizePreferences({ dmgShell: "teal", cgbShell: "red" });
  assert.deepEqual([mixed.dmgShell, mixed.cgbShell], [SHELLS.dmg[0].id, SHELLS.cgb[0].id]);
  const css = readFileSync(new URL("../app/hardware.css", import.meta.url), "utf8");
  for (const { id } of [...SHELLS.dmg, ...SHELLS.cgb]) {
    assert.match(css, new RegExp(`\\[data-shell="${id}"\\] \\{\\s+--case:`), id);
  }
});

test("every print is on an edition, fits a sideways phone and names nobody's brand", async () => {
  for (const [id, { badge, case: ink, lens = {} }] of Object.entries(SHELL_PRINTS)) {
    assert.ok([...SHELLS.dmg, ...SHELLS.cgb].find((shell) => shell.id === id)?.special, id);
    const art = [ink, ...Object.values(lens)].filter(Boolean);
    assert.ok(art.length, id);
    if (ink || lens.top) assert.match(badge, /^\d+ \d+ \d+ \d+$/, id);
    assert.doesNotMatch(art.join(""), /NaN|undefined|<text|id="/, id);
  }
});

test("every edition with a private name has a joke one for public builds", async (t) => {
  // The public source has no real names to check.
  const { EDITION_NAMES } = await import("../app/lib/editionNames.js").catch(() => ({}));
  if (!EDITION_NAMES) return t.skip("Private names unavailable");
  const labels = [...SHELLS.dmg, ...SHELLS.cgb];
  for (const [id, name] of Object.entries(EDITION_NAMES)) {
    const shell = labels.find((entry) => entry.id === id);
    assert.ok(shell?.label, id);
    assert.ok(!labels.some(({ label }) => label === name), name);
  }
});
