import { holdSound, jointAt, playSound, runnerNote } from "./deskSounds";
import { createMover, SPRINGS } from "./mover";

// Pixels a millisecond at which the rail is loudest.
const FULL_SPEED = 1.6;
// Trips a second at which the tray meets its stop with a full knock.
const KNOCK = 5;
const STOP_BOUNCE = 0.16;
// A tray at the end of its rail barely moves. Don't sound every last rebound.
const SILENT = 0.4;

// Owns the library tray, the tab on its edge and the room the console makes for it.
// The hand and the buttons only change where they are heading, so the tray can be
// caught, thrown and turned round anywhere along its rail.
export function createTray() {
  const listeners = { move: new Set(), away: new Set() };
  const waiting = [];
  let stage = null;
  let deck = null;
  let handle = null;
  let open = false;
  let pulled = false;
  let aside = false;
  let setOffAt = 0;
  let travelled = 0;
  let rail = null;

  const quiet = () => {
    rail?.stop();
    rail = null;
  };

  function sound(out, speed) {
    const pace = Math.abs(speed) * deck.offsetWidth / 1000 / FULL_SPEED;
    const level = Math.min(1, pulled ? pace : Math.sqrt(pace));
    if (level > 0.03) {
      rail ??= holdSound("rail", { at: deck });
      rail.move(level, runnerNote(level));
    }
    if (jointAt(out) !== jointAt(travelled) && out < 1) playSound("tick", { at: deck, loudness: Math.max(pulled ? 0.5 : 0, level) });
    travelled = out;
  }

  const lane = createMover({ lane: 0 }, (values) => stage?.style.setProperty("--tray-lane", values.lane.toFixed(4)), {
    onRest: () => waiting.splice(0).forEach((callback) => callback()),
  });
  const mover = createMover({ out: 0, stow: 0 }, (values, speeds) => {
    if (!stage) return;
    for (const part of [deck, handle]) part.style.setProperty("--tray-out", values.out.toFixed(5));
    handle.style.setProperty("--tray-stow", values.stow.toFixed(4));
    if (pulled) lane.to({ lane: values.out }, SPRINGS.console);
    if (values.out !== travelled) sound(values.out, speeds.out);
    for (const listener of listeners.move) listener();
  }, {
    limits: {
      out: {
        min: 0, max: 1, bounce: STOP_BOUNCE,
        onHit(speed) {
          if (speed > SILENT) playSound("stop", { at: deck, loudness: Math.min(1, Math.max(speed > 2 ? 0.55 : 0, speed / KNOCK)) });
        },
      },
    },
    onRest() {
      if (pulled) return;
      quiet();
      deck?.removeAttribute("data-moving");
      if (!open) for (const listener of listeners.away) listener();
      else for (const listener of listeners.move) listener();
    },
  });

  function go() {
    pulled = false;
    const delay = Math.max(0, setOffAt - window.performance.now());
    deck?.setAttribute("data-moving", "");
    mover.to({ out: Number(open && !aside), stow: Number(open) }, SPRINGS.tray, { delay });
    lane.to({ lane: Number(open) }, SPRINGS.console);
  }

  return {
    attach(node) {
      stage = node;
      deck = node?.querySelector("#library-drawer");
      handle = node?.querySelector(".tray-handle");
      if (!node) quiet();
    },
    slide(next) {
      if (next === open) return;
      open = next;
      // A cartridge on its way back to the tray clears its path first.
      const wait = Number(stage?.dataset.trayWait) || 0;
      setOffAt = open ? window.performance.now() + wait : 0;
      go();
    },
    // Clear the way for a cartridge in the hand, where the tray covers the console.
    // It still counts as open, and comes back when the hand is empty.
    stepAside(next) {
      const covers = window.matchMedia("(max-width: 1149px)").matches;
      if (aside === (next && covers)) return;
      aside = next && covers;
      if (open) go();
    },
    // The hand has it, and has pulled it to `out`, from 0 to 1.
    pull(out, now) {
      pulled = true;
      deck.setAttribute("data-moving", "");
      mover.set({ out: Math.min(1, Math.max(0, out)) }, now);
    },
    // Let go without changing its mind. It carries on at the speed it had.
    letGo: go,
    out: () => mover.values.out,
    // A promise for when the console has finished making room or coming back, or null
    // if it is still. Only these widths make room, as in globals.css.
    consoleStops: () => (lane.isMoving && window.matchMedia("(min-width: 1150px) and (max-width: 1849px)").matches
      ? new Promise((resolve) => { waiting.push(resolve); }) : null),
    isMoving: () => mover.isMoving,
    isPulled: () => pulled,
    // How long until it sets off.
    wait: () => Math.max(0, setOffAt - window.performance.now()),
    onMove(listener) {
      listeners.move.add(listener);
      return () => listeners.move.delete(listener);
    },
    onAway(listener) {
      listeners.away.add(listener);
      return () => listeners.away.delete(listener);
    },
  };
}
