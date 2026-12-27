import { useCallback, useEffect } from "react";

// Why the game is standing still. Each reason only ends its own pause.
export function usePause({ session, flushAudio, anyDrawerOpen, pauseOnMenu, backgroundPause }) {
  const {
    clock, runningRef, pausedRef, pauseReasonRef, modelRef, titleRef, resumeOfferRef,
    model, info, running, paused, setPaused, setPauseReason, updateResumeOffer,
  } = session;

  const pauseGame = useCallback((reason = "manual") => {
    if (!runningRef.current || pausedRef.current) return false;
    pausedRef.current = true;
    pauseReasonRef.current = reason;
    setPaused(true);
    setPauseReason(reason);
    flushAudio();
    return true;
  }, [flushAudio]);

  const resumeGame = useCallback((expectedReason = null) => {
    if (expectedReason && pauseReasonRef.current !== expectedReason) return false;
    pausedRef.current = false;
    pauseReasonRef.current = null;
    clock.reset(window.performance.now());

    setPaused(false);
    setPauseReason(null);
    return true;
  }, []);

  const dropResumeOffer = useCallback(() => {
    if (!resumeOfferRef.current) return;
    updateResumeOffer(null);
    resumeGame("resume");
  }, [resumeGame, updateResumeOffer]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        if (backgroundPause) pauseGame("hidden");
        return;
      }
      if (pauseReasonRef.current !== "hidden") return;
      if (anyDrawerOpen && pauseOnMenu) {
        pauseReasonRef.current = "menu";
        setPauseReason("menu");
      } else {
        resumeGame("hidden");
      }
    };
    if (!backgroundPause && pauseReasonRef.current === "hidden") resumeGame("hidden");
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [anyDrawerOpen, backgroundPause, pauseGame, pauseOnMenu, resumeGame]);

  useEffect(() => {
    runningRef.current = running;
    pausedRef.current = paused;
    modelRef.current = model;
    titleRef.current = info.title;
  }, [running, paused, model, info.title]);

  return { pauseGame, resumeGame, dropResumeOffer };
}
