import { useCallback, useEffect, useRef, useState } from "react";

const SAVE_TOOLTIP_DURATION = 1500;
const SAVE_TOOLTIP_FADE_DURATION = 300;

// The cartridge as an object: which one is out, whether it is moving, and the
// save tooltip that follows it into the slot.
export function useCartridge({ hints, romRef }) {
  const saveTooltipTimerRef = useRef(0);
  const saveTooltipFadeTimerRef = useRef(0);
  const suppressSaveTooltipRef = useRef(false);
  const cartridgeAnimationTimerRef = useRef(0);
  const cartridgeAnimationRunRef = useRef(0);
  const cartridgeSwitchRunRef = useRef(0);
  const cartridgeSwitchingRef = useRef(false);
  const cartridgeStartingRef = useRef(false);
  const cartridgeScreenCoveredRef = useRef(false);
  const pauseOnStartupRef = useRef(false);
  const hintsRef = useRef(hints);

  const [cartridgePresent, setCartridgePresent] = useState(false);
  const [cartridgeInserting, setCartridgeInserting] = useState(false);
  const [insertionHoldsGame, setInsertionHoldsGame] = useState(false);
  const [cartridgeSwitching, setCartridgeSwitching] = useState(false);
  const [cartridgeStarting, setCartridgeStarting] = useState(false);
  const [cartridgeScreenCovered, setCartridgeScreenCovered] = useState(false);
  const [cartridgeName, setCartridgeName] = useState("GAME CARTRIDGE");
  const [cartridgeKind, setCartridgeKind] = useState("gb");
  const [cartridgeArtwork, setCartridgeArtwork] = useState("");
  const [cartridgeAnimationKey, setCartridgeAnimationKey] = useState(0);
  const [showSaveTooltip, setShowSaveTooltip] = useState(false);
  const [saveTooltipFading, setSaveTooltipFading] = useState(false);
  const [cartridgePreflight, setCartridgePreflight] = useState(false);
  const cartridgeBusy = cartridgeSwitching || cartridgeStarting;

  const hideSaveTooltip = useCallback(() => {
    window.clearTimeout(saveTooltipTimerRef.current);
    window.clearTimeout(saveTooltipFadeTimerRef.current);
    setShowSaveTooltip(false);
    setSaveTooltipFading(false);
  }, []);

  const offerSaveTooltip = useCallback(() => {
    setSaveTooltipFading(false);
    setShowSaveTooltip(true);
    saveTooltipTimerRef.current = window.setTimeout(
      () => {
        setShowSaveTooltip(false);
        setSaveTooltipFading(true);
        window.clearTimeout(saveTooltipFadeTimerRef.current);
        saveTooltipFadeTimerRef.current = window.setTimeout(
          () => setSaveTooltipFading(false),
          SAVE_TOOLTIP_FADE_DURATION,
        );
      },
      SAVE_TOOLTIP_DURATION,
    );
  }, []);

  // Check the latest preference even if the tray was opened mid-insertion.
  useEffect(() => {
    hintsRef.current = hints;
    if (hints) return;
    hideSaveTooltip();
  }, [hideSaveTooltip, hints]);

  const coverCartridgeScreen = useCallback(() => {
    cartridgeScreenCoveredRef.current = true;
    setCartridgeScreenCovered(true);
  }, []);

  const revealCartridgeScreen = useCallback(() => {
    if (!cartridgeScreenCoveredRef.current) return;
    cartridgeScreenCoveredRef.current = false;
    setCartridgeScreenCovered(false);
  }, []);

  useEffect(() => () => {
    cartridgeAnimationRunRef.current += 1;
    cartridgeSwitchRunRef.current += 1;
    cartridgeSwitchingRef.current = false;
    cartridgeStartingRef.current = false;
    pauseOnStartupRef.current = false;
    suppressSaveTooltipRef.current = false;

    window.clearTimeout(saveTooltipTimerRef.current);
    window.clearTimeout(saveTooltipFadeTimerRef.current);
    window.clearTimeout(cartridgeAnimationTimerRef.current);
  }, []);

  const replayCartridgeInsertion = useCallback(({ holdGame = false } = {}) => {
    if (!romRef.current) {
      setCartridgePreflight(false);
      return;
    }
    const run = cartridgeAnimationRunRef.current + 1;
    cartridgeAnimationRunRef.current = run;
    window.clearTimeout(cartridgeAnimationTimerRef.current);
    hideSaveTooltip();
    setCartridgeAnimationKey((value) => value + 1);
    setCartridgeInserting(true);
    setInsertionHoldsGame(holdGame);
    cartridgeAnimationTimerRef.current = window.setTimeout(
      () => {
        if (cartridgeAnimationRunRef.current !== run) return;
        setCartridgePreflight(false);
        setCartridgeInserting(false);
      },
      560,
    );
  }, [hideSaveTooltip]);

  return {
    cartridgeAnimationTimerRef, cartridgeAnimationRunRef, cartridgeSwitchRunRef, cartridgeSwitchingRef,
    cartridgeStartingRef, pauseOnStartupRef, suppressSaveTooltipRef, hintsRef,
    cartridgePresent, setCartridgePresent, cartridgeInserting, setCartridgeInserting, insertionHoldsGame,
    cartridgeSwitching, setCartridgeSwitching, cartridgeStarting, setCartridgeStarting, cartridgeBusy,
    cartridgePreflight, setCartridgePreflight, cartridgeScreenCovered, coverCartridgeScreen, revealCartridgeScreen,
    cartridgeName, setCartridgeName, cartridgeKind, setCartridgeKind, cartridgeArtwork, setCartridgeArtwork,
    cartridgeAnimationKey, setCartridgeAnimationKey, replayCartridgeInsertion,
    showSaveTooltip, saveTooltipFading, hideSaveTooltip, offerSaveTooltip,
  };
}
