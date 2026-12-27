import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { powerOnCartridge } from "./lib/bootSequence";
import { GAMEBOY_HEIGHT, GAMEBOY_WIDTH } from "./lib/gameboy";
import { downloadBytes, safeFileStem } from "./lib/download";
import { modelLabel } from "./lib/format";
import { createSaveArchive, describeSkipped, parseSaveArchive, replaceSaveArchive } from "./lib/saveArchive";
import { decodeSaveFile, encodeSaveFile } from "./lib/saveFile";
import { libraryRamSizes } from "./lib/saveSlots";
import { saveStore } from "./lib/saveStore";
import { decodeStateValue, encodeStateValue } from "./lib/stateCodec";

// One frozen instant of a game, with the picture that was on its LCD.
function takeMoment(emulator) {
  const snapshot = emulator.exportState();
  if (!snapshot) return null;
  let preview = "";
  try {
    // Draw the thumbnail from the framebuffer in the snapshot itself. The LCD
    // on the desk carries its own grid, ghosting and scale.
    const canvas = document.createElement("canvas");
    canvas.width = GAMEBOY_WIDTH;
    canvas.height = GAMEBOY_HEIGHT;
    const context = canvas.getContext("2d", { alpha: false });
    const image = context.createImageData(GAMEBOY_WIDTH, GAMEBOY_HEIGHT);
    image.data.set(snapshot.memory.framebuffer);
    context.putImageData(image, 0, 0);
    preview = canvas.toDataURL("image/png");
  } catch {
    // The state is still good without its picture.
  }
  return { emulator, snapshot, preview, model: snapshot.model, title: snapshot.title };
}

