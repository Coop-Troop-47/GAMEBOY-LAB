import { cartPlastic } from "./lib/cartPlastic";
import { useCallback } from "react";
import { whenLevel } from "./lib/consoleTilt";
import { powerOnCartridge } from "./lib/bootSequence";
import { resolveRomArtwork } from "./lib/artwork";
import { readBuiltInRom } from "./lib/builtInRoms";
import { readRomTitle, unsupportedChip } from "./lib/gameboy";
import { safeFileStem } from "./lib/download";
import { afterNextPaint, liftCartridge, returnCartridge, waitForMotion, waitForVisualStability } from "./lib/motion";
import { openResumePoint, timeAway } from "./lib/resumePoint";
import { createLibraryRecord, getLibraryRom, hashBytes, putLibraryRom, romSystem } from "./lib/romLibrary";
import { saveStore } from "./lib/saveStore";
import { EMPTY_DIAGNOSTICS, EMPTY_INFO } from "./lib/session";

const CARTRIDGE_POWER_FADE_DURATION = 180;

// Swaps the physical cartridge and the machine behind it, in step with the
// animation. Also takes the cartridge out again.
export function useCartridgeLoader({
  session, cartridge, storage, pause, library, audio, display, captureConsoleSwap, deviceRigRef,
  autoSwitchToGbc, newEmulator, offerResume, motion, saveDrawerOpen, closeDrawers,
  setCartridgeHovered, setConfirmingSlot, setSaveFeedback, setUnsupportedCart, setMessage,
}) {
  const {
    emulatorRef, romRef, romKeyRef, romNameRef, boot, runningRef, pausedRef, pauseReasonRef, modelRef, resumeOfferRef,
    model, setModelState, setInfo, status, setStatus, setRunning, setDiagnostics, updateResumeOffer,
  } = session;
  const {
    startInsertion, cancelInsertion, cartridgeSwitchRunRef, cartridgeSwitchingRef,
    cartridgeStartingRef, pauseOnStartupRef, suppressSaveTooltipRef, hintsRef,
    cartridgePresent, setCartridgePresent, setCartridgeSwitching,
    setCartridgeStarting, setCartridgePreflight, coverCartridgeScreen, revealCartridgeScreen,
    cartridgeName, setCartridgeName, cartridgeKind, setCartridgeKind, cartridgePlastic, setCartridgePlastic, cartridgeArtwork, setCartridgeArtwork,
    setCartridgeAnimationKey, hideSaveTooltip, offerSaveTooltip,
  } = cartridge;
  const { setSaveStatus, readStoredBattery, refreshSaveSlots, saveBattery, keepPlace } = storage;
  const { pauseGame, resumeGame } = pause;
  const { runChange, navigationLocked, isChanging } = motion;
  const { updateShelf, setLibraryStatus, setActiveLibraryId } = library;
  const { startAudio, flushAudio } = audio;
  const { clearLcd, presentFrame } = display;

  const insertCartridge = useCallback(async (entry, source, drop) => {
    const switchRun = cartridgeSwitchRunRef.current + 1;
    cartridgeSwitchRunRef.current = switchRun;
    const switchIsCurrent = () => cartridgeSwitchRunRef.current === switchRun;
    const previousVisual = {
      artwork: cartridgeArtwork,
      kind: cartridgeKind,
      plastic: cartridgePlastic,
      name: cartridgeName,
      present: cartridgePresent,
    };
    const previousStatus = status;
    const previousPauseReason = pausedRef.current ? pauseReasonRef.current : null;
    const hadRunningCartridge = Boolean(runningRef.current && romRef.current);
    const powerDownStarted = window.performance.now();
    const rig = deviceRigRef.current;
    if (rig && cartridgePresent) rig.dataset.returning = "true";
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
    cancelInsertion();
    hideSaveTooltip();

    try {
      const key = entry.id;
      const rom = source ?? (await getLibraryRom(key))?.rom;
      if (!switchIsCurrent()) return;
      if (!rom) throw new Error("This cartridge is no longer in the library.");
      const bytes = new Uint8Array(rom);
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
        await waitForMotion(remainingPowerFade);
      }
      if (!switchIsCurrent()) return;

      // The console takes a cartridge lying square on.
      await whenLevel();
      if (!switchIsCurrent()) return;

      if (nextModel !== model) {
        const swapping = captureConsoleSwap({ cartridgeLeaves: true });
        modelRef.current = nextModel;
        setModelState(nextModel);
        if (swapping) {
          // The old cartridge leaves with its console. The new one hovers
          // until the GBC has landed.
          setCartridgePresent(false);
          await swapping;
          if (!switchIsCurrent()) return;
        }
      } else if (cartridgePresent) {
        await returnCartridge(rig);
        if (!switchIsCurrent()) return;
      }
      if (rig) delete rig.dataset.returning;

      setCartridgeName((entry.title || safeFileStem(fileName).replace(/-/g, " ")).toUpperCase());
      setCartridgeKind(system);
      setCartridgePlastic(cartPlastic(bytes));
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
      await startInsertion();
      if (!switchIsCurrent()) return;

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
      clearLcd(nextModel);

      if (!powerOnCartridge(session, emulator, setMessage, { resume: Boolean(resumePoint) })) {
        cartridgeSwitchingRef.current = false;
        cartridgeStartingRef.current = false;
        pauseOnStartupRef.current = false;
        setCartridgeSwitching(false);
        setCartridgeStarting(false);
        revealCartridgeScreen();
        return;
      }

      resumeGame();
      if (resumePoint) {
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
          updateShelf({ ...entry, battery: Boolean(header.battery), lastPlayedAt: now });
        } else {
          const stored = await putLibraryRom(createLibraryRecord({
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
          updateShelf(stored);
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
      cancelInsertion();
      setCartridgeArtwork(previousVisual.artwork);
      setCartridgeKind(previousVisual.kind);
      setCartridgePlastic(previousVisual.plastic);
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
      if (rig && switchIsCurrent()) delete rig.dataset.returning;
      flight?.dispose();
    }
  }, [
    autoSwitchToGbc,
    cancelInsertion,
    startInsertion,
    cartridgeArtwork,
    cartridgeKind,
    cartridgePlastic,
    cartridgeName,
    cartridgePresent,
    captureConsoleSwap,
    clearLcd,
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
    updateShelf,
    refreshSaveSlots,
    revealCartridgeScreen,
    saveBattery,
    startAudio,
    status,
  ]);

  const loadLibraryRom = useCallback((entry, drop = null) => {
    if (
      navigationLocked
      || isChanging()
      || cartridgeSwitchingRef.current
      || cartridgeStartingRef.current
      || !entry?.id
    ) return;
    const source = entry.builtIn ? readBuiltInRom(entry) : entry.rom;
    const chip = source ? unsupportedChip(new Uint8Array(source)) : entry.unsupported;
    if (chip) {
      setUnsupportedCart({
        chip,
        title: entry.title,
        detail: romRef.current ? "The game in the console has not been touched." : "",
      });
      return false;
    }
    insertCartridge(entry, source, drop);
  }, [insertCartridge, isChanging, navigationLocked]);

  const dropCartridge = useCallback((entry, drop) => {
    if (navigationLocked || cartridgePresent) return false;
    // An unsupported cartridge goes back to the shelf.
    return loadLibraryRom(entry, drop) !== false;
  }, [cartridgePresent, loadLibraryRom, navigationLocked]);

  const ejectCartridge = () => runChange("eject", async () => {
    if (!saveDrawerOpen || !romRef.current || cartridgeSwitchingRef.current || cartridgeStartingRef.current) return;
    const current = emulatorRef.current;
    // Take both from the same moment, before anything waits.
    const savingBattery = saveBattery();
    const keepingPlace = keepPlace();
    if (!await savingBattery) {
      setSaveFeedback({ slot: "Battery save failed. Cartridge still inserted." });
      return;
    }
    const placeKept = await keepingPlace;
    if (emulatorRef.current !== current || !romRef.current || cartridgeSwitchingRef.current || cartridgeStartingRef.current) return;
    cartridgeSwitchingRef.current = true;
    cartridgeSwitchRunRef.current += 1;
    cancelInsertion();
    setCartridgeSwitching(true);
    try {
      await removeCartridge(placeKept);
    } finally {
      // Whatever goes wrong, the desk must never stay locked.
      cartridgeSwitchingRef.current = false;
      setCartridgeSwitching(false);
      revealCartridgeScreen();
    }
  });

  const removeCartridge = async (placeKept) => {
    setCartridgeHovered(false);
    runningRef.current = false;
    setRunning(false);
    pauseOnStartupRef.current = false;
    updateResumeOffer(null);
    resumeGame();
    flushAudio();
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
