import { HOLD_MS, INSERTION_MS } from "./lib/seatImpact";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect } from "react";
import { powerOnCartridge } from "./lib/bootSequence";
import { CARTRIDGE_FOLLOW_DELAY } from "./lib/consoleSwap";
import { whenLevel } from "./lib/consoleTilt";
import { modelLabel } from "./lib/format";
import { RESUME_MENU_DURATION } from "./useLcd";

// The question on the LCD when a game was left part way: resume, or power on.
export function useResumeMenu({
  session, cartridge, pause, audio, readStoredBattery, clearLcd, captureConsoleSwap, newEmulator,
  anyDrawerOpen, pauseOnMenu, menuInputRef, setMessage,
}) {
  const {
    emulatorRef, romRef, romKeyRef, modelRef, titleRef, resumeOfferRef,
    setModelState, setInfo, setStatus, resumeOffer, updateResumeOffer,
  } = session;
  const { cartridgeSwitchingRef, setCartridgePreflight } = cartridge;
  const { pauseGame, dropResumeOffer } = pause;
  const { startAudio, flushAudio } = audio;

  const highlightStart = useCallback((choice) => {
    const offer = resumeOfferRef.current;
    if (offer && !offer.leaving && offer.choice !== choice) updateResumeOffer({ ...offer, choice });
  }, [updateResumeOffer]);

  const chooseStart = useCallback(function choose(choice) {
    const offer = resumeOfferRef.current;
    if (!offer || offer.leaving || cartridgeSwitchingRef.current) return;
    startAudio();
    const settling = whenLevel();
    if (settling) {
      settling.then(() => choose(choice));
      return;
    }
    let wait = RESUME_MENU_DURATION;
    if (choice === "resume" && offer.model !== modelRef.current) {
      // Bring back the console the game was on, and let its cartridge seat
      // before time starts again.
      if (captureConsoleSwap()) {
        setCartridgePreflight(true);
        wait = CARTRIDGE_FOLLOW_DELAY + HOLD_MS + INSERTION_MS;
      }
      setModelState(offer.model);
      modelRef.current = offer.model;
      setInfo({ ...emulatorRef.current.header, title: titleRef.current });
    }
    updateResumeOffer({ ...offer, choice, leaving: true, wait });
  }, [captureConsoleSwap, startAudio, updateResumeOffer]);

  // Runs once the menu has dropped away.
  const startChosen = useEffectEvent((choice) => {
    if (!resumeOfferRef.current || cartridgeSwitchingRef.current) return;
    if (choice === "power") {
      const emulator = newEmulator(modelRef.current);
      const header = emulator.loadROM(romRef.current, readStoredBattery(romKeyRef.current));
      emulatorRef.current = emulator;
      setInfo({ ...header, title: titleRef.current || header.title });
      clearLcd(modelRef.current);
      flushAudio();
      if (!powerOnCartridge(session, emulator, setMessage)) {
        dropResumeOffer();
        return;
      }
    } else {
      setStatus(`${modelLabel(modelRef.current)} · running`);
    }
    dropResumeOffer();
    if (anyDrawerOpen && pauseOnMenu) pauseGame("menu");
  });
  const startLeaving = Boolean(resumeOffer?.leaving);
  useEffect(() => {
    if (!startLeaving) return;
    const { choice, wait } = resumeOfferRef.current;
    const timer = window.setTimeout(() => startChosen(choice), wait);
    return () => window.clearTimeout(timer);
  }, [startLeaving]);

  // The console's own buttons work the menu: the D-pad moves, A or Start picks.
  useLayoutEffect(() => {
    menuInputRef.current = !resumeOffer ? null : (button) => {
      if (anyDrawerOpen) return true;
      if (button === "up") highlightStart("resume");
      else if (button === "down") highlightStart("power");
      else if (button === "select") highlightStart(resumeOffer.choice === "resume" ? "power" : "resume");
      else if (button === "a" || button === "start") chooseStart(resumeOffer.choice);
      return true;
    };
  }, [anyDrawerOpen, chooseStart, highlightStart, resumeOffer]);

  return { highlightStart, chooseStart };
}
