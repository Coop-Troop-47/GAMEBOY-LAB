import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { putTogether, takeApart, REBUILD_DURATION, TAKE_APART_DURATION } from "./lib/consoleMoves";
import { buildConsoleParts, captureCartridge } from "./lib/consoleParts";
import { rimOf } from "./lib/render/workshop";
import { GAMEBOY_HEIGHT, GAMEBOY_WIDTH } from "./lib/gameboy";
import { CARTRIDGE_FOLLOW_DELAY, captureConsole, swapConsoles } from "./lib/consoleSwap";
import { keyframes } from "./lib/timeline";
import { useScaleZoom } from "./useScaleZoom";

// Front elevation in shell coordinates. The printed lens and the narrow
// recessed rim around the active pixels are separate features.
const SHELLS = {
  // Measured from straight-on photographs of real consoles. hardware.css places the
  // controls to match.
  real: {
    dmg: { width: 397, height: 652, lcd: 215, rim: 3, lens: [29, 51, 338, 255] },
    cgb: { width: 358, height: 612, lcd: 202, rim: 5, lens: [20, 27, 318, 282] },
  },
  // An upright phone, spaced for thumbs.
  upright: {
    dmg: { width: 397, height: 652, lcd: 215, rim: 3, lens: [30, 53, 337, 254] },
    cgb: { width: 358, height: 612, lcd: 196, rim: 5, lens: [20, 25, 318, 282] },
  },
  // A phone held sideways gets the same parts in a wide shell, with room for
  // full-size controls on each side of the screen.
  wide: {
    dmg: { width: 700, height: 300, lcd: 236, rim: 3, lens: [182, 24, 336, 262] },
    cgb: { width: 700, height: 300, lcd: 226, rim: 5, lens: [182, 22, 336, 264] },
  },
};
// How far the case's outline and shadow are drawn below it, in shell coordinates.
const FOOT = 11;
// And to each side, where an upright phone has nothing beyond the console's room.
const FLANK = 3.5;
const LCD_BEZEL_RATIO = 0.03;
const LCD_FRAME_RATIO = 1 + LCD_BEZEL_RATIO * 2;
const LCD_FRAME_HEIGHT_RATIO = GAMEBOY_HEIGHT / GAMEBOY_WIDTH + LCD_BEZEL_RATIO * 2;
const SCREEN_ONLY_CARTRIDGE_OVERHANG = 20;
const SCREEN_ONLY_EDGE_GUARD = 1;

function clearParts(transition) {
  transition?.stopTracking?.();
  transition?.partAnimations.forEach((animation) => animation.cancel());
  transition?.parts?.remove();
  transition?.looseCartridge?.remove();
}

// The LCD's surround is thicker in relation to its picture when it fills the page,
// and has rounder corners. Read both, so the change can take as long as the move.
function readRim(frame) {
  return {
    rim: rimOf(frame),
    corner: parseFloat(window.getComputedStyle(frame).borderTopLeftRadius) / frame.offsetWidth,
  };
}

// The frame draws its bezel as two borders, two thirds and one third wide.
// Browsers round borders down to whole device pixels, and the LCD would grow
// into the gap, so make both whole to begin with. The sliver keeps a rounding
// error from costing a pixel.
function wholeBezel(width, density) {
  return (Math.max(1, Math.round(width * density / 3)) * 3 + 0.02) / density;
}

// Measures again whenever the window or one of these elements changes size.
function onResize(measure, ...elements) {
  const observer = new window.ResizeObserver(measure);
  for (const element of elements) if (element) observer.observe(element);
  window.addEventListener("resize", measure);
  return () => {
    observer.disconnect();
    window.removeEventListener("resize", measure);
  };
}

