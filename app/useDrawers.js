import { useCallback, useLayoutEffect, useRef } from "react";
import { whenLevel } from "./lib/consoleTilt";

// One drawer is open at a time. Opening one can pause the game, and closing it
// gives the keyboard back to the console.
export function useDrawers({
  session, cartridge, pause, isChanging, anyDrawerOpen, setDrawer, deviceRigRef, pauseOnMenu, setPauseOnMenu,
  setCartridgeHovered, setBindingTarget, setPickedCart, setConfirmingSlot, setRemovingLibraryId,
}) {
  const { romRef, pauseReasonRef } = session;
  const {
    cartridgeSwitchingRef, cartridgeStartingRef, pauseOnStartupRef, suppressSaveTooltipRef, setCartridgeStarting,
    hideSaveTooltip,
  } = cartridge;
  const { pauseGame, resumeGame } = pause;

  // A dismissed drawer can leave the last button focused. Return Enter,
  // arrows and the other game bindings to the console, including after a drag.
  const wasDrawerOpen = useRef(false);
  useLayoutEffect(() => {
    if (!anyDrawerOpen && wasDrawerOpen.current) {
      deviceRigRef.current?.focus({ preventScroll: true });
    }
    wasDrawerOpen.current = anyDrawerOpen;
  }, [anyDrawerOpen]);

  const pauseForDrawer = useCallback((holdsGame) => {
    hideSaveTooltip();
    const startupBusy = (
      cartridgeSwitchingRef.current
      || cartridgeStartingRef.current
    );
    if (startupBusy) suppressSaveTooltipRef.current = true;
    if (!holdsGame) {
      // The save menu held the game. The drawer that replaces it does not.
      if (pauseReasonRef.current === "menu") resumeGame("menu");
      return;
    }
    if (startupBusy) {
      pauseOnStartupRef.current = true;
      return;
    }
    pauseGame("menu");
  }, [hideSaveTooltip, pauseGame, resumeGame]);

  const releaseDrawerPause = useCallback(() => {
    pauseOnStartupRef.current = false;
    if (cartridgeSwitchingRef.current || cartridgeStartingRef.current) {
      suppressSaveTooltipRef.current = false;
    }
    if (pauseReasonRef.current === "menu") resumeGame("menu");
  }, [resumeGame]);

  const finishCartridgeStartup = useCallback(() => {
    if (!cartridgeStartingRef.current) return;
    cartridgeStartingRef.current = false;
    suppressSaveTooltipRef.current = false;
    setCartridgeStarting(false);
    if (!pauseOnStartupRef.current) return;
    pauseOnStartupRef.current = false;
    pauseGame("menu");
  }, [pauseGame]);

  const changeDrawer = useCallback(function change(next) {
    if (next && isChanging()) return;
    if (next === "saves") {
      if (!romRef.current || cartridgeSwitchingRef.current || cartridgeStartingRef.current) return;
      // The console slides away from the ring lying flat.
      const settling = whenLevel();
      if (settling) {
        settling.then(() => change(next));
        return;
      }
      setCartridgeHovered(false);
    }
    // Save states are all taken from one moment, so that menu always holds it.
    if (next) pauseForDrawer(pauseOnMenu || next === "saves");
    else releaseDrawerPause();
    setBindingTarget(null);
    setPickedCart(null);
    setConfirmingSlot(null);
    setRemovingLibraryId(null);
    setDrawer(next);
  }, [isChanging, pauseForDrawer, pauseOnMenu, releaseDrawerPause]);

  const openLibraryDrawer = useCallback(() => changeDrawer("library"), [changeDrawer]);
  const openSaveDrawer = useCallback(() => changeDrawer("saves"), [changeDrawer]);
  const closeDrawers = useCallback(() => changeDrawer(null), [changeDrawer]);

  const togglePauseOnMenu = useCallback(() => {
    const next = !pauseOnMenu;
    setPauseOnMenu(next);
    if (!anyDrawerOpen) return;
    if (next) {
      if (cartridgeSwitchingRef.current || cartridgeStartingRef.current) {
        pauseOnStartupRef.current = true;
      } else {
        pauseGame("menu");
      }
    } else {
      pauseOnStartupRef.current = false;
      if (pauseReasonRef.current === "menu") resumeGame("menu");
    }
  }, [anyDrawerOpen, pauseGame, pauseOnMenu, resumeGame]);

  return {
    changeDrawer, openLibraryDrawer, openSaveDrawer, closeDrawers, togglePauseOnMenu, finishCartridgeStartup,
  };
}
