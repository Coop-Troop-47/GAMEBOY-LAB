import { useEffect, useMemo, useRef, useState } from "react";
import { CGB_COMPATIBILITY_PALETTES } from "./lib/gameboy.js";
import { AUDIO_LATENCY_PRESETS, CATCH_UP_BUDGETS, FRAME_SKIP_PRESETS } from "./lib/presets.js";
import { SHELLS } from "./lib/shells.js";

const STORAGE_KEY = "gbc-lab-preferences";
const THEME_VERSION = 2;
const SCALING_DEFAULTS_VERSION = 1;
const GHOST_DEFAULTS_VERSION = 1;
// Each console's own ghosting, used until a strength is chosen.
const GHOST_DEFAULTS = { dmg: 70, cgb: 42 };
export const ghostStrengthFor = (chosen, model) => chosen ?? GHOST_DEFAULTS[model];
export const DMG_CONTRAST_ADJUSTMENT_LIMIT = 30;
export const DEFAULT_BINDINGS = {
  right: "ArrowRight",
  left: "ArrowLeft",
  up: "ArrowUp",
  down: "ArrowDown",
  a: "KeyX",
  b: "KeyZ",
  start: "Enter",
  select: "ShiftLeft",
};

export const BINDING_ORDER = ["up", "down", "left", "right", "a", "b", "select", "start"];

const ALTERNATE_KEYS = {
  up: "KeyW", left: "KeyA", down: "KeyS", right: "KeyD", a: "KeyK", b: "KeyJ", select: "ShiftRight",
};

// A deliberate rebind wins over a secondary key, including the other Shift.
export function alternateKey(bindings, button) {
  const code = ALTERNATE_KEYS[button];
  return code && bindings[button] === DEFAULT_BINDINGS[button] && !Object.values(bindings).includes(code)
    ? code : null;
}

// The console's smallest and largest size, in percent of the desk.
export const SCALE_LIMITS = [55, 100];

export const DEFAULT_PREFERENCES = {
  theme: "system",
  hints: false,
  surface: "grid",
  dmgShell: "grey",
  cgbShell: "grape",
  viewMode: "console",
  touchControls: true,
  libraryView: "tabletop",
  librarySort: "recent",
  compatibilityPalette: "auto",
  autoSwitchToGbc: true,
  lcdMode: "response",
  ghostingEnabled: true,
  ghostStrength: null,
  dmgContrastAdjustment: 0,
  muted: false,
  volume: 70,
  deskSounds: true,
  deskVolume: 60,
  buttonSounds: false,
  keyBindings: DEFAULT_BINDINGS,
  pauseOnMenu: true,
  integerScaling: false,
  manualScale: 90,
  backgroundPause: true,
  offerResume: true,
  cgbColorCorrection: true,
  audioFilter: true,
  audioLatency: "balanced",
  catchUpBudget: "balanced",
  frameSkip: "off",
  showTechnicalReadout: false,
};

const choices = {
  theme: ["system", "dark", "light"],
  surface: ["grid", "plain", "wood"],
  dmgShell: SHELLS.dmg.map(({ id }) => id),
  cgbShell: SHELLS.cgb.map(({ id }) => id),
  viewMode: ["console", "screen"],
  libraryView: ["detail", "tabletop"],
  librarySort: ["alphabetic", "recent", "size"],
  compatibilityPalette: CGB_COMPATIBILITY_PALETTES.map(({ id }) => id),
  lcdMode: ["sharp", "response"],
  audioLatency: Object.keys(AUDIO_LATENCY_PRESETS),
  catchUpBudget: Object.keys(CATCH_UP_BUDGETS),
  frameSkip: Object.keys(FRAME_SKIP_PRESETS),
};
const limits = {
  ghostStrength: [8, 72],
  dmgContrastAdjustment: [-DMG_CONTRAST_ADJUSTMENT_LIMIT, DMG_CONTRAST_ADJUSTMENT_LIMIT],
  volume: [0, 100],
  deskVolume: [0, 100],
  manualScale: SCALE_LIMITS,
};

export function normalizePreferences(saved) {
  const prefs = { ...DEFAULT_PREFERENCES };
  if (!saved || typeof saved !== "object") return prefs;
  if (saved.videoWorkload === "efficient") prefs.frameSkip = "one";
  for (const key of Object.keys(prefs)) {
    if (key === "theme" && saved.themeVersion !== THEME_VERSION) continue;
    if (
      (key === "integerScaling" || key === "manualScale") &&
      saved.scalingDefaultsVersion !== SCALING_DEFAULTS_VERSION
    )
      continue;
    // Older saves wrote the shared default of 42 whether or not it was chosen.
    if (key === "ghostStrength" && saved.ghostDefaultsVersion !== GHOST_DEFAULTS_VERSION && saved[key] === 42)
      continue;
    const value = saved[key];
    if (typeof prefs[key] === "boolean") {
      if (typeof value === "boolean") prefs[key] = value;
    } else if (choices[key]?.includes(value)) {
      prefs[key] = value;
    } else if (limits[key] && Number.isFinite(value)) {
      const [min, max] = limits[key];
      prefs[key] = Math.max(min, Math.min(max, value));
    } else if (
      key === "keyBindings" &&
      value &&
      BINDING_ORDER.every((button) => typeof value[button] === "string")
    ) {
      prefs.keyBindings = Object.fromEntries(BINDING_ORDER.map((button) => [button, value[button]]));
    }
  }
  return prefs;
}

function readPreferences() {
  try {
    return normalizePreferences(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function usePreferences() {
  const [preferences, setPreferences] = useState(readPreferences);
  const lastWritten = useRef(preferences);
  // Stable callbacks keep the memoized library independent of unrelated settings.
  const setters = useMemo(
    () =>
      Object.fromEntries(
        Object.keys(DEFAULT_PREFERENCES).map((key) => [
          key,
          (update) =>
            setPreferences((current) => {
              const next = typeof update === "function" ? update(current[key]) : update;
              return Object.is(next, current[key]) ? current : { ...current, [key]: next };
            }),
        ]),
      ),
    [],
  );
  useEffect(() => {
    if (lastWritten.current === preferences) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          ...preferences,
          themeVersion: THEME_VERSION,
          scalingDefaultsVersion: SCALING_DEFAULTS_VERSION,
          ghostDefaultsVersion: GHOST_DEFAULTS_VERSION,
        }),
      );
      lastWritten.current = preferences;
    } catch {
      // Preferences still work for this session when storage is disabled.
    }
  }, [preferences]);
  return [preferences, setters];
}
