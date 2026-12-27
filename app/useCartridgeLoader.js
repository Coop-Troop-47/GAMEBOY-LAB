import { useCallback, useEffect } from "react";
import { resolveRomArtwork } from "./lib/artwork";
import { readBuiltInRom } from "./lib/builtInRoms";
import { CARTRIDGE_FOLLOW_DELAY } from "./lib/consoleSwap";
import { GAMEBOY_HEIGHT, GAMEBOY_WIDTH, readRomTitle, unsupportedChip } from "./lib/gameboy";
import { safeFileStem } from "./lib/download";
import { modelLabel } from "./lib/format";
import { afterNextPaint, liftCartridge, waitForMotion, waitForVisualStability } from "./lib/motion";
import { openResumePoint, timeAway } from "./lib/resumePoint";
import { createLibraryRecord, hashBytes, putLibraryRom, romSystem } from "./lib/romLibrary";
import { saveStore } from "./lib/saveStore";
import { drawBlankScreen } from "./lib/screenScenes";
import { playSeatImpact } from "./lib/seatImpact";
import { EMPTY_DIAGNOSTICS, EMPTY_INFO } from "./lib/session";

const CARTRIDGE_POWER_FADE_DURATION = 180;

// Swaps the physical cartridge and the machine behind it, in step with the
// animation. Also takes the cartridge out again.
export function useCartridgeLoader({
  session, cartridge, storage, pause, library, audio, display, captureConsoleSwap, deviceRigRef,
  autoSwitchToGbc, newEmulator, offerResume, navigationLocked, saveDrawerOpen, closeDrawers,
  setCartridgeHovered, setConfirmingSlot, setSaveFeedback, setUnsupportedCart, setMessage,
}) {
  const {
    emulatorRef, romRef, romKeyRef, romNameRef, boot, runningRef, pausedRef, pauseReasonRef, modelRef, resumeOfferRef,
    model, setModelState, setInfo, status, setStatus, setRunning, setDiagnostics, updateResumeOffer,
  } = session;
  const {
    cartridgeAnimationTimerRef, cartridgeAnimationRunRef, cartridgeSwitchRunRef, cartridgeSwitchingRef,
    cartridgeStartingRef, pauseOnStartupRef, suppressSaveTooltipRef, hintsRef,
    cartridgePresent, setCartridgePresent, cartridgeInserting, setCartridgeInserting, setCartridgeSwitching,
    setCartridgeStarting, setCartridgePreflight, coverCartridgeScreen, revealCartridgeScreen,
    cartridgeName, setCartridgeName, cartridgeKind, setCartridgeKind, cartridgeArtwork, setCartridgeArtwork,
    cartridgeAnimationKey, setCartridgeAnimationKey, hideSaveTooltip, offerSaveTooltip,
  } = cartridge;
  const { setSaveStatus, readStoredBattery, refreshSaveSlots, saveBattery, keepPlace } = storage;
  const { pauseGame, resumeGame } = pause;
  const { setLibraryRoms, setLibraryStatus, setActiveLibraryId, refreshLibrary } = library;
  const { startAudio, flushAudio } = audio;
  const { sourceCanvasRef, lcdRendererRef, presentFrame, clearDisplayTransition } = display;

  const insertCartridge = useCallback(async (entry, bytes, drop) => {
    const switchRun = cartridgeSwitchRunRef.current + 1;
    cartridgeSwitchRunRef.current = switchRun;
    const switchIsCurrent = () => cartridgeSwitchRunRef.current === switchRun;
    const previousVisual = {
      artwork: cartridgeArtwork,
      kind: cartridgeKind,
      name: cartridgeName,
      present: cartridgePresent,
    };
    const previousStatus = status;
    const previousPauseReason = pausedRef.current ? pauseReasonRef.current : null;
    const hadRunningCartridge = Boolean(runningRef.current && romRef.current);
    const powerDownStarted = window.performance.now();
    const flight = liftCartridge(entry.id, deviceRigRef.current, drop);

    // One state now owns the complete physical exchange. It freezes the old
    // core, starts the LCD fade and powers both shell LEDs down before any
    // asynchronous file, artwork, geometry or storage work can begin.
    cartridgeSwitchingRef.current = true;
    cartridgeStartingRef.current = true;
    // Cover the live LCD in the same turn as the switch request. The cover is
    // released only after the replacement core has produced its first safe
    // frame, so an old/white compositor frame cannot leak between cartridges.
    coverCartridgeScreen();
    setCartridgeSwitching(true);
    setCartridgeStarting(true);
    setStatus("Changing cartridge");
    const savingBattery = saveBattery();
    const keepingPlace = keepPlace();
    flushAudio();
    closeDrawers();
    clearDisplayTransition();
    cartridgeAnimationRunRef.current += 1;
    window.clearTimeout(cartridgeAnimationTimerRef.current);
    hideSaveTooltip();
    setCartridgePreflight(false);
    setCartridgeInserting(false);

    try {
      const key = entry.id;
      const hash = hashBytes(bytes);
      const fileName = entry.fileName
        || `${safeFileStem(entry.title || "game")}.${entry.system === "gbc" ? "gbc" : "gb"}`;
      const romTitle = readRomTitle(bytes);
      const system = romSystem(bytes);
      // Other games start on whichever console is already out.
      const nextModel = autoSwitchToGbc && bytes[0x143] === 0xc0 ? "cgb" : model;
      setStatus("Cataloguing cartridge");
      setMessage(!hintsRef.current || entry.artwork
        ? ""
        : "Finding cover art for the local cartridge library…");
      const { artwork, artworkSource } = entry.artwork
        ? { artwork: entry.artwork, artworkSource: entry.artworkSource || "cached" }
        : await resolveRomArtwork({ bytes, fileName, title: romTitle, system, seed: hash });
      // Save during the lift. As with eject, keep the old game available for
      // download if neither browser store could take its cartridge save.
      if (hadRunningCartridge && !await savingBattery) {
        throw new Error("Battery save failed. Cartridge still inserted.");
      }
      if (!switchIsCurrent()) return;

      const remainingPowerFade = Math.max(
        0,
        CARTRIDGE_POWER_FADE_DURATION
          - (window.performance.now() - powerDownStarted),
      );
      if (remainingPowerFade > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, remainingPowerFade));
      }
      if (!switchIsCurrent()) return;

      if (nextModel !== model) {
        const swapping = captureConsoleSwap({ cartridgeLeaves: true });
        modelRef.current = nextModel;
        setModelState(nextModel);
        if (swapping) {
          // The old cartridge leaves with its console. The new one hovers
          // until the GBC has landed.
          setCartridgePresent(false);
          await waitForMotion(CARTRIDGE_FOLLOW_DELAY);
          if (!switchIsCurrent()) return;
        }
      }

      setCartridgeName((entry.title || safeFileStem(fileName).replace(/-/g, " ")).toUpperCase());
      setCartridgeKind(system);
      setCartridgeArtwork(artwork);
      setCartridgePresent(true);
      setCartridgeAnimationKey((value) => value + 1);
      // The foreground flight tracks the moving slot. Direct loads
      // have no flight, so wait for the rig to settle first.
      setCartridgePreflight(true);
      await afterNextPaint();
      if (!switchIsCurrent()) return;
      if (!flight) await waitForVisualStability(deviceRigRef.current);
      if (!switchIsCurrent()) return;
      if (flight) {
        await flight.dock();
        flight.dispose();
        if (!switchIsCurrent()) return;
      }
      setCartridgeInserting(true);
      await waitForMotion(560);
      if (!switchIsCurrent()) return;
      setCartridgePreflight(false);
      setCartridgeInserting(false);

      const shouldShowSaveTooltip = hintsRef.current && !suppressSaveTooltipRef.current;
      suppressSaveTooltipRef.current = false;
      if (shouldShowSaveTooltip) {
        offerSaveTooltip();
      } else {
        hideSaveTooltip();
      }

      const legacyKey = `${fileName}:${bytes.length}:${hash}`;
      const storedBattery = await saveStore.load(key);
      const renamed = storedBattery === null && await saveStore.load(legacyKey) !== null;
      if (!switchIsCurrent()) return;
      const battery = readStoredBattery(renamed ? legacyKey : key);
      const emulator = newEmulator(nextModel);
      const header = emulator.loadROM(bytes, battery);
      const resumePoint = openResumePoint(offerResume ? await saveStore.readResume(key) : null, key, battery, (savedModel) => {
        const machine = newEmulator(savedModel);
        machine.loadROM(bytes, battery);
        return machine;
      });
      const placeKept = await keepingPlace;
      if (!switchIsCurrent()) return;
      // Store a save found under its old name again under the current one.
      if (renamed) emulator.batteryDirty = emulator.hasBattery;
      boot.waitForPicture(!resumePoint);

      updateResumeOffer(null);
      emulatorRef.current = resumePoint?.emulator ?? emulator;
      romRef.current = bytes;
      romKeyRef.current = key;
      romNameRef.current = fileName;

      setDiagnostics(EMPTY_DIAGNOSTICS);
      setInfo({ ...header, title: entry.title || header.title });
      setSaveStatus(header.battery ? (battery ? "RESTORED" : "READY") : "NOT SUPPORTED");
      refreshSaveSlots(key);

      // Replace every visible pixel while the power cover is still opaque.
      // Validate only after this clear so a rejected cartridge can never
      // uncover stale pixels from the previously inserted game.
      const sourceContext = sourceCanvasRef.current?.getContext("2d", { alpha: false });
      if (sourceContext) {
        drawBlankScreen(sourceContext, nextModel);
        lcdRendererRef.current?.uploadFrame(
          sourceContext.getImageData(0, 0, GAMEBOY_WIDTH, GAMEBOY_HEIGHT).data,
          { resetHistory: true },
        );
      }
      clearDisplayTransition();

      if ((!header.logoValid || !header.checksumValid) && !emulator.bootEnabled) {
        setStatus("Header check failed");
        runningRef.current = false;
        setRunning(false);
        cartridgeSwitchingRef.current = false;
        cartridgeStartingRef.current = false;
        pauseOnStartupRef.current = false;
        setCartridgeSwitching(false);
        setCartridgeStarting(false);
        revealCartridgeScreen();
        setMessage("Hardware lockout: cartridge logo or header checksum is invalid.");
        return;
      }

      runningRef.current = true;
      setRunning(true);
      if (resumePoint) {
        boot.reset();
        resumeGame();
        pauseGame("resume");
        updateResumeOffer({
          choice: "resume",
          model: resumePoint.model,
          away: timeAway(resumePoint.savedAt),
          leaving: false,
        });
        cartridgeStartingRef.current = false;
        pauseOnStartupRef.current = false;
        setCartridgeStarting(false);
        presentFrame({ resetHistory: true });
        revealCartridgeScreen();
        setStatus("Resume or power on");
      } else {
        // The cover now reveals either the real BIOS framebuffer or the fallback
        // startup, never the previous cartridge or a white canvas.
        boot.startCartridge(emulator.bootEnabled);
        resumeGame();
        setStatus(emulator.bootEnabled ? `${modelLabel(nextModel)} BIOS running` : `${modelLabel(nextModel)} fallback startup`);
      }
      cartridgeSwitchingRef.current = false;
      setCartridgeSwitching(false);
      startAudio();
      setMessage(!placeKept
        ? "Your place in the last game could not be kept."
        : hintsRef.current && battery ? "Cartridge save restored." : "");

      const now = Date.now();
      try {
        setActiveLibraryId(key);
        if (entry.builtIn) {
          setLibraryRoms((records) => records
            .map((record) => (
              record.id === key
                ? { ...record, battery: Boolean(header.battery), lastPlayedAt: now }
                : record
            ))
            .sort((left, right) => (
              (right.lastPlayedAt || right.addedAt || 0)
              - (left.lastPlayedAt || left.addedAt || 0)
              || left.title.localeCompare(right.title)
            )));
        } else {
          await putLibraryRom(createLibraryRecord({
            id: key,
            fileName,
            title: entry.title || header.title || romTitle,
            header,
            rom: bytes,
            artwork,
            artworkSource,
            addedAt: entry.addedAt || now,
            lastPlayedAt: now,
          }));
          await refreshLibrary();
        }
      } catch (error) {
        setLibraryStatus(error instanceof Error
          ? `CARTRIDGE RUNNING · LIBRARY: ${error.message.toUpperCase()}`
          : "CARTRIDGE RUNNING · LIBRARY STORAGE UNAVAILABLE");
      }
    } catch (error) {
      if (!switchIsCurrent()) return;
      const pauseRestoredGame = pauseOnStartupRef.current;
      pauseOnStartupRef.current = false;
      cartridgeSwitchingRef.current = false;
      cartridgeStartingRef.current = false;
      setCartridgeSwitching(false);
      setCartridgeStarting(false);
      setCartridgePreflight(false);
      setCartridgeInserting(false);
      setCartridgeArtwork(previousVisual.artwork);
      setCartridgeKind(previousVisual.kind);
      setCartridgeName(previousVisual.name);
      setCartridgePresent(previousVisual.present);
      modelRef.current = model;
      setModelState(model);
      revealCartridgeScreen();
      setMessage(error instanceof Error ? error.message : "Unable to read this cartridge.");
      if (hadRunningCartridge) {
        runningRef.current = true;
        setRunning(true);
        if (pauseRestoredGame) pauseGame("menu");
        else if (previousPauseReason && previousPauseReason !== "menu") pauseGame(previousPauseReason);
        else if (!resumeOfferRef.current) resumeGame();
        setStatus(previousStatus);
      } else {
        runningRef.current = false;
        setRunning(false);
        setStatus("Load error");
      }
    } finally {
      flight?.dispose();
    }
  }, [
    autoSwitchToGbc,
    cartridgeArtwork,
    cartridgeKind,
    cartridgeName,
    cartridgePresent,
    captureConsoleSwap,
    clearDisplayTransition,
    closeDrawers,
    coverCartridgeScreen,
    flushAudio,
    hideSaveTooltip,
    keepPlace,
    model,
    newEmulator,
    offerResume,
    offerSaveTooltip,
    pauseGame,
    presentFrame,
    resumeGame,
    readStoredBattery,
    refreshLibrary,
    refreshSaveSlots,
    revealCartridgeScreen,
    saveBattery,
    startAudio,
    status,
  ]);

  const loadLibraryRom = useCallback((entry, drop = null) => {
    if (
      cartridgeSwitchingRef.current
      || cartridgeStartingRef.current
      || (!entry?.rom && !entry?.romElement)
    ) return;
    const bytes = new Uint8Array(entry.builtIn ? readBuiltInRom(entry) : entry.rom);
    const chip = unsupportedChip(bytes);
    if (chip) {
      setUnsupportedCart({
        chip,
        title: entry.title,
        detail: romRef.current ? "The game in the console has not been touched." : "",
      });
      return false;
    }
    insertCartridge(entry, bytes, drop);
  }, [insertCartridge]);

  const dropCartridge = useCallback((entry, drop) => {
    if (navigationLocked || cartridgePresent) return false;
    // An unsupported cartridge goes back to the shelf.
    return loadLibraryRom(entry, drop) !== false;
  }, [cartridgePresent, loadLibraryRom, navigationLocked]);

  useEffect(() => {
    if (cartridgeInserting) playSeatImpact(deviceRigRef.current);
  }, [cartridgeAnimationKey, cartridgeInserting]);

  const ejectCartridge = async () => {
    if (!saveDrawerOpen || !romRef.current || cartridgeSwitchingRef.current || cartridgeStartingRef.current) return;
    // Take both from the same moment, before anything waits.
    const savingBattery = saveBattery();
    const keepingPlace = keepPlace();
    if (!await savingBattery) {
      setSaveFeedback({ slot: "Battery save failed. Cartridge still inserted." });
      return;
    }
    const placeKept = await keepingPlace;
    if (!romRef.current || cartridgeSwitchingRef.current || cartridgeStartingRef.current) return;
    cartridgeSwitchingRef.current = true;
    cartridgeSwitchRunRef.current += 1;
    cartridgeAnimationRunRef.current += 1;
    window.clearTimeout(cartridgeAnimationTimerRef.current);
    setCartridgeSwitching(true);
    try {
      await removeCartridge(placeKept);
    } finally {
      // Whatever goes wrong, the desk must never stay locked.
      cartridgeSwitchingRef.current = false;
      setCartridgeSwitching(false);
      revealCartridgeScreen();
    }
  };

  const removeCartridge = async (placeKept) => {
    setCartridgeHovered(false);
    setCartridgePreflight(false);
    setCartridgeInserting(false);
    runningRef.current = false;
    setRunning(false);
    pauseOnStartupRef.current = false;
    updateResumeOffer(null);
    resumeGame();
    flushAudio();
    clearDisplayTransition();
    closeDrawers();
    coverCartridgeScreen();
    await afterNextPaint();
    // The save ring already has the cartridge out of the slot.
    await waitForMotion(360);
    emulatorRef.current = newEmulator(model);
    romRef.current = null;
    romKeyRef.current = "";
    romNameRef.current = "";

    boot.reset();

    setDiagnostics(EMPTY_DIAGNOSTICS);
    setInfo(EMPTY_INFO);
    setActiveLibraryId("");
    setCartridgeArtwork("");
    setCartridgeName("GAME CARTRIDGE");
    setCartridgePresent(false);
    setConfirmingSlot(null);
    refreshSaveSlots("");
    setSaveStatus("NO CARTRIDGE");
    setStatus("Awaiting cartridge");
    setMessage(placeKept ? "" : "Your place in that game could not be kept.");
  };

  return { loadLibraryRom, dropCartridge, ejectCartridge };
}
