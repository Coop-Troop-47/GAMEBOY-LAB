import { useCallback, useEffect, useRef, useState } from "react";
import { GAMEBOY_HEIGHT, GAMEBOY_WIDTH } from "./lib/gameboy";
import { modelLabel } from "./lib/format";
import { drawBlankScreen } from "./lib/screenScenes";
import { EMPTY_DIAGNOSTICS } from "./lib/session";

const DRAWER_SLIDE_DURATION = 220;

// Changes the console on the desk, or the colour of its shell. A running game
// asks first, and on a phone the drawer clears the desk before either moves.
export function useConsoleChange({
  session, cartridge, storage, pause, display, captureConsoleSwap, newEmulator, pauseOnMenu,
  viewMode, shellColour, setPreference, anyDrawerOpen, drawerHidesConsole, closeDrawers, presentationAnimationLocked,
  queuedModel, setQueuedModel, queuedShell, setQueuedShell, setMessage,
}) {
  const {
    emulatorRef, romRef, romKeyRef, boot, runningRef, pausedRef, pauseReasonRef, modelRef, titleRef, resumeOfferRef,
    model, setModelState, setInfo, setStatus, setRunning, setPauseReason, setDiagnostics,
  } = session;
  const { cartridgeStartingRef, setCartridgeStarting, setCartridgePreflight } = cartridge;
  const { readStoredBattery, saveBattery } = storage;
  const { pauseGame, resumeGame } = pause;
  const { sourceCanvasRef, lcdRendererRef, captureDisplayTransition, releaseDisplayTransition } = display;
  const [pendingModel, setPendingModel] = useState(null);
  const savingSwitchRef = useRef(false);

  const performModelSwitch = useCallback(async (nextModel) => {
    if (nextModel === model || savingSwitchRef.current) return;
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
      savingSwitchRef.current = true;
      let saved;
      try {
        saved = await saveBattery();
      } finally {
        savingSwitchRef.current = false;
      }
      if (romRef.current !== rom || romKeyRef.current !== key || modelRef.current !== model) return;
      if (!saved) {
        setMessage("Battery save failed. Console not changed.");
        if (resumeAfterSwitch) {
          if (anyDrawerOpen && pauseOnMenu) {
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
    boot.waitForPicture(hasCartridge);

    emulatorRef.current = emulator;

    if (hasCartridge) {
      const battery = readStoredBattery(key);
      const header = emulator.loadROM(rom, battery);
      setInfo({ ...header, title: titleRef.current || header.title });
      if ((!header.logoValid || !header.checksumValid) && !emulator.bootEnabled) {
        setStatus("Header check failed");
        runningRef.current = false;
        setRunning(false);
        cartridgeStartingRef.current = false;
        setCartridgeStarting(false);
        releaseDisplayTransition();
        setMessage("Hardware lockout: cartridge logo or header checksum is invalid.");
        return;
      }
      boot.startCartridge(emulator.bootEnabled);

      setStatus(emulator.bootEnabled
        ? `${modelLabel(nextModel)} BIOS running`
        : `${modelLabel(nextModel)} fallback startup`);
      runningRef.current = true;
      setRunning(true);
      if (preservePause) {
        const context = sourceCanvasRef.current?.getContext("2d", { alpha: false });
        if (context) {
          // A paused native-BIOS core cannot produce its first frame yet.
          // Clear to the selected LCD's neutral substrate without advancing
          // a single emulated cycle; the real BIOS starts only on resume.
          drawBlankScreen(context, nextModel);
          lcdRendererRef.current?.uploadFrame(
            context.getImageData(0, 0, GAMEBOY_WIDTH, GAMEBOY_HEIGHT).data,
            { resetHistory: true },
          );
          releaseDisplayTransition();
        }
      }
      if (resumeAfterSwitch) {
        // The confirmation prompt paused an otherwise running game solely to
        // protect the live machine state. Once the replacement core and its
        // blank LCD are ready, release that temporary pause automatically.
        resumeGame("safety");
      } else if (!preservePause) {
        if (anyDrawerOpen && pauseOnMenu) pauseGame("menu");
        else resumeGame();
      }
    }
  }, [
    anyDrawerOpen,
    captureConsoleSwap,
    captureDisplayTransition,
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

  // On a phone, slide the drawer away before the consoles start to move.
  const beginModelSwitch = useCallback((nextModel) => {
    if (!drawerHidesConsole || !anyDrawerOpen) {
      performModelSwitch(nextModel);
      return;
    }
    // Hold the game through the slide. The switch releases a safety pause.
    if (pauseReasonRef.current === "menu") {
      pauseReasonRef.current = "safety";
      setPauseReason("safety");
    }
    setQueuedModel(nextModel);
    closeDrawers();
  }, [anyDrawerOpen, closeDrawers, drawerHidesConsole, performModelSwitch]);

  useEffect(() => {
    if (!queuedModel || anyDrawerOpen) return;
    const timer = window.setTimeout(() => {
      setQueuedModel(null);
      performModelSwitch(queuedModel);
    }, DRAWER_SLIDE_DURATION);
    return () => window.clearTimeout(timer);
  }, [anyDrawerOpen, performModelSwitch, queuedModel]);

  // Same on a phone here: the drawer clears the desk first, so the turn is seen.
  const setShell = model === "dmg" ? setPreference.dmgShell : setPreference.cgbShell;
  const chooseShell = useCallback((id) => {
    if (id === shellColour || presentationAnimationLocked) return;
    if (!drawerHidesConsole || !anyDrawerOpen || viewMode !== "console") {
      setShell(id);
      return;
    }
    setQueuedShell(id);
    closeDrawers();
  }, [anyDrawerOpen, closeDrawers, drawerHidesConsole, presentationAnimationLocked, setShell, shellColour, viewMode]);

  useEffect(() => {
    if (!queuedShell || anyDrawerOpen) return;
    const timer = window.setTimeout(() => {
      setQueuedShell(null);
      setShell(queuedShell);
    }, DRAWER_SLIDE_DURATION);
    return () => window.clearTimeout(timer);
  }, [anyDrawerOpen, queuedShell, setShell]);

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
