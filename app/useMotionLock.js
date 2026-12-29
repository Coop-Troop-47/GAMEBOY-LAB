import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { whenLevel } from "./lib/consoleTilt";
import { afterNextPaint } from "./lib/motion";
import { isActiveMotion } from "./lib/timeline";

// One console can be moving in several pieces. An action reserves it before
// any async work, then hands it over to the animations on the next paint.
export function useMotionLock({ cartridge, ringReturning, tray, drawerHidesConsole, anyDrawerOpen, viewMode }) {
  const consoleWrapRef = useRef(null);
  const [viewModeTransition, setViewModeTransition] = useState("");
  const [groups, setGroups] = useState([]);
  const [change, setChange] = useState(null);
  const owner = useRef(null);
  // Two commands can arrive in the same event before React disables the buttons.
  const isChanging = useCallback(() => owner.current !== null, []);

  useLayoutEffect(() => () => { owner.current = null; }, []);

  // The desk and the cleanup of the moving parts observe the same finish,
  // including cancellation. Overlapping groups release independently.
  const lockUntil = useCallback((kind, animations) => {
    const active = animations.filter(isActiveMotion);
    if (!active.length) return Promise.resolve();
    const group = { kind };
    setGroups(current => [...current, group]);
    return Promise.allSettled(active.map(a => a.finished)).then(() => {
      setGroups(current => current.filter(item => item !== group));
    });
  }, []);

  const {
    cartridgeSwitching, cartridgeStarting, cartridgePreflight, cartridgeInserting,
    insertionHoldsGame, cartridgeBusy, showSaveTooltip, saveTooltipFading,
  } = cartridge;
  const shellTurning = groups.some(group => group.kind === "shell");
  const motionLocked = groups.length > 0 || ringReturning || Boolean(change);
  const settingsLocked = Boolean(viewModeTransition || cartridgeSwitching || motionLocked);
  const navigationLocked = settingsLocked || cartridgeStarting;
  const presentationAnimationLocked = settingsLocked || cartridgePreflight || cartridgeInserting
    || showSaveTooltip || saveTooltipFading;
  const scaleAnimationLocked = presentationAnimationLocked || navigationLocked;
  // Hold the machine and audio together without showing a pause on the LCD.
  const gameHeld = Boolean(viewModeTransition || ringReturning || shellTurning || change === "shell"
    || (cartridgeInserting && insertionHoldsGame && !cartridgeBusy));

  const runChange = useCallback(async (kind, apply, closeDrawer) => {
    if (owner.current || presentationAnimationLocked) return;
    const ticket = {};
    owner.current = ticket;
    setChange(kind);
    try {
      const settling = whenLevel();
      if (settling) {
        await settling;
        if (owner.current !== ticket) return;
      }
      const hideDrawer = closeDrawer && drawerHidesConsole && anyDrawerOpen
        && (kind === "model" || viewMode === "console");
      const wrap = consoleWrapRef.current;
      const drawer = hideDrawer ? wrap?.closest(".app-shell")?.querySelector(".control-deck.open") : null;
      if (hideDrawer) {
        closeDrawer();
        // Let React close the drawer so its actual CSS transition is visible.
        await afterNextPaint();
      }
      if (kind === "view" || hideDrawer) {
        // A slide can reverse, pause or be replaced after we start waiting.
        // Read the current owners while queued. A paused animation's finished
        // promise might never settle.
        const sliding = () => tray.consoleMoving() || wrap?.getAnimations().some(isActiveMotion)
          || drawer?.getAnimations().some(isActiveMotion);
        if (sliding()) {
          do {
            await afterNextPaint();
          } while (owner.current === ticket && sliding());
          // The console scale is measured again a frame after it arrives.
          await afterNextPaint();
        }
      }
      if (owner.current !== ticket) return;
      await apply(Boolean(hideDrawer));
      // The shell and model animations are created on the first frame after
      // their React update. Keep the desk reserved until they have registered.
      await afterNextPaint();
    } finally {
      if (owner.current === ticket) {
        owner.current = null;
        setChange(null);
      }
    }
  }, [anyDrawerOpen, drawerHidesConsole, presentationAnimationLocked, tray, viewMode]);

  return {
    consoleWrapRef, viewModeTransition, setViewModeTransition, lockUntil, runChange, isChanging,
    motionLocked, shellTurning, settingsLocked, navigationLocked, presentationAnimationLocked, scaleAnimationLocked, gameHeld,
  };
}

export function blockNavigation(event) {
  if (event.key === "Tab" || !event.target.closest("button, summary")) return;
  event.preventDefault();
  event.stopPropagation();
}
