import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import { drawBootScreen, framebufferHasVisibleDetail } from "./lib/screenScenes";
import { modelLabel } from "./lib/format";
import { FRAME_SKIP_PRESETS, CATCH_UP_BUDGETS } from "./lib/presets";

export function useFrameLoop({
  active, held, emulatorRef, runningRef, pausedRef, cartridgeSwitchingRef, cartridgeStartingRef,
  pauseOnStartupRef, clock, boot, audio, display, title, preferences, showTechnicalReadout,
  finishCartridgeStartup, revealCartridgeScreen, setDiagnostics, setStatus,
  pollGamepads,
}) {
  const { frameSkip, catchUpBudget } = preferences;
  const { presentFrame, uploadSoftwareScreen, releaseDisplayTransition, sourceCanvasRef } = display;
  const { enqueueAudio, audioRef } = audio;
  const previousSkip = useRef(frameSkip);

  useLayoutEffect(() => {
    if (previousSkip.current === frameSkip) return;
    previousSkip.current = frameSkip;
    clock.resetPresentation();
    presentFrame();
  }, [frameSkip, clock, presentFrame]);

  // Carry on from the same moment afterwards, in the game or its boot screen.
  useLayoutEffect(() => {
    if (!held) return;
    const start = window.performance.now();
    return () => {
      const now = window.performance.now();
      boot.start += now - start;
      clock.reset(now);
    };
  }, [held, boot, clock]);

  // Read current settings without restarting the animation or losing timing data.
  const tick = useEffectEvent((context, fps) => {
    // A drawer or cartridge change can start before React commits the update.
    if (cartridgeSwitchingRef.current) return;
    if (!runningRef.current || pausedRef.current) return;
    pollGamepads();
    const emulator = emulatorRef.current;
    const hostTime = window.performance.now();
    // Every picture shown takes the covers off. A menu or a loaded state can
    // end the start-up early, and a cover left behind would hide the game.
    const uncover = () => {
      releaseDisplayTransition();
      revealCartridgeScreen();
    };

    if (boot.active) {
      const progress = (Date.now() - boot.start) / 1850;
      drawBootScreen(context, emulator.model, Math.min(1, progress), title);
      if (!boot.pending || progress >= 0.02) {
        uploadSoftwareScreen(boot.pending);
        uncover();
        if (boot.pending) finishCartridgeStartup();
        boot.waitForPicture(false);
      }
      if (progress >= 1) {
        boot.active = false;
        setStatus(`${modelLabel(emulator.model)} · running`);
        clock.reset(hostTime);
      }
      return;
    }

    const limit = CATCH_UP_BUDGETS[catchUpBudget].milliseconds;
    const frames = clock.advance(emulator, hostTime, limit);
    fps.frames += frames;
    if (frames) {
      // The new core has now executed its first complete frame. The LCD is
      // already a model-correct blank substrate. If a drawer opened during
      // insertion, show this safe BIOS frame first and then honour its queued
      // pause without carrying startup audio into the later resume.
      const pauseAfterStartupFrame = (
        cartridgeStartingRef.current
        && pauseOnStartupRef.current
      );
      if (pauseAfterStartupFrame) {
        boot.waitForPicture(false);
        presentFrame({ resetHistory: true });
        releaseDisplayTransition();
      }
      if (cartridgeStartingRef.current) {
        finishCartridgeStartup();
      }
      if (pauseAfterStartupFrame) {
        emulator.drainAudio();
        clock.lastPresent = hostTime;
        return;
      }
      const skipPreset = FRAME_SKIP_PRESETS[frameSkip] ?? FRAME_SKIP_PRESETS.off;
      let shouldPresent = clock.shouldPresent(frames, skipPreset.frames);
      if (boot.pending) {
        boot.waited += frames;
        const presentationReady = (
          framebufferHasVisibleDetail(emulator.framebuffer)
          || boot.waited >= 90
        );
        if (shouldPresent && presentationReady) {
          boot.waitForPicture(false);
          presentFrame({ resetHistory: true });
          uncover();
        } else {
          shouldPresent = false;
        }
      } else if (shouldPresent) {
        presentFrame();
        uncover();
      }
      if (shouldPresent) {
        clock.lastPresent = hostTime;
      }
      fps.presented += shouldPresent ? 1 : 0;
      fps.skipped += Math.max(0, frames - (shouldPresent ? 1 : 0));
      if (boot.native && !emulator.bootEnabled) {
        boot.native = false;
        setStatus(`${modelLabel(emulator.model)} · running`);
      }
      const audio = emulator.drainAudio();
      enqueueAudio(audio);
    }
    if (!fps.start) fps.start = hostTime;
    if (hostTime - fps.start >= 500) {
      const seconds = (hostTime - fps.start) / 1000;
      const intervalAudioPeak = audioRef.current.maxPeak;
      audioRef.current.maxPeak = 0;
      if (showTechnicalReadout) {
        const debug = emulator.getDebugState();
        setDiagnostics({
          fps: (fps.frames / seconds).toFixed(1),
          presentedFps: (fps.presented / seconds).toFixed(1),
          skippedFps: (fps.skipped / seconds).toFixed(1),
          frame: debug.frame,
          pc: debug.pc.toString(16).padStart(4, "0").toUpperCase(),
          ly: debug.ly,
          ppu: debug.mode,
          runs: debug.runFrameCalls,
          audioBuffered: Math.max(0, audioRef.current.buffered),
          audioPeak: intervalAudioPeak,
          audioUnderruns: audioRef.current.underruns,
          audioOverruns: audioRef.current.overruns,
          audioMode: audioRef.current.mode ?? "off",
          audioPlaybackRate: audioRef.current.playbackRate ?? 1,
          audioSampleRate: audioRef.current.context?.sampleRate
            ?? emulator.audioRate
            ?? 48000,
        });
      }
      fps.start = hostTime;
      fps.frames = fps.presented = fps.skipped = 0;
    }
  });

  useEffect(() => {
    if (!active) return;
    const context = sourceCanvasRef.current?.getContext("2d", { alpha: false });
    if (!context) return;

    // A new sample starts after every pause so idle time never lowers the readout.
    const fps = { start: 0, frames: 0, presented: 0, skipped: 0 };
    let request;
    const frame = () => {
      request = requestAnimationFrame(frame);
      tick(context, fps);
    };
    request = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(request);
  }, [active, sourceCanvasRef]);
}