// Everything the player saves, loads or backs up by hand.
export function useSaveCenter({
  session, cartridgeSwitchingRef, storage, pause, audio, display, libraryRoms, newEmulator,
  anyDrawerOpen, pauseOnMenu, saveDrawerOpen, setMessage,
}) {
  const {
    emulatorRef, romRef, romKeyRef, romNameRef, boot, runningRef, pausedRef, pauseReasonRef, modelRef, titleRef,
    setModelState, info, setInfo, setStatus, setRunning, setPaused, setPauseReason,
  } = session;
  const {
    restoringRef, setSaveSlots, setSaveDataRevision, setSaveStatus, readStoredBattery, refreshSaveSlots, saveBattery,
  } = storage;
  const { pauseGame, resumeGame, dropResumeOffer } = pause;
  const { flushAudio } = audio;
  const { clearLcd, presentFrame } = display;

  const [backupStatus, setBackupStatus] = useState("READY");
  const [confirmingSlot, setConfirmingSlot] = useState(null);
  const [pendingRestore, setPendingRestore] = useState(null);
  const [saveFeedback, setSaveFeedback] = useState(null);
  useEffect(() => {
    if (!saveFeedback) return;
    if (!saveDrawerOpen) {
      setSaveFeedback(null);
      return;
    }
    const timer = window.setTimeout(() => setSaveFeedback(null), 3500);
    return () => window.clearTimeout(timer);
  }, [saveDrawerOpen, saveFeedback]);

  // The moment the save menu opened at. Every state saved before it closes is
  // this one, however long the player takes to choose a slot.
  const momentRef = useRef(null);
  const [saveMoment, setSaveMoment] = useState(null);
  const holdMoment = useCallback(() => {
    momentRef.current = takeMoment(emulatorRef.current);
    setSaveMoment(momentRef.current);
    return momentRef.current;
  }, []);
  useLayoutEffect(() => {
    if (!saveDrawerOpen) return undefined;
    holdMoment();
    return () => {
      momentRef.current = null;
      setSaveMoment(null);
    };
  }, [holdMoment, saveDrawerOpen]);

  // Saving and loading resolve to true when they worked.
  const saveStateSlot = useCallback(async (slot) => {
    const emulator = emulatorRef.current;
    const held = momentRef.current;
    const moment = held?.emulator === emulator ? held : saveDrawerOpen ? holdMoment() : takeMoment(emulator);
    const key = romKeyRef.current;
    if (!moment || !key) return;
    const { snapshot, preview } = moment;
    const savedAt = Date.now();
    try {
      await saveStore.writeState(key, slot, JSON.stringify({
        version: 1,
        romKey: key,
        title: snapshot.title,
        model: snapshot.model,
        savedAt,
        preview,
        state: encodeStateValue(snapshot),
      }));
      setSaveDataRevision((value) => value + 1);
      if (romKeyRef.current !== key) return;
      setSaveSlots(slots => Array.from({ length: Math.max(slots.length, slot + 1) }, (_, index) => index === slot
        ? { savedAt, model: snapshot.model, title: snapshot.title, preview }
        : slots[index] ?? null));
      setConfirmingSlot(null);
      setSaveFeedback({ slot: `Slot ${slot + 1} saved.` });
      return true;
    } catch (error) {
      if (romKeyRef.current !== key) return;
      setSaveFeedback({ slot: error?.name === "QuotaExceededError"
        ? "Browser storage is full. Clear a state or download the cartridge save."
        : `Slot ${slot + 1} was not saved. The browser refused to store it.` });
    }
  }, [holdMoment, saveDrawerOpen]);

  const loadStateSlot = useCallback(async (slot) => {
    const key = romKeyRef.current;
    if (!romRef.current || !key) return;
    try {
      const moment = momentRef.current;
      const raw = await saveStore.readState(key, slot);
      if (moment !== momentRef.current || romKeyRef.current !== key || cartridgeSwitchingRef.current || restoringRef.current) return;
      if (!raw) throw new Error("This save state could not be found.");
      const stored = JSON.parse(raw);
      if (stored.romKey !== romKeyRef.current) throw new Error("This state belongs to another cartridge.");
      const snapshot = decodeStateValue(stored.state);
      // Decode into a separate machine. A rejected state must never change
      // the live CPU, mapper, active model or cartridge memory.
      if (!["dmg", "cgb"].includes(snapshot.model)) throw new Error("Unknown save state model.");
      const emulator = newEmulator(snapshot.model);
      emulator.loadROM(romRef.current, readStoredBattery(romKeyRef.current));
      if (!emulator.importState(snapshot)) throw new Error("This state is incompatible with the loaded cartridge.");
      // Keep the player's live input, even if the slot was saved mid-press.
      emulator.joypad = emulatorRef.current.joypad;
      emulatorRef.current = emulator;
      if (momentRef.current) holdMoment();
      dropResumeOffer();
      if (snapshot.model !== modelRef.current) {
        modelRef.current = snapshot.model;
        setModelState(snapshot.model);
        setInfo({ ...emulator.header, title: titleRef.current || emulator.header.title });
      }

      flushAudio();
      boot.reset(emulator.bootEnabled);

      runningRef.current = true;
      setRunning(true);
      if (anyDrawerOpen && pauseOnMenu) pauseGame("menu");
      else resumeGame();
      presentFrame({ resetHistory: true });
      setStatus(`${modelLabel(snapshot.model)} · state ${slot + 1}`);
      return true;
    } catch (error) {
      setSaveFeedback({ slot: error instanceof Error ? error.message : "Unable to load this save state." });
    }
  }, [
    presentFrame,
    anyDrawerOpen,
    newEmulator,
    flushAudio,
    holdMoment,
    pauseGame,
    pauseOnMenu,
    readStoredBattery,
    resumeGame,
  ]);

  const clearStateSlot = useCallback(async (slot) => {
    if (confirmingSlot !== slot) {
      setConfirmingSlot(slot);
      return;
    }
    const key = romKeyRef.current;
    if (!key || restoringRef.current) return;
    try {
      await saveStore.removeState(key, slot);
      setSaveDataRevision((value) => value + 1);
      if (romKeyRef.current !== key) return;
      setSaveSlots(slots => slots.map((existing, index) => index === slot ? null : existing));
      setSaveFeedback({ slot: `Slot ${slot + 1} cleared.` });
    } catch {
      setSaveFeedback({ slot: "Unable to clear that save state." });
    }
    setConfirmingSlot(null);
  }, [confirmingSlot]);

  const downloadCartridgeSave = useCallback(() => {
    const emulator = emulatorRef.current;
    const battery = emulator.exportBatteryState();
    if (!battery) return;
    saveBattery();
    downloadBytes(encodeSaveFile(battery, emulator.latchedRTC), `${safeFileStem(romNameRef.current)}.sav`);
    setSaveFeedback({ battery: battery.rtc
      ? "Cartridge save downloaded, with its clock."
      : "Cartridge save downloaded." });
  }, [saveBattery]);

  const importCartridgeSave = useCallback(async (file) => {
    if (!file || !info.battery) return;
    try {
      const emulator = emulatorRef.current;
      const save = decodeSaveFile(new Uint8Array(await file.arrayBuffer()));
      if (emulatorRef.current !== emulator || cartridgeSwitchingRef.current || restoringRef.current) return;
      if (!emulator.importBattery(save)) {
        const needed = emulator.eram.length;
        setSaveFeedback({ battery: !file.size
          ? "That .sav file is empty. Your save has not been changed."
          : save.ram.length < needed
            ? `That .sav file is too small for this cartridge (${save.ram.length.toLocaleString()} of ${needed.toLocaleString()} bytes). Your save has not been changed.`
            : "That .sav file does not fit this cartridge. Your save has not been changed." });
        return;
      }
      if (momentRef.current) holdMoment();
      if (!await saveBattery()) {
        setSaveFeedback({ battery: "Save loaded into memory only. The browser could not store it." });
        return;
      }
      setSaveStatus("IMPORTED");
      const imported = !info.rtc
        ? "Save imported."
        : save.rtc
          ? "Save and clock imported."
          : "Save imported. The file has no clock, so the current one was kept.";
      setSaveFeedback({ battery: `${imported} Reset the game if needed.` });
    } catch {
      setSaveFeedback({ battery: "Unable to import that .sav file." });
    }
  }, [holdMoment, info.battery, info.rtc, saveBattery]);

  const downloadAllSaves = useCallback(async () => {
    try {
      await saveBattery();
      const titleByRomKey = new Map(
        libraryRoms.map((entry) => [entry.id, entry.title]),
      );
      const { archive, summary } = createSaveArchive(await saveStore.records(), titleByRomKey);
      const timestamp = archive.createdAt.replace(/[:.]/g, "-");
      downloadBytes(
        JSON.stringify(archive, null, 2),
        `gameboy-lab-saves-${timestamp}.json`,
        "application/json",
      );
      setBackupStatus(`${summary.games} GAMES · ${summary.records} RECORDS`);
      setMessage(
        `Downloaded ${summary.batterySaves} cartridge saves and ${summary.saveStates} save states.`,
      );
    } catch (error) {
      setBackupStatus("BACKUP FAILED");
      setMessage(error instanceof Error ? error.message : "Unable to create the save backup.");
    }
  }, [libraryRoms, saveBattery]);

  const prepareSaveRestore = useCallback(async (file) => {
    if (!file) return;
    try {
      const parsed = parseSaveArchive(await file.text(), libraryRamSizes(libraryRoms));
      if (runningRef.current) pauseGame("safety");
      setPendingRestore({
        ...parsed,
        fileName: file.name,
      });
      setBackupStatus("CONFIRM RESTORE");
    } catch (error) {
      setPendingRestore(null);
      setBackupStatus("INVALID BACKUP");
      setMessage(error instanceof Error ? error.message : "Unable to read that backup.");
    }
  }, [libraryRoms, pauseGame]);

  const cancelSaveRestore = useCallback(() => {
    if (restoringRef.current) return;
    setPendingRestore(null);
    setBackupStatus("RESTORE CANCELLED");
    if (pauseReasonRef.current === "safety") resumeGame("safety");
  }, [resumeGame]);

  const restoreAllSaves = useCallback(async () => {
    if (!pendingRestore || restoringRef.current) return;
    restoringRef.current = true;
    setBackupStatus("RESTORING");
    try {
      const summary = await replaceSaveArchive(saveStore, pendingRestore.archive, libraryRamSizes(libraryRoms), pendingRestore.skipped);
      refreshSaveSlots();
      setSaveDataRevision((value) => value + 1);
      let started = false;
      if (romRef.current) {
        const displayTitle = titleRef.current;
        const currentModel = modelRef.current;
        const restoredBattery = readStoredBattery(romKeyRef.current);
        const emulator = newEmulator(currentModel);
        const header = emulator.loadROM(romRef.current, restoredBattery);
        emulatorRef.current = emulator;
        dropResumeOffer();
        setInfo({ ...header, title: displayTitle || header.title });
        setSaveStatus(header.battery
          ? restoredBattery ? "RESTORED" : "READY"
          : "NOT SUPPORTED");
        flushAudio();
        clearLcd(currentModel);
        started = powerOnCartridge(session, emulator, setMessage);
      }
      setPendingRestore(null);
      setBackupStatus(`${summary.games} GAMES RESTORED`);
      if (!romRef.current || started) setMessage(
        `Replaced local save data with ${summary.batterySaves} cartridge saves and ${summary.saveStates} save states.${
          pendingRestore.skipped.length ? ` Skipped: ${describeSkipped(pendingRestore.skipped)}.` : ""}`,
      );
      if (started && anyDrawerOpen && pauseOnMenu && (!pausedRef.current || pauseReasonRef.current === "safety")) {
        pausedRef.current = true;
        pauseReasonRef.current = "menu";
        setPaused(true);
        setPauseReason("menu");
      } else if (pauseReasonRef.current === "safety") {
        resumeGame("safety");
      }
    } catch (error) {
      setBackupStatus("RESTORE FAILED");
      setMessage(error instanceof Error ? error.message : "Unable to restore that backup.");
    } finally {
      restoringRef.current = false;
    }
  }, [
    anyDrawerOpen,
    newEmulator,
    flushAudio,
    pauseOnMenu,
    pendingRestore,
    clearLcd,
    libraryRoms,
    readStoredBattery,
    refreshSaveSlots,
    resumeGame,
  ]);

  return {
    saveMoment, saveFeedback, setSaveFeedback, backupStatus, confirmingSlot, setConfirmingSlot,
    pendingRestore, saveStateSlot, loadStateSlot, clearStateSlot, downloadCartridgeSave, importCartridgeSave,
    downloadAllSaves, prepareSaveRestore, cancelSaveRestore, restoreAllSaves,
  };
}
