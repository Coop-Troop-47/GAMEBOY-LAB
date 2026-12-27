import { useCallback, useState } from "react";
import { powerOnCartridge } from "./lib/bootSequence";
import { EMPTY_DIAGNOSTICS } from "./lib/session";

// Changes the console on the desk, or the colour of its shell. A running game
// asks first, and on a phone the drawer clears the desk before either moves.
export function useConsoleChange({
  session, cartridge, storage, pause, display, captureConsoleSwap, newEmulator, pauseOnMenu,
  shellColour, setPreference, anyDrawerOpen, closeDrawers, motion, setMessage,
}) {
  const { runChange, presentationAnimationLocked } = motion;
  const {
    emulatorRef, romRef, romKeyRef, boot, runningRef, pausedRef, pauseReasonRef, modelRef, titleRef, resumeOfferRef,
    model, setModelState, setInfo, setStatus, setPauseReason, setDiagnostics,
  } = session;
  const { cartridgeStartingRef, setCartridgeStarting, setCartridgePreflight } = cartridge;
  const { readStoredBattery, saveBattery } = storage;
  const { pauseGame, resumeGame } = pause;
  const { clearLcd, captureDisplayTransition, releaseDisplayTransition } = display;
  const [pendingModel, setPendingModel] = useState(null);

  const performModelSwitch = useCallback(async (nextModel, drawerClosed) => {
    if (nextModel === model) return;
    const menuHoldsGame = anyDrawerOpen && !drawerClosed && pauseOnMenu;
    if (resumeOfferRef.current) {
      // Nothing is running yet. The question moves to the new console.
      if (captureConsoleSwap()) setCartridgePreflight(true);
      setModelState(nextModel);
      modelRef.current = nextModel;
      return;
    }
    const rom = romRef.current;
    const key = romKeyRef.current;
    const hasCartridge = Boolean(rom);
    const preservePause = pausedRef.current;
    const resumeAfterSwitch = pauseReasonRef.current === "safety";
    if (hasCartridge) {
      // Keep the running cartridge intact if browser storage refuses its battery save.
      const saved = await saveBattery();
      if (romRef.current !== rom || romKeyRef.current !== key || modelRef.current !== model) return;
      if (!saved) {
        setMessage("Battery save failed. Console not changed.");
        if (resumeAfterSwitch) {
          if (menuHoldsGame) {
            pauseReasonRef.current = "menu";
            setPauseReason("menu");
          } else {
            resumeGame("safety");
          }
        }
        return;
      }
    }
    cartridgeStartingRef.current = hasCartridge;
    setCartridgeStarting(hasCartridge);
    setDiagnostics(EMPTY_DIAGNOSTICS);
    // The cartridge hops clear and follows the new console in.
    if (captureConsoleSwap() && hasCartridge) setCartridgePreflight(true);
    setModelState(nextModel);
    modelRef.current = nextModel;
    setStatus(hasCartridge ? "Restarting core" : "Awaiting cartridge");
    const emulator = newEmulator(nextModel);
    if (hasCartridge) captureDisplayTransition();
    else releaseDisplayTransition();
    if (!hasCartridge) boot.reset();

    emulatorRef.current = emulator;

    if (hasCartridge) {
      const battery = readStoredBattery(key);
      const header = emulator.loadROM(rom, battery);
      setInfo({ ...header, title: titleRef.current || header.title });
      if (!powerOnCartridge(session, emulator, setMessage)) {
        cartridgeStartingRef.current = false;
        setCartridgeStarting(false);
        clearLcd(nextModel);
        releaseDisplayTransition();
        if (resumeAfterSwitch) resumeGame("safety");
        return;
      }
      if (preservePause) {
        clearLcd(nextModel);
        releaseDisplayTransition();
      }
      if (resumeAfterSwitch) {
        // The confirmation prompt paused an otherwise running game solely to
        // protect the live machine state. Once the replacement core and its
        // blank LCD are ready, release that temporary pause automatically.
        resumeGame("safety");
      } else if (!preservePause) {
        if (menuHoldsGame) pauseGame("menu");
        else resumeGame();
      }
    }
  }, [
    anyDrawerOpen,
    captureConsoleSwap,
    captureDisplayTransition,
    clearLcd,
    newEmulator,
    model,
    pauseGame,
    pauseOnMenu,
    readStoredBattery,
    releaseDisplayTransition,
    resumeGame,
    saveBattery,
    setMessage,
  ]);

  const beginModelSwitch = useCallback((nextModel) => {
    return runChange("model", closed => performModelSwitch(nextModel, closed), () => {
      // Closing a covering drawer must not start the game during the swap.
      if (pauseReasonRef.current === "menu") {
        pauseReasonRef.current = "safety";
        setPauseReason("safety");
      }
      closeDrawers();
    });
  }, [closeDrawers, performModelSwitch, runChange]);

  const setShell = model === "dmg" ? setPreference.dmgShell : setPreference.cgbShell;
  const chooseShell = useCallback((id) => {
    if (id === shellColour) return;
    return runChange("shell", () => setShell(id), closeDrawers);
  }, [closeDrawers, runChange, setShell, shellColour]);

  const switchModel = useCallback((nextModel) => {
    if (nextModel === model || presentationAnimationLocked) return;
    if (romRef.current && runningRef.current && !resumeOfferRef.current) {
      pauseGame("safety");
      setPendingModel(nextModel);
      return;
    }
    beginModelSwitch(nextModel);
  }, [beginModelSwitch, model, pauseGame, presentationAnimationLocked]);

  const cancelModelSwitch = useCallback(() => {
    setPendingModel(null);
    if (pauseReasonRef.current === "safety") resumeGame("safety");
  }, [resumeGame]);

  const confirmModelSwitch = useCallback(() => {
    if (!pendingModel || presentationAnimationLocked) return;
    const nextModel = pendingModel;
    setPendingModel(null);
    beginModelSwitch(nextModel);
  }, [beginModelSwitch, pendingModel, presentationAnimationLocked]);

  return { pendingModel, switchModel, cancelModelSwitch, confirmModelSwitch, chooseShell };
}
