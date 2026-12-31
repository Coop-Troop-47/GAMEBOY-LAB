import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { playSound } from "./lib/deskSounds";
import { showCart } from "./lib/render/carts";
import { BACK, FRONT } from "./lib/turnCartridge";

const LOAD_HOLD_DURATION = 1000;
// One tick for each cell of the gauge. Its CSS lights them at the same moments.
const CELLS = 8;
// How long a press that was too short leaves the gauge up, to say what to do.
const TOLD_FOR = 1300;
// What the hold costs, in the gauge's few words and in full.
const costOf = (holdVerb, keepsPlace) => {
  if (holdVerb === "REMOVE") return ["KEEP HOLDING", "Confirm afterwards. Saves are kept."];
  if (holdVerb === "OVERWRITE") return ["REPLACES SAVE", "The state saved there is replaced."];
  return keepsPlace
    ? ["KEEP HOLDING", "Your place in the current game is kept."]
    : ["LOSES PROGRESS", "Unsaved progress will be lost."];
};

export function HoldToLoadButton({
  children,
  className = "",
  confirmName,
  holdVerb = "LOAD",
  keepsPlace = false,
  onConfirm,
  requiresHold = false,
  ...buttonProps
}) {
  const buttonRef = useRef(null);
  const holdTimerRef = useRef(0);
  const ticksRef = useRef([]);
  const holdingRef = useRef(false);
  const [holding, setHolding] = useState(false);
  // How the last press ended, for a moment: "short" or "done".
  const [ended, setEnded] = useState("");

  const cancelHold = useCallback(() => {
    window.clearTimeout(holdTimerRef.current);
    ticksRef.current.forEach((stop) => stop());
    ticksRef.current = [];
    holdTimerRef.current = 0;
    if (holdingRef.current) setEnded("short");
    holdingRef.current = false;
    setHolding(false);
  }, []);

  const beginHold = useCallback(() => {
    if (!requiresHold || holdingRef.current || buttonProps.disabled) return;
    holdingRef.current = true;
    setHolding(true);
    setEnded("");
    ticksRef.current = Array.from({ length: CELLS }, (_, i) => playSound("notch", {
      at: buttonRef.current, delay: i * LOAD_HOLD_DURATION / CELLS, note: i - 5, loudness: 0.6 + i * 0.05,
    }));
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = 0;
      ticksRef.current = [];
      holdingRef.current = false;
      setHolding(false);
      setEnded("done");
      playSound("release", { at: buttonRef.current });
      onConfirm();
    }, LOAD_HOLD_DURATION);
  }, [buttonProps.disabled, onConfirm, requiresHold]);

  useEffect(() => {
    if (!ended) return;
    const timer = window.setTimeout(() => setEnded(""), TOLD_FOR);
    return () => window.clearTimeout(timer);
  }, [ended]);
  useEffect(() => cancelHold, [cancelHold]);
  useEffect(() => {
    if (!requiresHold || buttonProps.disabled) cancelHold();
  }, [buttonProps.disabled, cancelHold, requiresHold]);

  useEffect(() => {
    if (!holding) return;
    window.addEventListener("blur", cancelHold);
    document.addEventListener("visibilitychange", cancelHold);
    return () => {
      window.removeEventListener("blur", cancelHold);
      document.removeEventListener("visibilitychange", cancelHold);
    };
  }, [cancelHold, holding]);

  const [warning, cost] = costOf(holdVerb, keepsPlace);
  const safetyLabel = `Hold for 1 second to ${holdVerb.toLowerCase()} ${confirmName}. ${cost}`;

  return (
    <button
      {...buttonProps}
      ref={buttonRef}
      className={`${className} hold-to-load`}
      type="button"
      aria-label={requiresHold ? safetyLabel : buttonProps["aria-label"]}
      data-destructive={["REMOVE", "OVERWRITE"].includes(holdVerb) || undefined}
      data-requires-hold={requiresHold ? "true" : "false"}
      data-holding={holding ? "true" : "false"}
      data-told={ended === "short" && requiresHold ? "" : undefined}
      title={requiresHold ? safetyLabel : buttonProps.title}
      onPointerDown={(event) => {
        if (!requiresHold || event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        beginHold();
      }}
      onPointerUp={(event) => {
        if (!requiresHold) return;
        event.preventDefault();
        cancelHold();
      }}
      onBlur={cancelHold}
      onPointerMove={(event) => {
        if (!holdingRef.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right
          || event.clientY < rect.top || event.clientY > rect.bottom) cancelHold();
      }}
      onLostPointerCapture={cancelHold}
      onPointerCancel={cancelHold}
      onPointerLeave={() => {
        if (requiresHold) cancelHold();
      }}
      onKeyDown={(event) => {
        if (!requiresHold || !["Enter", " "].includes(event.key) || event.repeat) return;
        event.preventDefault();
        beginHold();
      }}
      onKeyUp={(event) => {
        if (!requiresHold || !["Enter", " "].includes(event.key)) return;
        event.preventDefault();
        cancelHold();
      }}
      onClick={(event) => {
        if (requiresHold) {
          event.preventDefault();
          return;
        }
        onConfirm();
      }}
      onContextMenu={(event) => {
        if (requiresHold) event.preventDefault();
      }}
    >
      {children}
      {requiresHold && (
        <span className="hold-gauge" aria-hidden="true">
          <b>{holding || ended === "done" ? warning : `HOLD TO ${holdVerb}`}</b>
          <span className="hold-cells" />
        </span>
      )}
    </button>
  );
}

