import { BACK, FRONT, settleCartridge, turnCartridge } from "./lib/turnCartridge";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ARRIVAL_MS, HOLD_MS, INSERTION_MS, TURN_MS, playSeatImpact } from "./lib/seatImpact";

const SAVE_TOOLTIP_DURATION = 1500;
// How far past the top of the page a turning cartridge starts, so that none of it shows.
const ABOVE = 60;
const SAVE_TOOLTIP_FADE_DURATION = 300;

// The cartridge as an object: which one is out, whether it is moving, and the
// save tooltip that follows it into the slot.
export function useCartridge({ hints, romRef, deviceRigRef }) {
  const saveTooltipTimerRef = useRef(0);
  const saveTooltipFadeTimerRef = useRef(0);
  const suppressSaveTooltipRef = useRef(false);
  const insertionRef = useRef(null);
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
  const [cartridgePlastic, setCartridgePlastic] = useState("grey");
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
    insertionRef.current?.resolve();
    insertionRef.current = null;
    cartridgeSwitchRunRef.current += 1;
    cartridgeSwitchingRef.current = false;
    cartridgeStartingRef.current = false;
    pauseOnStartupRef.current = false;
    suppressSaveTooltipRef.current = false;

    window.clearTimeout(saveTooltipTimerRef.current);
    window.clearTimeout(saveTooltipFadeTimerRef.current);
  }, []);

  const cancelInsertion = useCallback(() => {
    insertionRef.current?.resolve();
    insertionRef.current = null;
    setCartridgeInserting(false);
    setCartridgePreflight(false);
  }, []);

  // Both a new cartridge and a returning console wait for the same slide.
  // A superseded slide releases its waiter without ending its replacement.
  const startInsertion = useCallback((holdGame = false) => {
    insertionRef.current?.resolve();
    return new Promise((resolve) => {
      insertionRef.current = { resolve };
      setInsertionHoldsGame(holdGame);
      setCartridgeInserting(true);
    });
  }, []);

  useLayoutEffect(() => {
    const pending = insertionRef.current;
    if (!cartridgeInserting || !pending) return;
    const rig = deviceRigRef.current;
    const cart = rig?.querySelector(".game-cartridge");
    const slide = cart?.getAnimations?.()
      .find((animation) => animation.animationName === "cartridge-slide-in");
    const wait = insertionHoldsGame ? ARRIVAL_MS : 0;
    // Once the arms are gone it flies in from right off the page, faster and faster, until the
    // slide takes it down into the slot.
    const { bottom, width } = cart?.getBoundingClientRect() ?? {};
    const flight = wait && width ? cart.animate(
      { translate: [`0 ${-(bottom / (width / cart.offsetWidth) + ABOVE)}px`, "0 0"] },
      { duration: wait, easing: "cubic-bezier(.35, .3, .8, .7)", fill: "backwards" },
    ) : null;
    // It waits above the slot, label to the player, until it has turned away. An arriving
    // one turns at the end of its flight.
    const hold = wait || HOLD_MS;
    playSeatImpact(rig, hold);
    const turn = turnCartridge(cart, FRONT, BACK, { duration: TURN_MS, delay: hold - HOLD_MS });
    const finish = () => {
      flight?.cancel();
      if (insertionRef.current !== pending) return;
      settleCartridge(cart, turn);
      cancelInsertion();
    };
    // A hidden tab or a detached element may never report completion.
    const timer = window.setTimeout(finish, (slide ? INSERTION_MS * 2 : INSERTION_MS) + hold);
    slide?.finished.then(finish, finish);
    return () => {
      window.clearTimeout(timer);
      flight?.cancel();
      settleCartridge(cart, turn);
    };
  }, [cancelInsertion, cartridgeAnimationKey, cartridgeInserting, deviceRigRef, insertionHoldsGame]);

  const replayCartridgeInsertion = useCallback(({ holdGame = false } = {}) => {
    if (!romRef.current) {
      cancelInsertion();
      return;
    }
    hideSaveTooltip();
    setCartridgeAnimationKey((value) => value + 1);
    return startInsertion(holdGame);
  }, [cancelInsertion, hideSaveTooltip, romRef, startInsertion]);

  return {
    startInsertion, cancelInsertion, cartridgeSwitchRunRef, cartridgeSwitchingRef,
    cartridgeStartingRef, pauseOnStartupRef, suppressSaveTooltipRef, hintsRef,
    cartridgePresent, setCartridgePresent, cartridgeInserting, insertionHoldsGame,
    cartridgeSwitching, setCartridgeSwitching, cartridgeStarting, setCartridgeStarting, cartridgeBusy,
    cartridgePreflight, setCartridgePreflight, cartridgeScreenCovered, coverCartridgeScreen, revealCartridgeScreen,
    cartridgeName, setCartridgeName, cartridgeKind, setCartridgeKind, cartridgePlastic, setCartridgePlastic, cartridgeArtwork, setCartridgeArtwork,
    cartridgeAnimationKey, setCartridgeAnimationKey, replayCartridgeInsertion,
    showSaveTooltip, saveTooltipFading, hideSaveTooltip, offerSaveTooltip,
  };
}
