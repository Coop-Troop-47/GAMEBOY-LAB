import { useEffect, useLayoutEffect } from "react";
import { jointAt, playAlong, playSound, prepareDeskSounds, runnerNote, setDeskVolume } from "./lib/deskSounds";

// These make their own sounds, or move something that does.
const QUIET = [
  ".control-button", ".tray-handle", ".drawer-backdrop", ".idle-open", ".cartridge-hover-target",
  "[data-library-id]", '[data-requires-hold="true"]',
].join(", ");
// The panels on the right run lighter than the library tray, which tray.js sounds.
const PANEL = { note: 3, loudness: 0.7 };
const NOTCH_GAP = 35;

const SLIDE_STEPS = 32;

// Read a movement's curve without disturbing it: how fast it travels at each
// step, how far it has come, and when and how hard it reaches the end.
function readSlide(easing) {
  const probe = new window.Animation(new window.KeyframeEffect(null, null, { duration: SLIDE_STEPS, easing, fill: "both" }));
  probe.pause();
  const travelled = Array.from({ length: SLIDE_STEPS + 1 }, (_, step) => {
    probe.currentTime = step;
    return probe.effect.getComputedTiming().progress;
  });
  const speeds = travelled.map((distance, step) => Math.abs(distance - (travelled[step - 1] ?? 0)));
  const fastest = Math.max(...speeds);
  const arrival = travelled.findIndex((distance) => distance > 0.99);
  return {
    // Square roots keep the slow end of the movement loud enough to follow.
    levels: speeds.map((speed) => Math.sqrt(speed / fastest)),
    travelled,
    arrival: arrival / SLIDE_STEPS,
    knock: Math.max(0.55, speeds[arrival] / fastest),
  };
}

// Sounds for the whole desk that follow the page's own events. Anything with a
// particular moment of impact calls deskSounds.js from its own animation.
export function useDeskSounds({ enabled, volume }) {
  useLayoutEffect(() => setDeskVolume(enabled ? volume / 100 : 0), [enabled, volume]);

  useEffect(() => {
    prepareDeskSounds();
    const controller = new window.AbortController();
    const on = (name, handler) => window.addEventListener(name, handler, { signal: controller.signal });

    // Clicks blocked by a moving cartridge never get this far.
    on("click", ({ target }) => {
      const button = target.closest?.("button, summary, select");
      if (!button || button.closest(QUIET)) return;
      const toggle = button.matches(".preference-toggle, .sound-button");
      // React has already applied the change, so this is the new position.
      const isOn = button.matches(".sound-button") ? button.getAttribute("aria-label") === "Mute" : button.getAttribute("aria-pressed") === "true";
      playSound(toggle ? isOn ? "switchOn" : "switchOff" : "key", { at: button });
    });

    let lastNotch = 0;
    on("input", (event) => {
      if (event.target.type !== "range" || event.timeStamp - lastNotch < NOTCH_GAP) return;
      lastNotch = event.timeStamp;
      const { value, min, max } = event.target;
      // The ratchet tightens towards the top.
      playSound("notch", { at: event.target, note: (value - min) / (max - min) * 5 });
    });

    // Follow the drawers themselves, so a snap back or a new speed still fits.
    const sliding = new Map();
    const quiet = (drawer) => {
      sliding.get(drawer)?.forEach((stop) => stop());
      sliding.delete(drawer);
    };
    const drawerIn = ({ target, propertyName }) =>
      propertyName === "transform" && target.matches?.(".control-deck") ? target : null;
    on("transitionstart", (event) => {
      const drawer = drawerIn(event);
      const slide = drawer?.getAnimations().find((animation) => animation.transitionProperty === "transform");
      if (!slide) return;
      quiet(drawer);
      const { note, loudness } = PANEL;
      const { duration, easing } = slide.effect.getTiming();
      const { levels, travelled, arrival, knock } = readSlide(easing);
      const steps = levels.map((level) => [level, note + runnerNote(level)]);
      const joints = levels.map((_, i) => i).filter((i) => i && i < arrival * SLIDE_STEPS && jointAt(travelled[i]) !== jointAt(travelled[i - 1]));
      sliding.set(drawer, [
        playAlong("rail", steps, duration, { at: drawer, loudness }),
        ...joints.map((i) => playSound("tick", { at: drawer, delay: i / SLIDE_STEPS * duration, note, loudness: loudness * levels[i] })),
        playSound("stop", { at: drawer, delay: arrival * duration, note, loudness: loudness * knock }),
      ]);
    });
    on("transitionend", (event) => sliding.delete(drawerIn(event)));
    // Turned round part way, so it never reaches the stop.
    on("transitioncancel", (event) => quiet(drawerIn(event)));
    return () => controller.abort();
  }, []);
}
