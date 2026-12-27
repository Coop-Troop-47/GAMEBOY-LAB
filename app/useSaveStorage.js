import { useCallback, useEffect, useRef, useState } from "react";
import { packResumePoint } from "./lib/resumePoint";
import { saveStore } from "./lib/saveStore";
import { base64ToBytes, bytesToBase64 } from "./lib/stateCodec";

// Everything written without asking: the cartridge's own save and the place
// the player left off.
export function useSaveStorage({ session, offerResume }) {
  const { emulatorRef, romRef, romKeyRef, boot, runningRef, resumeOfferRef } = session;
  const keptPlaceRef = useRef({});
  // Stays up until saving works again or the player closes it.
  const [saveWarning, setSaveWarning] = useState("");
  const saveFailingRef = useRef(false);
  const restoringRef = useRef(false);
  const [saveSlots, setSaveSlots] = useState(() => saveStore.slots(""));
  const [saveDataRevision, setSaveDataRevision] = useState(0);
  const [saveStatus, setSaveStatus] = useState("NO CARTRIDGE");

  const readStoredBattery = useCallback((key) => {
    if (!key) return null;
    try {
      const saved = saveStore.battery(key);
      if (!saved) return null;
      if (!saved.startsWith("{")) return base64ToBytes(saved);
      const parsed = JSON.parse(saved);
      return {
        ram: base64ToBytes(parsed.ram),
        rtc: parsed.rtc ?? null,
      };
    } catch {
      return null;
    }
  }, []);

  const refreshSaveSlots = useCallback((key = romKeyRef.current) => {
    setSaveSlots(saveStore.slots(key));
  }, []);

  useEffect(() => {
    saveStore.open().then(() => {
      setSaveDataRevision((value) => value + 1);
      if (saveStore.importFailed) {
        setSaveWarning("Some saves could not be moved to larger storage. They still work from the old one. Download a backup from Options, under System.");
      }
    });
  }, []);

  // Resolves to false when progress exists only in memory. The work up to the
  // first storage request is synchronous, so it also runs as the page closes.
  const saveBattery = useCallback(async () => {
    // A restore is replacing every save. The running game must not undo it.
    if (restoringRef.current) return true;
    const emulator = emulatorRef.current;
    const key = romKeyRef.current;
    // A cartridge clock needs a first record even before the game saves.
    const changed = emulator.batteryDirty || (emulator.hasRTC && !saveStore.hasBattery(key));
    try {
      if (key && emulator.hasBattery && changed) {
        const battery = emulator.exportBatteryState();
        const firstSave = !saveStore.hasBattery(key);
        emulator.markBatterySaved();
        await saveStore.writeBattery(key, JSON.stringify({
          version: 2,
          ram: bytesToBase64(battery.ram),
          rtc: battery.rtc,
        }));
        if (romKeyRef.current === key) setSaveStatus("AUTO-SAVED");
        if (firstSave) setSaveDataRevision((value) => value + 1);
      } else if (saveStore.pending.size) {
        await saveStore.retry();
      }
      if (saveFailingRef.current) {
        saveFailingRef.current = false;
        setSaveWarning("");
        if (romKeyRef.current === key) setSaveStatus("AUTO-SAVED");
      }
      return true;
    } catch (error) {
      // Failed storage must never interrupt emulation.
      const full = error?.name === "QuotaExceededError";
      if (romKeyRef.current === key) setSaveStatus(full ? "STORAGE FULL" : "SAVE FAILED");
      if (!saveFailingRef.current) {
        saveFailingRef.current = true;
        setSaveWarning(`${full ? "Browser storage is full." : "The browser refused to store your save."} In-game progress is not being saved. Click the cartridge to download its .sav file.`);
      }
      return false;
    }
  }, []);

  // Resolves to false when the place in the game could not be kept. Like
  // saveBattery, it starts writing before it returns.
  const keepPlace = useCallback(async () => {
    const emulator = emulatorRef.current;
    const key = romKeyRef.current;
    // Until the start-up sequence ends there is nothing new, so the earlier
    // place stays. That also covers a question nobody has answered.
    if (!offerResume || !key || !runningRef.current || resumeOfferRef.current || restoringRef.current
      || emulator.bootEnabled || boot.active) return true;
    const last = keptPlaceRef.current;
    if (last.emulator === emulator && last.cycles === emulator.cycles && last.frame === emulator.frameNumber) return true;
    const kept = { emulator, cycles: emulator.cycles, frame: emulator.frameNumber };
    keptPlaceRef.current = kept;
    try {
      await saveStore.writeResume(key, packResumePoint(emulator, key));
      return true;
    } catch {
      if (keptPlaceRef.current === kept) keptPlaceRef.current = {};
      return false;
    }
  }, [offerResume]);

  useEffect(() => {
    let ticks = 0;
    const save = () => {
      saveBattery();
      // A page can close before its last write lands, so never be more than
      // 30 seconds behind.
      ticks += 1;
      if (ticks % 6 === 0) keepPlace();
    };
    const saveAll = () => {
      saveBattery();
      keepPlace();
    };
    const saveHidden = () => {
      if (document.hidden) saveAll();
    };
    const guardClose = (event) => {
      saveAll();
      if (!runningRef.current || !romRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guardClose);
    window.addEventListener("pagehide", saveAll);
    document.addEventListener("visibilitychange", saveHidden);
    const timer = window.setInterval(save, 5000);
    return () => {
      window.removeEventListener("beforeunload", guardClose);
      window.removeEventListener("pagehide", saveAll);
      document.removeEventListener("visibilitychange", saveHidden);
      window.clearInterval(timer);
    };
  }, [keepPlace, saveBattery]);

  return {
    restoringRef, saveWarning, setSaveWarning, saveSlots, setSaveSlots, saveDataRevision, setSaveDataRevision,
    saveStatus, setSaveStatus, readStoredBattery, refreshSaveSlots, saveBattery, keepPlace,
  };
}
