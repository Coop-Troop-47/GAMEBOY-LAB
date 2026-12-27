import { useCallback, useEffect, useRef } from "react";
import { GAMEBOY_HEIGHT, GAMEBOY_WIDTH } from "./lib/gameboy";
import { LCDShaderRenderer } from "./lib/lcdShader";
import { drawBlankScreen, drawDropScreen, drawPausedFrame, drawResumeMenu, drawWaitingScreen, PAUSE_STEP_MS, PAUSE_STEPS } from "./lib/screenScenes";

const DMG_LCD_CONTRAST_BASE = 150;
const DMG_SHARP_CONTRAST_BASE = 112;
export const RESUME_MENU_DURATION = 200;
const RESUME_MENU_STEPS = 8;

export function useLcd({
  preferences, emulatorRef, runningRef, modelRef, cartridgeSwitchingRef, model, running, paused,
  pauseReason, dragging, cartridgePresent, cartridgeSwitching, cartridgeBusy,
  cartridgeScreenCovered, excited, resumeOffer,
}) {
  const {
    hints, lcdMode, ghostingEnabled, ghostStrength, dmgContrastAdjustment, cgbColorCorrection,
  } = preferences;
  const canvasRef = useRef(null);
  const transitionCanvasRef = useRef(null);
  const sourceCanvasRef = useRef(null);
  const screenFrameRef = useRef(null);
  const lcdRendererRef = useRef(null);
  const correctedFrameRef = useRef(null);
  const transitionFrameTimerRef = useRef(0);
  const pauseStepRef = useRef(PAUSE_STEPS);
  const dmgContrastBase = lcdMode === "response"
    ? DMG_LCD_CONTRAST_BASE
    : DMG_SHARP_CONTRAST_BASE;
  const menuRevealRef = useRef(0);
  const effectiveDmgContrast = dmgContrastBase + dmgContrastAdjustment;

  const presentFrame = useCallback(({ resetHistory = false } = {}) => {
    const renderer = lcdRendererRef.current;
    if (!renderer) return;
    const emulator = emulatorRef.current;
    let current = emulator.framebuffer;
    if (cgbColorCorrection && modelRef.current === "cgb") {
      if (!correctedFrameRef.current) {
        correctedFrameRef.current = new Uint8ClampedArray(current.length);
      }
      const corrected = correctedFrameRef.current;
      for (let i = 0; i < current.length; i += 4) {
        const red = current[i];
        const green = current[i + 1];
        const blue = current[i + 2];
        corrected[i] = Math.min(255, (red * 26 + green * 4 + blue * 2) >> 5);
        corrected[i + 1] = Math.min(255, (red * 2 + green * 24 + blue * 6) >> 5);
        corrected[i + 2] = Math.min(255, (red * 4 + green * 4 + blue * 24) >> 5);
        corrected[i + 3] = 255;
      }
      current = corrected;
    }
    renderer.uploadFrame(current, { resetHistory });
  }, [cgbColorCorrection]);

  const resetPersistence = useCallback(() => lcdRendererRef.current?.resetPersistence(), []);
  useEffect(() => () => window.clearTimeout(transitionFrameTimerRef.current), []);

  const captureDisplayTransition = useCallback(() => {
    const source = canvasRef.current;
    const transition = transitionCanvasRef.current;
    if (!source || !transition) return;
    window.clearTimeout(transitionFrameTimerRef.current);
    try {
      lcdRendererRef.current?.render();
      transition.width = source.width;
      transition.height = source.height;
      const context = transition.getContext("2d", { alpha: false });
      context.drawImage(source, 0, 0, transition.width, transition.height);
      transition.classList.remove("is-fading");
      transition.classList.add("is-active");
    } catch {
      transition.classList.remove("is-active", "is-fading");
    }
  }, []);

  const releaseDisplayTransition = useCallback(() => {
    const transition = transitionCanvasRef.current;
    if (!transition?.classList.contains("is-active") || transition.classList.contains("is-fading")) return;
    window.requestAnimationFrame(() => {
      transition.classList.add("is-fading");
      window.clearTimeout(transitionFrameTimerRef.current);
      transitionFrameTimerRef.current = window.setTimeout(() => {
        transition.classList.remove("is-active", "is-fading");
        const context = transition.getContext("2d");
        context?.clearRect(0, 0, transition.width, transition.height);
      }, 190);
    });
  }, []);

  const clearDisplayTransition = useCallback(() => {
    window.clearTimeout(transitionFrameTimerRef.current);
    transitionFrameTimerRef.current = 0;
    const transition = transitionCanvasRef.current;
    if (!transition) return;
    transition.classList.remove("is-active", "is-fading");
    const context = transition.getContext("2d");
    context?.clearRect(0, 0, transition.width, transition.height);
  }, []);

  const uploadSoftwareScreen = useCallback((resetHistory = false) => {
    const source = sourceCanvasRef.current;
    const renderer = lcdRendererRef.current;
    if (!source || !renderer) return;
    const context = source.getContext("2d", { alpha: false });
    renderer.uploadFrame(
      context.getImageData(0, 0, GAMEBOY_WIDTH, GAMEBOY_HEIGHT).data,
      { resetHistory },
    );
  }, []);

  // A stopped or paused core may not supply a fresh frame for some time.
  const clearLcd = useCallback((nextModel) => {
    const context = sourceCanvasRef.current?.getContext("2d", { alpha: false });
    if (!context) return;
    drawBlankScreen(context, nextModel);
    uploadSoftwareScreen(true);
  }, [uploadSoftwareScreen]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const source = sourceCanvasRef.current;
    if (!canvas || !source) return undefined;
    const renderer = new LCDShaderRenderer(canvas);
    lcdRendererRef.current = renderer;
    return () => {
      lcdRendererRef.current = null;
      renderer.dispose();
    };
    // The renderer owns one GPU context for the life of the visible canvas.
    // Runtime display options are synchronized by the effect below.
  }, []);

  // Play the pause once. Options changed while paused redraw the current step.
  const pauseShown = paused && running && !cartridgeSwitching;
  useEffect(() => {
    if (!pauseShown) return undefined;
    const start = window.performance.now();
    pauseStepRef.current = 0;
    let frame = window.requestAnimationFrame(function advance(now) {
      const step = Math.min(PAUSE_STEPS, Math.max(0, Math.floor((now - start) / PAUSE_STEP_MS)));
      if (step !== pauseStepRef.current) {
        pauseStepRef.current = step;
        lcdRendererRef.current?.present();
      }
      if (step < PAUSE_STEPS) frame = window.requestAnimationFrame(advance);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pauseShown]);

  useEffect(() => {
    lcdRendererRef.current?.setOptions({
      model,
      lcdEnabled: lcdMode === "response",
      ghostEnabled: ghostingEnabled,
      ghostStrength: ghostStrength / 100,
      dmgContrast: effectiveDmgContrast / 100,
      pausePainter: paused && running && !cartridgeSwitching
        ? (frame) => resumeOffer
          ? drawResumeMenu(frame, model, resumeOffer, menuRevealRef.current)
          : drawPausedFrame(
            frame, model, hints && pauseReason === "menu", cartridgeScreenCovered, pauseStepRef.current,
          )
        : null,
    });
  }, [
    cartridgeScreenCovered,
    cartridgeSwitching,
    hints,
    pauseReason,
    effectiveDmgContrast,
    ghostStrength,
    ghostingEnabled,
    lcdMode,
    model,
    paused,
    resumeOffer,
    running,
  ]);

  // The box rises once the picture is visible and drops away after a choice.
  const menuOpen = Boolean(resumeOffer) && !resumeOffer.leaving;
  useEffect(() => {
    if (!resumeOffer) menuRevealRef.current = 0;
  }, [resumeOffer]);
  useEffect(() => {
    const target = menuOpen ? 1 : 0;
    if (menuRevealRef.current === target) return;
    const interval = window.setInterval(() => {
      const next = menuRevealRef.current + (menuOpen ? 1 : -1) / RESUME_MENU_STEPS;
      menuRevealRef.current = Math.max(0, Math.min(1, next));
      lcdRendererRef.current?.present();
      if (menuRevealRef.current === target) window.clearInterval(interval);
    }, RESUME_MENU_DURATION / RESUME_MENU_STEPS);
    return () => window.clearInterval(interval);
  }, [menuOpen]);

  // The idle cartridge watches the pointer. Each eye moves by whole LCD
  // pixels, so redraw only when the glance lands on a different dot.
  useEffect(() => {
    if (running || dragging || cartridgeBusy || cartridgePresent) return;
    const glance = { x: 0, y: 0, hop: excited ? 0 : null };
    let beat = 0;
    let frame = 0;
    let pointer = null;
    const draw = () => {
      if (document.hidden || runningRef.current || cartridgeSwitchingRef.current) return;
      const context = sourceCanvasRef.current?.getContext("2d", { alpha: false });
      if (!context) return;
      drawWaitingScreen(context, model, excited ? beat >> 1 : beat, glance);
      uploadSoftwareScreen(true);
    };
    const look = () => {
      frame = 0;
      let x = 0;
      let y = 0;
      if (pointer) {
        const screen = canvasRef.current.getBoundingClientRect();
        const dx = pointer.x - (screen.left + screen.width / 2);
        const dy = pointer.y - (screen.top + screen.height * 0.24);
        const near = Math.min(1, Math.hypot(dx, dy) / screen.width);
        const angle = Math.atan2(dy, dx);
        x = Math.round(Math.cos(angle) * near * 3);
        y = Math.round(Math.sin(angle) * near * 2);
      }
      if (x === glance.x && y === glance.y) return;
      glance.x = x;
      glance.y = y;
      draw();
    };
    const follow = (event) => {
      const left = ["pointercancel", "pointerleave"].includes(event.type)
        || (event.type === "pointerup" && event.pointerType !== "mouse");
      pointer = left ? null : { x: event.clientX, y: event.clientY };
      if (!frame) frame = window.requestAnimationFrame(look);
    };
    const events = ["pointermove", "pointerdown", "pointerup", "pointercancel"];
    for (const name of events) window.addEventListener(name, follow, { passive: true });
    document.documentElement.addEventListener("pointerleave", follow);
    // After an eject the last game picture must not show again.
    draw();
    const interval = window.setInterval(() => {
      beat += 1;
      if (excited) glance.hop = beat;
      draw();
    }, excited ? 110 : 240);
    return () => {
      window.clearInterval(interval);
      window.cancelAnimationFrame(frame);
      for (const name of events) window.removeEventListener(name, follow);
      document.documentElement.removeEventListener("pointerleave", follow);
    };
  }, [running, dragging, cartridgeBusy, cartridgePresent, excited, model, uploadSoftwareScreen]);

  useEffect(() => {
    const context = sourceCanvasRef.current?.getContext("2d", { alpha: false });
    if (!context) return;
    if (dragging) {
      drawDropScreen(context, model);
      uploadSoftwareScreen(true);
      return;
    }
    if (runningRef.current) {
      presentFrame();
    } else {
      drawWaitingScreen(context, model);
      uploadSoftwareScreen(true);
    }
  }, [dragging, model, presentFrame, uploadSoftwareScreen]);

  useEffect(() => {
    lcdRendererRef.current?.resetPersistence();
    if (runningRef.current) presentFrame();
  }, [cgbColorCorrection, presentFrame]);

  return {
    sharpDmgContrast: (DMG_SHARP_CONTRAST_BASE + dmgContrastAdjustment) / 100,
    canvasRef, transitionCanvasRef, sourceCanvasRef, screenFrameRef, lcdRendererRef, presentFrame,
    resetPersistence, captureDisplayTransition, releaseDisplayTransition, clearDisplayTransition,
    clearLcd, uploadSoftwareScreen,
  };
}
