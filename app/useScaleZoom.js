import { useEffect, useLayoutEffect, useRef } from "react";
import { createMover } from "./lib/mover";
import { scrolled, stretched, yielding } from "./lib/scrollZoom";
import { SCALE_LIMITS } from "./usePreferences";

// Heavy: quick to answer, slow to settle, barely any rebound.
const HEFT = { rate: 20, damping: 0.86 };
// This long without a scroll and the hand is off it.
const LET_GO = 140;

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
    const state = { aim: null, timer: 0, viewMode, integerScaling };
    const draw = ({ percent: shown }) => {
      const rig = rigRef.current;
      if (!rig) return;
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
      window.clearTimeout(state.timer);
      state.aim = null;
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
    const change = (move) => {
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
      window.clearTimeout(state.timer);
      state.timer = window.setTimeout(() => {
        state.aim = null;
        state.mover.to({ percent: latest.current.percent }, HEFT);
      }, LET_GO);
    };
    const onWheel = (event) => {
      if (window.innerWidth < 900) return;
      // Also stops a pinch from magnifying the whole page.
      event.preventDefault();
      change((aim) => scrolled(aim, event, SCALE_LIMITS));
    };
    // Safari on a Mac reports a pinch as a gesture instead. Touch screens keep theirs.
    let pinch = 1;
    const onGesture = (event) => {
      if (window.innerWidth < 900 || window.navigator.maxTouchPoints > 0) return;
      event.preventDefault();
      const factor = event.type === "gesturestart" ? 1 : event.scale / pinch;
      pinch = event.scale;
      if (factor !== 1) change((aim) => stretched(aim, factor, SCALE_LIMITS));
    };
    const listeners = [["wheel", onWheel], ["gesturestart", onGesture], ["gesturechange", onGesture]];
    for (const [type, listen] of listeners) wrap.addEventListener(type, listen, { passive: false });
    return () => {
      for (const [type, listen] of listeners) wrap.removeEventListener(type, listen);
      window.clearTimeout(state.timer);
      state.aim = null;
      state.mover.stop();
    };
  }, []);
}