export function useConsoleLayout({
  model, form, viewMode, setViewMode, integerScaling, motion,
  manualScale, setManualScale, anyDrawerOpen, cartridgePresent, cartridgeInserting,
  showSaveTooltip, cartridgePreflight,
  screenFrameRef, deviceRigRef, lcdRendererRef, replayCartridgeInsertion,
}) {
  const { consoleWrapRef, viewModeTransition, setViewModeTransition, lockUntil, runChange, scaleAnimationLocked } = motion;
  const scaleToastTimerRef = useRef(0);
  const viewTransitionTimerRef = useRef(0);
  const viewTransitionCleanupFrameRef = useRef(0);
  const viewTransitionRunRef = useRef(0);
  const viewTransitionPendingRef = useRef(null);
  const viewTransitionAnimationRef = useRef(null);
  const targetScreenWidthRef = useRef(null);
  const targetConsoleScaleRef = useRef(null);
  const targetConsoleOffsetYRef = useRef(null);
  const shell = SHELLS[form][model];
  const frameRatio = viewMode === "screen" ? LCD_FRAME_RATIO : 1 + 2 * shell.rim / shell.lcd;

  const [consoleScale, setConsoleScale] = useState(1);
  const [screenGeometry, setScreenGeometry] = useState({
    frameWidth: null,
    pixelScale: 1,
    bezel: null,
  });
  const [cartridgeHovered, setCartridgeHovered] = useState(false);
  const [consoleOffsetY, setConsoleOffsetY] = useState(0);
  const [scaleToast, setScaleToast] = useState("");

  const previousConsoleRef = useRef(null);
  // Call this just before changing model. Returns false when nothing will move.
  const captureConsoleSwap = useCallback((options) => {
    if (viewMode === "screen") return false;
    // WebGL discards its picture between tasks, so draw it again for the copy.
    lcdRendererRef.current?.render();
    const previous = captureConsole(deviceRigRef.current, options);
    if (!previous) return null;
    previousConsoleRef.current = previous;
    return new Promise(resolve => { previous.finish = resolve; });
  }, [viewMode]);

  useLayoutEffect(() => {
    const previous = previousConsoleRef.current;
    previousConsoleRef.current = null;
    const rig = deviceRigRef.current;
    if (!previous) return;
    if (!rig) return void previous.finish();
    rig.dataset.swapping = "staging";
    rig.before(previous.copy);
    let disposed = false;
    let animations = [];
    let followTimer = 0;
    // The new scale and position are committed after this effect. Measure them
    // in the same frame, before anything is painted.
    const frame = window.requestAnimationFrame(() => {
      rig.dataset.swapping = "moving";
      animations = swapConsoles(rig, previous, model === "cgb" ? 1 : -1);
      if (previous.cartridge) followTimer = window.setTimeout(replayCartridgeInsertion, CARTRIDGE_FOLLOW_DELAY);
      lockUntil("model", animations).then(() => {
        if (disposed) return;
        previous.remove();
        previous.finish();
        delete rig.dataset.swapping;
        // The LCD raster followed a tilted shell. Fit it to the resting one.
        lcdRendererRef.current?.resizeAndRender();
      });
    });
    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(followTimer);
      animations.forEach((animation) => animation.cancel());
      previous.remove();
      delete rig.dataset.swapping;
      previous.finish();
    };
  }, [model, lockUntil]);

  const showScaleMessage = useCallback((text) => {
    window.clearTimeout(scaleToastTimerRef.current);
    setScaleToast(text);
    scaleToastTimerRef.current = window.setTimeout(() => setScaleToast(""), 1800);
  }, []);

  useEffect(() => () => {
    window.clearTimeout(scaleToastTimerRef.current);
    window.clearTimeout(viewTransitionTimerRef.current);
    window.cancelAnimationFrame(viewTransitionCleanupFrameRef.current);
    viewTransitionRunRef.current += 1;
    viewTransitionAnimationRef.current?.cancel();
    clearParts(viewTransitionPendingRef.current);
    viewTransitionPendingRef.current = null;
  }, []);

  const completeViewModeTransition = useCallback((run) => {
    const pending = viewTransitionPendingRef.current;
    if (
      run !== viewTransitionRunRef.current
      || !pending
      || pending.run !== run
      || pending.completed
    ) return;
    pending.completed = true;
    window.clearTimeout(viewTransitionTimerRef.current);
    viewTransitionTimerRef.current = 0;
    const animation = viewTransitionAnimationRef.current;
    viewTransitionAnimationRef.current = null;
    const frame = screenFrameRef.current;
    // Pin the destination transform until React removes the transition class.
    if (frame) {
      frame.style.transform = "translate3d(0, 0, 0) scale(1, 1)";
    }
    animation?.cancel();
    // Show the real console in the same frame that its parts are removed.
    if (pending.direction === "console") {
      pending.handheld?.style.removeProperty("visibility");
      frame?.style.removeProperty("visibility");
    }
    clearParts(pending);
    if (frame) {
      frame.style.removeProperty("will-change");
    }
    viewTransitionPendingRef.current = null;
    setViewModeTransition("");
    window.cancelAnimationFrame(viewTransitionCleanupFrameRef.current);
    viewTransitionCleanupFrameRef.current = window.requestAnimationFrame(() => {
      if (
        run !== viewTransitionRunRef.current
        || viewTransitionPendingRef.current
        || !frame
      ) return;
      frame.style.removeProperty("transform");
      frame.style.removeProperty("transform-origin");
      pending.handheld?.style.removeProperty("visibility");
      frame.style.removeProperty("visibility");
      lcdRendererRef.current?.resizeAndRender();
    });
    // The real LCD has reached its destination. Reinsert the cartridge in the
    // same frame so there is no dead beat between the two motions.
    replayCartridgeInsertion({ holdGame: true });
  }, [replayCartridgeInsertion]);

  const startViewTransition = useCallback((nextViewMode) => {
    const sourceFrame = screenFrameRef.current;
    const sourceBounds = sourceFrame?.getBoundingClientRect();
    if (!sourceFrame || !sourceBounds?.width || !sourceBounds.height) {
      setViewMode(nextViewMode);
      replayCartridgeInsertion();
      return;
    }
    const run = viewTransitionRunRef.current + 1;
    viewTransitionRunRef.current = run;
    window.clearTimeout(viewTransitionTimerRef.current);
    window.cancelAnimationFrame(viewTransitionCleanupFrameRef.current);
    viewTransitionTimerRef.current = 0;
    viewTransitionAnimationRef.current?.cancel();
    viewTransitionAnimationRef.current = null;
    clearParts(viewTransitionPendingRef.current);
    const handheld = sourceFrame.closest(".handheld");
    const opening = nextViewMode === "screen";
    // Copy whatever is about to leave while its layout is still in place. The
    // console for the return trip does not exist until React renders it.
    const parts = opening ? buildConsoleParts(handheld, sourceFrame) : null;
    const looseCartridge = opening ? null : captureCartridge(deviceRigRef.current);
    if (looseCartridge) document.body.append(looseCartridge);
    // Hide the original shell synchronously, before React applies its
    // transition class. The live LCD remains visible between the parts.
    handheld.style.visibility = "hidden";
    sourceFrame.style.visibility = "visible";
    viewTransitionPendingRef.current = {
      run,
      completed: false,
      direction: nextViewMode,
      sourceBounds: {
        left: sourceBounds.left,
        top: sourceBounds.top,
        width: sourceBounds.width,
        height: sourceBounds.height,
        ...readRim(sourceFrame),
      },
      handheld,
      parts,
      partAnimations: [],
      looseCartridge,
    };

    setViewModeTransition(nextViewMode === "screen" ? "zoom-in" : "zoom-out");
    setViewMode(nextViewMode);
    viewTransitionTimerRef.current = window.setTimeout(
      () => completeViewModeTransition(run),
      Math.max(TAKE_APART_DURATION, REBUILD_DURATION) + 600,
    );
  }, [
    completeViewModeTransition,
    deviceRigRef,
    replayCartridgeInsertion,
    setViewMode,
    setViewModeTransition,
  ]);

  const switchViewMode = useCallback((nextViewMode) => {
    if (nextViewMode === viewMode || viewTransitionPendingRef.current) return;
    return runChange("view", () => startViewTransition(nextViewMode));
  }, [runChange, startViewTransition, viewMode]);

  useLayoutEffect(() => {
    const resize = () => {
      if (viewMode === "screen") {
        targetConsoleScaleRef.current = 1;
        setConsoleScale(1);
        return;
      }
      const stage = consoleWrapRef.current;
      const availableWidth = Math.max(1, stage?.clientWidth ?? window.innerWidth);
      const availableHeight = Math.max(1, stage?.clientHeight ?? window.innerHeight);
      // Manual 100% fits the complete resting silhouette: cartridge tip through
      // the shadow under the shell. Temporary reveals are still handled by the duck below.
      const insertedTipHeight = cartridgePresent ? 20 : 0;
      const fit = Math.min(
        availableWidth / (shell.width + (form === "upright" ? 2 * FLANK : 0)),
        availableHeight / (shell.height + insertedTipHeight + FOOT),
      );
      if (integerScaling) {
        const density = window.devicePixelRatio || 1;
        const pixelScale = Math.max(
          1,
          Math.floor(fit * shell.lcd * density / GAMEBOY_WIDTH),
        );
        const nextScale = pixelScale * GAMEBOY_WIDTH / (shell.lcd * density);
        targetConsoleScaleRef.current = nextScale;
        setConsoleScale(nextScale);
        return;
      }
      const nextScale = fit * manualScale / 100;
      targetConsoleScaleRef.current = nextScale;
      setConsoleScale(nextScale);
    };
    resize();
    return onResize(resize, consoleWrapRef.current);
  }, [anyDrawerOpen, cartridgePresent, form, integerScaling, manualScale, shell, viewMode]);

  useScaleZoom({
    wrapRef: consoleWrapRef, rigRef: deviceRigRef, percent: manualScale, setPercent: setManualScale,
    integerScaling, viewMode, consoleScale, locked: scaleAnimationLocked, showMessage: showScaleMessage,
    redraw: () => lcdRendererRef.current?.resizeAndRender(),
  });

  useLayoutEffect(() => {
    let frame = 0;
    const measureEnvelope = () => {
      const wrap = consoleWrapRef.current;
      const rig = deviceRigRef.current;
      const collisionAnchor = rig?.querySelector(".cartridge-collision-anchor");
      // The lowest the case can rest with its shadow still on the desk.
      const lowest = wrap && viewMode !== "screen"
        ? wrap.getBoundingClientRect().height / 2 - consoleScale * (shell.height / 2 + FOOT)
        : Infinity;
      // Without a cartridge the rig is centred again. The arms wait for this
      // target, so leaving the old cartridge offset here stalls the next zoom.
      if (!wrap || !rig || !collisionAnchor) {
        const resting = Math.min(0, lowest);
        targetConsoleOffsetYRef.current = resting;
        setConsoleOffsetY(resting);
        return;
      }

      const wrapRect = wrap.getBoundingClientRect();
      const rigRect = rig.getBoundingClientRect();
      const relativeEnvelopeTop = collisionAnchor.getBoundingClientRect().top - rigRect.top;
      // Compute the unshifted center directly rather than subtracting the
      // target state from an element midway through its CSS transition.
      const rigTopWithoutOffset = wrapRect.top + (wrapRect.height - rigRect.height) / 2;
      const minimumTop = wrapRect.top;
      let collisionSafeOffset = minimumTop - (rigTopWithoutOffset + relativeEnvelopeTop);
      // The cart can overlap the header. Only duck enough to keep its raised
      // top corner on screen. Measure the resting geometry, never a moving frame.
      const cart = cartridgePreflight && rig.querySelector(".game-cartridge");
      if (cart) {
        const style = window.getComputedStyle(cart);
        const rise = -parseFloat(style.getPropertyValue("--cart-insert-start")) / 100;
        const corner = parseFloat(style.width) * Math.sin(3 * Math.PI / 180) / 2;
        const height = parseFloat(style.height) * rise - parseFloat(style.top) + corner;
        const scale = viewMode === "screen" ? rigRect.width / rig.offsetWidth : consoleScale;
        collisionSafeOffset = Math.max(collisionSafeOffset, height * scale + 10 - rigTopWithoutOffset);
      }
      // Hover always gives the physical shell its familiar 28 px duck. When the
      // cartridge needs more clearance, the measured offset replaces that value
      // instead of adding a second transform/animation on the handheld itself.
      const visualScale = viewMode === "screen" ? 1 : consoleScale;
      const screenOnlyScale = integerScaling ? 1 : manualScale / 100;
      const baselineCenterOffset = cartridgePresent
        ? viewMode === "screen"
          ? SCREEN_ONLY_CARTRIDGE_OVERHANG / 2 * screenOnlyScale
          : Math.min(10 * visualScale, lowest)
        : Math.min(0, lowest);
      const hoverDuck = baselineCenterOffset
        + (cartridgeHovered
          ? 28 * (viewMode === "screen" ? screenOnlyScale : visualScale)
          : 0);
      const clearanceActive = (
        cartridgeHovered
        || cartridgePreflight
        || showSaveTooltip
      );
      const nextOffset = clearanceActive
        ? Math.max(hoverDuck, Math.max(0, collisionSafeOffset))
        : baselineCenterOffset;
      targetConsoleOffsetYRef.current = nextOffset;
      setConsoleOffsetY(nextOffset);
    };
    const scheduleMeasure = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(measureEnvelope);
    };

    measureEnvelope();
    const stop = onResize(scheduleMeasure, consoleWrapRef.current, deviceRigRef.current);
    return () => {
      window.cancelAnimationFrame(frame);
      stop();
    };
  }, [
    anyDrawerOpen,
    cartridgeHovered,
    cartridgeInserting,
    cartridgePreflight,
    cartridgePresent,
    consoleScale,
    integerScaling,
    manualScale,
    shell,
    showSaveTooltip,
    viewMode,
  ]);

  useLayoutEffect(() => {
    const snapScreenToDevicePixels = () => {
      const density = window.devicePixelRatio || 1;
      let outerWidth;
      let integerScale;
      let bezel = null;
      if (viewMode === "screen") {
        const stage = consoleWrapRef.current;
        const availableWidth = Math.max(1, stage?.clientWidth ?? window.innerWidth);
        const availableHeight = Math.max(1, stage?.clientHeight ?? window.innerHeight);
        const insertedTipHeight = cartridgePresent
          ? SCREEN_ONLY_CARTRIDGE_OVERHANG
          : 0;
        // The bezel is a permanent fraction of the LCD, so solve directly for
        // content size in each axis. The resulting frame scales as one object;
        // its border never needs a separate zoom animation.
        const contentLimit = Math.max(
          1,
          Math.min(
            (availableWidth - SCREEN_ONLY_EDGE_GUARD) / LCD_FRAME_RATIO,
            (
              availableHeight
              - insertedTipHeight
              - SCREEN_ONLY_EDGE_GUARD
            ) / LCD_FRAME_HEIGHT_RATIO,
          ),
        );
        if (integerScaling) {
          integerScale = Math.max(1, Math.floor(contentLimit * density / GAMEBOY_WIDTH));
          const contentWidth = integerScale * GAMEBOY_WIDTH / density;
          bezel = wholeBezel(contentWidth * LCD_BEZEL_RATIO, density);
          outerWidth = contentWidth + bezel * 2;
        } else {
          // Keep the layout at its 100% fit and let the shared device rig
          // perform manual zoom as one compositor transform. This matches
          // console mode: the bezel, cartridge, label, tooltip and shader all
          // move in one layer instead of triggering a full layout on each
          // wheel notch.
          integerScale = Math.max(
            1,
            Math.ceil(
              contentLimit * (manualScale / 100) * density / GAMEBOY_WIDTH,
            ),
          );
          outerWidth = contentLimit * LCD_FRAME_RATIO;
        }
      } else {
        integerScale = Math.max(
          1,
          (integerScaling ? Math.round : Math.ceil)(
            shell.lcd * consoleScale * density / GAMEBOY_WIDTH,
          ),
        );
        // The LCD is a fixed part of the shell in console mode. Integer scaling
        // snaps the whole console transform, never the screen independently.
        if (integerScaling) bezel = wholeBezel(shell.rim, density);
        outerWidth = bezel ? shell.lcd + bezel * 2 : shell.lcd * frameRatio;
      }
      targetScreenWidthRef.current = outerWidth;
      setScreenGeometry((current) => (
        current.frameWidth !== null
        && Math.abs(current.frameWidth - outerWidth) < 0.01
        && current.pixelScale === integerScale
        && current.bezel === bezel
          ? current
          : { frameWidth: outerWidth, pixelScale: integerScale, bezel }
      ));
    };
    snapScreenToDevicePixels();
    return onResize(snapScreenToDevicePixels, consoleWrapRef.current);
  }, [
    anyDrawerOpen,
    cartridgePresent,
    consoleScale,
    integerScaling,
    manualScale,
    shell,
    viewMode,
  ]);

  useLayoutEffect(() => {
    const pending = viewTransitionPendingRef.current;
    const frame = screenFrameRef.current;
    if (
      !viewModeTransition
      || !pending
      || pending.run !== viewTransitionRunRef.current
      || pending.completed
      || viewTransitionAnimationRef.current
      || !frame
    ) return;
    if (
      targetConsoleScaleRef.current !== null
      && Math.abs(consoleScale - targetConsoleScaleRef.current) > 0.0001
    ) return;
    if (
      targetConsoleOffsetYRef.current !== null
      && Math.abs(consoleOffsetY - targetConsoleOffsetYRef.current) > 0.01
    ) return;
    if (
      targetScreenWidthRef.current !== null
      && (
        screenGeometry.frameWidth === null
        || Math.abs(screenGeometry.frameWidth - targetScreenWidthRef.current) > 0.01
      )
    ) return;

    const targetBounds = frame.getBoundingClientRect();
    if (!targetBounds.width || !targetBounds.height) {
      completeViewModeTransition(pending.run);
      return;
    }
    const end = {
      left: targetBounds.left,
      top: targetBounds.top,
      width: targetBounds.width,
      height: targetBounds.height,
      ...readRim(frame),
    };
    // Keep the path relative to the landing frame so the LCD follows it
    // through a window resize, including while it's turned on its side.
    const transformTo = ({ left, top, width, height, roll = 0 }) => {
      const x = (left + width / 2 - end.left) / end.width;
      const y = (top + height / 2 - end.top) / end.height;
      return (
        `translate3d(${x * 100}%, ${y * 100}%, 0) rotate(${roll}deg) `
        + `scale(${width / end.width}, ${height / end.height}) translate(-50%, -50%)`
      );
    };
    // Borders only come in whole pixels, so the surround thins and thickens by moving
    // the edges inside it. On the DMG its inner third belongs to the picture.
    const inner = frame.querySelector(".screen-inner");
    const picture = frame.querySelector(".lcd-output");
    const [outside, between, within] = [frame, inner, picture].map((node) => node.getBoundingClientRect().width);
    const outerShare = (outside - between) / (outside - within);
    const insides = ({ width, height, rim }) => {
      const across = width / (1 + 2 * rim);
      const inset = 2 * rim * across;
      const scales = (share) => [(width - inset * share) / width, (height - inset * share) / height];
      return { inner: scales(outerShare), picture: scales(1) };
    };
    const resting = insides(end);
    const stretch = (now, rest) => `scale(${now[0] / rest[0]}, ${now[1] / rest[1]})`;
    const innerAt = (bounds) => ({ transform: stretch(insides(bounds).inner, resting.inner) });
    const pictureAt = (bounds) => {
      const now = insides(bounds);
      const within = ([across, down], outer) => [across / outer[0], down / outer[1]];
      return { transform: stretch(within(now.picture, now.inner), within(resting.picture, resting.inner)) };
    };
    if (pending.direction === "console") {
      pending.parts = buildConsoleParts(pending.handheld, frame);
    }
    // Corners round off along with the rim. In the console the LCD also has a lip, one
    // pixel wide, that tucks under the lens. It is gone by the time it fills the page.
    const { sourceBounds, parts } = pending;
    const lip = parts ? parts.scale * frame.offsetWidth / parts.lcd.width : 0;
    const surround = window.getComputedStyle(frame).borderTopColor;
    const edgeAt = ({ rim }) => {
      const change = end.rim === sourceBounds.rim ? 1 : (rim - sourceBounds.rim) / (end.rim - sourceBounds.rim);
      const seated = pending.direction === "console" ? change : 1 - change;
      return {
        borderRadius: `${(sourceBounds.corner + (end.corner - sourceBounds.corner) * change) * frame.offsetWidth}px`,
        boxShadow: `0 0 0 ${Math.max(0, lip * seated)}px ${surround}`,
      };
    };
    // Without parts to move, go straight to the new layout.
    const { animations, duration, path } = !pending.parts
      ? { animations: [], duration: 1, path: [[0, end], [1, end]] }
      : pending.direction === "screen"
        ? takeApart(pending.parts, end)
        : putTogether(pending.parts, pending.sourceBounds, pending.looseCartridge);
    animations.push(
      inner.animate(keyframes(path, duration, innerAt), { duration, fill: "forwards" }),
      picture.animate(keyframes(path, duration, pictureAt), { duration, fill: "forwards" }),
    );
    pending.partAnimations = animations;
    if (pending.parts) {
      const rig = deviceRigRef.current;
      pending.align = pending.parts.followRig(rig, pending.looseCartridge);
      pending.stopTracking = onResize(pending.align, rig, consoleWrapRef.current);
    }

    frame.style.transformOrigin = "0 0";
    frame.style.transform = transformTo(pending.sourceBounds);
    frame.style.willChange = "transform";
    // WebGL follows the transformed *visible* bounds for the whole move. This
    // keeps both zoom directions live and sharp rather than enlarging a
    // low-resolution snapshot.
    lcdRendererRef.current?.resizeAndRender(duration + 120);

    // Its corners keep this on the page's own clock, in step with the hole in the drawing.
    const animation = frame.animate(
      keyframes(path, duration, (bounds) => ({ transform: transformTo(bounds), ...edgeAt(bounds) })),
      { duration, fill: "forwards" },
    );
    viewTransitionAnimationRef.current = animation;
    // A cancelled movement ends the transition too.
    const complete = () => completeViewModeTransition(pending.run);
    Promise.all([animation, ...animations].map((item) => item.finished)).then(complete, complete);
  }, [
    completeViewModeTransition,
    consoleOffsetY,
    consoleScale,
    screenGeometry.frameWidth,
    viewModeTransition,
  ]);

  // ResizeObserver doesn't see a scale applied to the rig by a transform.
  useLayoutEffect(() => {
    viewTransitionPendingRef.current?.align?.();
  }, [consoleScale, consoleOffsetY, screenGeometry.frameWidth]);

  useEffect(() => {
    const animation = requestAnimationFrame(() => {
      lcdRendererRef.current?.resizeAndRender();
    });
    return () => cancelAnimationFrame(animation);
  }, [
    anyDrawerOpen,
    consoleScale,
    integerScaling,
    manualScale,
    screenGeometry.frameWidth,
    viewMode,
  ]);

  const resolvedFrameWidth = screenGeometry.frameWidth ?? shell.lcd * frameRatio;
  const { bezel } = screenGeometry;
  const resolvedContentWidth = bezel ? resolvedFrameWidth - bezel * 2 : resolvedFrameWidth / frameRatio;
  const resolvedBezelWidth = bezel
    ?? (viewMode === "screen" ? resolvedContentWidth * LCD_BEZEL_RATIO : shell.rim);

  return {
    captureConsoleSwap, shell, consoleScale, screenGeometry, consoleOffsetY, cartridgeHovered,
    setCartridgeHovered, switchViewMode, scaleToast, resolvedFrameWidth,
    resolvedContentWidth, resolvedBezelWidth,
  };
}
