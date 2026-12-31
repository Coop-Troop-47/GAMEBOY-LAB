import { useEffect, useLayoutEffect, useRef } from "react";
import { createMover } from "./lib/mover";
import { scrolled, stretched, yielding } from "./lib/scrollZoom";
import { SCALE_LIMITS } from "./usePreferences";

// Heavy: quick to answer, slow to settle, barely any rebound.
const HEFT = { rate: 20, damping: 0.86 };
// This long without a scroll and the hand is off it.
const LET_GO = 140;
// An end is hit once: after the console has given this long, and this much of the
// way, it settles, and the rest of that scroll is ignored. A scroll the other way,
// or after this much quiet, is a new one.
const HIT = 60;
const LATEST_SETTLE = 300;
const ARRIVED = 0.6;
const QUIET = 200;

// The console's size by scroll and pinch. The layout is drawn for the chosen
// percentage, and one mover owns the difference between that and the size on
// show, so every change of percentage glides, the slider's included.
export function useScaleZoom({
  wrapRef, rigRef, percent, setPercent, integerScaling, viewMode, consoleScale, locked, showMessage, redraw,
}) {
  const zoom = useRef(null);
  const latest = useRef(null);
  latest.current = { percent, setPercent, integerScaling, locked, showMessage, redraw };

  if (!zoom.current) {
    const state = { aim: null, timer: 0, viewMode, integerScaling, hit: null, spent: null };
    // Back from an end, with nothing left pushing against it.
    state.settle = () => {
      const { way, end } = state.hit;
      state.spent = { way, at: state.hit.last };
      state.release();
      state.mover.to({ percent: end }, HEFT);
    };
    state.release = () => {
      window.clearTimeout(state.timer);
      window.clearTimeout(state.hit?.timer);
      state.hit = null;
      state.aim = null;
    };
    const draw = ({ percent: shown }) => {
      const rig = rigRef.current;
      if (!rig) return;
      // The hit has shown, so settle. The mover is stepping here, so this steers it.
      const { hit } = state;
      if (hit && window.performance.now() - hit.since >= HIT && (shown - hit.end) * hit.way >= hit.give * ARRIVED) {
        state.settle();
      }
      const chosen = latest.current.percent;
      const glide = latest.current.integerScaling ? 1 : shown / chosen;
      // The mover owns the size now, so the stylesheet's own transition stands aside.
      if (Math.abs(glide - 1) < 1e-4) rig.style.removeProperty("--scale-glide");
      else {
        rig.dataset.zooming = "true";
        rig.style.setProperty("--scale-glide", glide.toFixed(5));
      }
    };
    state.mover = createMover({ percent }, draw, {
      onRest: () => {
        if (state.aim !== null) return;
        delete rigRef.current?.dataset.zooming;
        // Fit the LCD to the pixels it has landed on.
        latest.current.redraw();
      },
    });
    state.draw = () => draw(state.mover.values);
    zoom.current = state;
  }

  // Before anything measures the rig: hold it at the size on show while the
  // layout takes the new percentage, then head there.
  useLayoutEffect(() => {
    const state = zoom.current;
    const rig = rigRef.current;
    const cut = state.viewMode !== viewMode || state.integerScaling !== integerScaling;
    state.viewMode = viewMode;
    state.integerScaling = integerScaling;
    if (cut || integerScaling) {
      state.release();
      state.mover.place({ percent });
      delete rig?.dataset.zooming;
      return;
    }
    const target = state.aim === null ? percent : yielding(state.aim, SCALE_LIMITS);
    if (!state.mover.isMoving && state.mover.values.percent === target) return state.draw();
    if (rig) rig.dataset.zooming = "true";
    state.draw();
    state.mover.to({ percent: target }, HEFT);
  }, [percent, consoleScale, integerScaling, viewMode]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const state = zoom.current;
    const change = (move, way, at) => {
      const { spent } = state;
      if (spent) {
        // Still the scroll that hit the end, coasting.
        if (way * spent.way >= 0 && at - spent.at < QUIET) {
          spent.at = at;
          return;
        }
        state.spent = null;
      }
      // Turned back before the end was settled.
      if (state.hit && way * state.hit.way < 0) {
        window.clearTimeout(state.hit.timer);
        state.hit = null;
      }
      const { percent, setPercent, integerScaling, locked, showMessage } = latest.current;
      if (locked) return;
      if (integerScaling) return showMessage("CAN’T CHANGE SCALE — INTEGER SCALING IS ON");
      const aim = move(state.aim ?? percent);
      if (aim === (state.aim ?? percent)) return;
      state.aim = aim;
      const [min, max] = SCALE_LIMITS;
      setPercent(Math.round(Math.max(min, Math.min(max, aim))));
      if (rigRef.current) rigRef.current.dataset.zooming = "true";
      state.mover.to({ percent: yielding(aim, SCALE_LIMITS) }, HEFT);
      const end = Math.max(min, Math.min(max, aim));
      if (aim !== end) {
        state.hit ??= { end, way: Math.sign(aim - end), since: window.performance.now(), timer: window.setTimeout(state.settle, LATEST_SETTLE) };
        state.hit.give = Math.abs(yielding(aim, SCALE_LIMITS) - end);
        state.hit.last = at;
      }
      window.clearTimeout(state.timer);
      state.timer = window.setTimeout(() => {
        if (state.hit) return state.settle();
        state.aim = null;
        state.mover.to({ percent: latest.current.percent }, HEFT);
      }, LET_GO);
    };
    const onWheel = (event) => {
      if (window.innerWidth < 900) return;
      // Also stops a pinch from magnifying the whole page.
      event.preventDefault();
      change((aim) => scrolled(aim, event, SCALE_LIMITS), -Math.sign(event.deltaY), event.timeStamp);
    };
    // Safari on a Mac reports a pinch as a gesture instead. Touch screens keep theirs.
    let pinch = 1;
    const onGesture = (event) => {
      if (window.innerWidth < 900 || window.navigator.maxTouchPoints > 0) return;
      event.preventDefault();
      const factor = event.type === "gesturestart" ? 1 : event.scale / pinch;
      pinch = event.scale;
      if (factor !== 1) change((aim) => stretched(aim, factor, SCALE_LIMITS), Math.sign(factor - 1), event.timeStamp);
    };
    const listeners = [["wheel", onWheel], ["gesturestart", onGesture], ["gesturechange", onGesture]];
    for (const [type, listen] of listeners) wrap.addEventListener(type, listen, { passive: false });
    return () => {
      for (const [type, listen] of listeners) wrap.removeEventListener(type, listen);
      state.release();
      state.mover.stop();
    };
  }, []);
}