// The cartridge in the slot, with its label to the player only while it waits to go in.
function SeatedCartridge({ artwork, kind, plastic, waiting }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    showCart(ref.current, { artwork, kind, plastic }, waiting ? FRONT : BACK);
  }, [artwork, kind, plastic, waiting]);
  return <div className="game-cartridge" ref={ref}><canvas className="cart-view" aria-hidden="true" /></div>;
}

export function CartridgeDock({
  animationKey,
  cartridgeArtwork,
  cartridgeKind,
  plastic,
  cartridgeName,
  disabled,
  inserting,
  onHoverChange,
  onOpenSaves,
  showTooltip,
  waiting,
}) {
  const displayName = cartridgeName.length > 28
    ? `${cartridgeName.slice(0, 25)}…`
    : cartridgeName;
  return (
    <>
      <div className="cartridge-visual-rig" key={animationKey}>
        <SeatedCartridge artwork={cartridgeArtwork} kind={cartridgeKind} plastic={plastic} waiting={waiting} />
      </div>
      <div className="cartridge-hover-rig">
        <button
          className="cartridge-hover-target"
          type="button"
          aria-label={`Open save options for ${cartridgeName}`}
          aria-controls="save-drawer"
          disabled={disabled}
          onClick={onOpenSaves}
          onPointerMove={() => onHoverChange(true)}
          onPointerLeave={() => onHoverChange(false)}
          onFocus={() => onHoverChange(true)}
          onBlur={() => onHoverChange(false)}
          data-inserting={inserting ? "true" : "false"}
        >
          <span className="visually-hidden">SAVE OPTIONS</span>
        </button>
      </div>
      <div className="cartridge-tooltip-layer">
        <div className="cartridge-info-tooltip">
          <span>{cartridgeKind === "gbc" ? "GBC" : "GB"} CARTRIDGE</span>
          <strong>{displayName}</strong>
          <b>CLICK FOR SAVE OPTIONS</b>
        </div>
      </div>
      <span className="cartridge-collision-anchor" aria-hidden="true" />
      <div
        className={`cartridge-prompt-hint ${showTooltip ? "visible" : ""}`}
        role="status"
        aria-hidden={!showTooltip}
      >
        <span>HOVER FOR SAVE OPTIONS</span>
        <b aria-hidden="true">↓</b>
      </div>
    </>
  );
}
