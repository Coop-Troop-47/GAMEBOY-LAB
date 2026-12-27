import { useCallback, useRef, useState } from "react";
import { BootSequence } from "./lib/bootSequence";
import { FrameClock } from "./lib/frameClock";
import { EMPTY_DIAGNOSTICS, EMPTY_INFO, createEmulator } from "./lib/session";

// The machine on the desk: its core, its cartridge image and what React shows
// of both. The refs change at once, so callbacks can read them between renders.
export function useSession(compatibilityPalette) {
  const emulatorRef = useRef(null);
  if (emulatorRef.current == null) emulatorRef.current = createEmulator("dmg", compatibilityPalette);
  const romRef = useRef(null);
  const romKeyRef = useRef("");
  const romNameRef = useRef("game");

  const [boot] = useState(() => new BootSequence());
  const [clock] = useState(() => new FrameClock());

  const runningRef = useRef(false);
  const pausedRef = useRef(false);
  const pauseReasonRef = useRef(null);
  const modelRef = useRef("dmg");
  const titleRef = useRef(EMPTY_INFO.title);

  const [model, setModelState] = useState("dmg");
  const [info, setInfo] = useState(EMPTY_INFO);
  const [status, setStatus] = useState("Awaiting cartridge");
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [pauseReason, setPauseReason] = useState(null);
  const [diagnostics, setDiagnostics] = useState(EMPTY_DIAGNOSTICS);

  // Set while the screen asks whether to resume. The emulator already holds
  // the saved moment, frozen, so the picture behind the question is real.
  const [resumeOffer, setResumeOffer] = useState(null);
  const resumeOfferRef = useRef(null);
  const updateResumeOffer = useCallback((next) => {
    resumeOfferRef.current = next;
    setResumeOffer(next);
  }, []);

  return {
    emulatorRef, romRef, romKeyRef, romNameRef, boot, clock,
    runningRef, pausedRef, pauseReasonRef, modelRef, titleRef, resumeOfferRef,
    model, setModelState, info, setInfo, status, setStatus, running, setRunning, paused, setPaused,
    pauseReason, setPauseReason, diagnostics, setDiagnostics, resumeOffer, updateResumeOffer,
  };
}
