import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { connectedGamepads, gamepadName, readButtons, readStick } from "./lib/gamepad";
import { playSound } from "./lib/deskSounds";
import { alternateKey, BINDING_ORDER } from "./usePreferences";

const MINIMUM_BUTTON_PRESS_MS = 50;

function buttonSound(button, move) {
  const kind = ["a", "b"].includes(button) ? "button" : ["start", "select"].includes(button) ? "rubber" : "pad";
  playSound(kind + move, {
    at: { x: window.innerWidth * (kind === "pad" ? 0.38 : kind === "button" ? 0.62 : 0.5) },
  });
}

export function useGameInput({
  frameLoopActive,
  emulatorRef, startAudio, keyBindings, setKeyBindings, menuInputRef, buttonSounds,
}) {
  const keyBindingsRef = useRef(keyBindings);
  const bindingTargetRef = useRef(null);
  const buttonSoundsRef = useRef(buttonSounds);
  const buttonPressStartedRef = useRef(new Map());
  const buttonReleaseTimerRef = useRef(new Map());
  const heldSourcesRef = useRef(new Map());
  const keysDownRef = useRef(new Map());
  const padHeldRef = useRef(new Set());
  const padSticksRef = useRef(new Map());
  const [bindingTarget, setBindingTarget] = useState(null);
  const [connectedPad, setConnectedPad] = useState("");
  const [pressedButtons, setPressedButtons] = useState(() => new Set());
  useLayoutEffect(() => {
    keyBindingsRef.current = keyBindings;
    bindingTargetRef.current = bindingTarget;
    buttonSoundsRef.current = buttonSounds;
  }, [keyBindings, bindingTarget, buttonSounds]);

  const setButtonVisual = useCallback((button, pressed) => {
    setPressedButtons((current) => {
      const next = new Set(current);
      if (pressed) next.add(button);
      else next.delete(button);
      return next;
    });
  }, []);

  const setEmulatedButton = useCallback((button, pressed, source) => {
    // Only the first press and the last release reach the console.
    const held = heldSourcesRef.current;
    const sources = held.get(button);
    if (pressed) {
      if (sources) {
        sources.add(source);
        return;
      }
      held.set(button, new Set([source]));
    } else {
      if (!sources?.delete(source) || sources.size) return;
      held.delete(button);
    }

    const releaseTimers = buttonReleaseTimerRef.current;
    if (pressed) {
      const pendingRelease = releaseTimers.get(button);
      if (pendingRelease) window.clearTimeout(pendingRelease);
      releaseTimers.delete(button);
      if (buttonSoundsRef.current && !buttonPressStartedRef.current.has(button)) buttonSound(button, "Down");
      buttonPressStartedRef.current.set(button, window.performance.now());
      // An open screen menu takes the press instead of the game.
      if (!menuInputRef.current?.(button)) emulatorRef.current.setButton(button, true);
      setButtonVisual(button, true);
      return;
    }
    const started = buttonPressStartedRef.current.get(button);
    const elapsed = started === undefined ? MINIMUM_BUTTON_PRESS_MS : window.performance.now() - started;
    // The game lets go with the player's finger. Only the drawn button stays down
    // for longer, so that a quick tap can be seen.
    emulatorRef.current.setButton(button, false);
    if (buttonPressStartedRef.current.delete(button) && buttonSoundsRef.current) buttonSound(button, "Up");
    const releaseVisual = () => {
      releaseTimers.delete(button);
      setButtonVisual(button, false);
    };
    const remaining = Math.max(0, MINIMUM_BUTTON_PRESS_MS - elapsed);
    if (remaining === 0) releaseVisual();
    else releaseTimers.set(button, window.setTimeout(releaseVisual, remaining));
  }, [setButtonVisual]);

  const pressButton = useCallback((button, pressed, source) => {
    if (pressed) startAudio();
    setEmulatedButton(button, pressed, source);
  }, [setEmulatedButton, startAudio]);

  // The frame loop calls this just before it runs the game, so a press reaches
  // the frame about to be emulated. The loop below covers an idle console.
  const pollGamepads = useCallback(() => {
    const pads = document.hasFocus() ? connectedGamepads() : [];
    if (!pads.length && !padHeldRef.current.size && !padSticksRef.current.size) return;
    const held = new Set();
    const sticks = new Map();
    // Like the keyboard, a pad only plays while this window has focus.
    for (const pad of pads) {
      const stick = readStick(pad, padSticksRef.current.get(pad.index));
      sticks.set(pad.index, stick);
      for (const button of stick) held.add(button);
      for (const button of readButtons(pad)) held.add(button);
    }
    const previous = padHeldRef.current;
    padHeldRef.current = held;
    padSticksRef.current = sticks;
    for (const button of held) {
      if (previous.has(button)) continue;
      // Browsers do not count a pad as a user gesture for starting sound.
      if (window.navigator.userActivation?.hasBeenActive !== false) startAudio();
      setEmulatedButton(button, true, "gamepad");
    }
    for (const button of previous) {
      if (!held.has(button)) setEmulatedButton(button, false, "gamepad");
    }
  }, [setEmulatedButton, startAudio]);

  useEffect(() => {
    const refresh = () => {
      const [pad] = connectedGamepads();
      setConnectedPad(pad ? gamepadName(pad) : "");
    };
    refresh();
    window.addEventListener("gamepadconnected", refresh);
    window.addEventListener("gamepaddisconnected", refresh);
    return () => {
      window.removeEventListener("gamepadconnected", refresh);
      window.removeEventListener("gamepaddisconnected", refresh);
    };
  }, []);

  useEffect(() => {
    if (!connectedPad) {
      // Let go of anything held by a pad that just disconnected.
      pollGamepads();
      return;
    }
    if (frameLoopActive) return;
    let request;
    const poll = () => {
      request = requestAnimationFrame(poll);
      pollGamepads();
    };
    request = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(request);
  }, [connectedPad, frameLoopActive, pollGamepads]);

  useEffect(() => {
    const isInteractiveControl = (target) => target?.matches?.(
      'button, input, select, textarea, [contenteditable="true"], .save-ring',
    );
    const down = (event) => {
      const target = bindingTargetRef.current;
      if (target) {
        event.preventDefault();
        event.stopPropagation();
        if (event.code === "Escape") {
          setBindingTarget(null);
          return;
        }
        setKeyBindings((current) => {
          const next = { ...current };
          const duplicate = BINDING_ORDER.find((button) => button !== target && current[button] === event.code);
          if (duplicate) next[duplicate] = current[target];
          next[target] = event.code;
          return next;
        });
        setBindingTarget(null);
        return;
      }
      if (isInteractiveControl(event.target)
        && (!event.target.closest(".desk-tools") || event.code === "Enter" || event.code === "Space")) return;
      const keys = keyBindingsRef.current;
      const button = BINDING_ORDER.find((name) => keys[name] === event.code)
        ?? (!(event.metaKey || event.ctrlKey || event.altKey) && BINDING_ORDER.find((name) => alternateKey(keys, name) === event.code));
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat || keysDownRef.current.has(event.code)) return;
      keysDownRef.current.set(event.code, button);
      startAudio();
      setEmulatedButton(button, true, event.code);
    };
    const up = (event) => {
      // Release held keys even when focus moved to a drawer during the press.
      const button = keysDownRef.current.get(event.code);
      if (!button) return;
      keysDownRef.current.delete(event.code);
      if (!isInteractiveControl(event.target)) {
        event.preventDefault();
        event.stopPropagation();
      }
      setEmulatedButton(button, false, event.code);
    };
    const blur = () => {
      for (const timer of buttonReleaseTimerRef.current.values()) window.clearTimeout(timer);
      buttonReleaseTimerRef.current.clear();
      buttonPressStartedRef.current.clear();
      heldSourcesRef.current.clear();
      keysDownRef.current.clear();
      padHeldRef.current = new Set();
      emulatorRef.current.joypad = 0xff;
      setPressedButtons(new Set());
    };
    window.addEventListener("keydown", down, { passive: false, capture: true });
    window.addEventListener("keyup", up, { passive: false, capture: true });
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", blur);
      for (const timer of buttonReleaseTimerRef.current.values()) window.clearTimeout(timer);
      buttonReleaseTimerRef.current.clear();
      buttonPressStartedRef.current.clear();
    };
  }, [setEmulatedButton, startAudio]);

  return {
    bindingTarget, setBindingTarget, pressedButtons, pressButton, connectedPad, pollGamepads,
  };
}
