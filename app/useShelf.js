import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { holdCartridge } from "./lib/heldCartridge";
import { playSound } from "./lib/deskSounds";
import { createShelf } from "./lib/shelf";

const TOUCH_HOLD = 240;

// Pointer handling for the loose cartridges. It lives outside React so a
// moving cartridge never renders the library. Mouse drags start after a few
// pixels. On touch, pull sideways or hold, so an upward swipe still scrolls.
export function useShelf(options) {
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });

  const shelfRef = useRef(null);
  const { tray, out } = options;
  useEffect(() => shelfRef.current?.show(out), [out]);
  useEffect(() => tray.onAway(() => shelfRef.current?.putAway()), [tray]);

  return useCallback((surface) => {
    const shelf = createShelf(surface, latest.current.tray);
    shelfRef.current = shelf;
    shelf.show(latest.current.out);
    const controller = new window.AbortController();
    let press = null;
    let held = null;
    let raised = null;
    let skipClick = false;
    let thump = 0;
    const on = (target, names, handler, settings) => {
      for (const name of names) target.addEventListener(name, handler, { signal: controller.signal, ...settings });
    };
    const cardAt = (target) => target.closest?.("[data-library-id]");

    function raise(card) {
      raised = card;
      shelf.raise(card);
    }

    function letGo() {
      window.clearTimeout(press?.timer);
      press = null;
    }

    function pickUp() {
      window.clearTimeout(press.timer);
      const { card, rom, id, x, y } = press;
      const { rigRef, canPickUp, onPickUp } = latest.current;
      if (!canPickUp || !card.isConnected || !rigRef.current) return letGo();
      skipClick = true;
      window.clearTimeout(thump);
      raise(null);
      card.setPointerCapture(id);
      held = holdCartridge({ card, rig: rigRef.current, x, y });
      playSound("lift", { at: card });
      onPickUp(rom);
    }

    function finish(cancelled) {
      const { card, rom } = press;
      letGo();
      const cartridge = held;
      held = null;
      const { onDrop, onPickUp } = latest.current;
      const inserted = !cancelled && cartridge.isOver() && onDrop(rom, cartridge.release());
      onPickUp(null);
      if (inserted) {
        cartridge.dispose();
        // Its spot stays empty until the tray is away.
        card.dataset.held = "true";
        return;
      }
      // Landing bumps the neighbours before everything settles.
      cartridge.goHome().then((landed) => {
        if (!landed || controller.signal.aborted) return;
        playSound("drop", { at: card });
        if (held) return;
        raised = null;
        raise(card);
        thump = window.setTimeout(() => raise(card.matches(":hover") ? card : null), 130);
      });
    }

    on(surface, ["pointerover"], (event) => {
      if (!held) raise(cardAt(event.target) ?? null);
    });
    on(surface, ["pointerleave"], () => {
      if (!held) raise(null);
    });
    on(surface, ["focusin"], (event) => {
      if (!held && event.target.matches(":focus-visible")) raise(cardAt(event.target) ?? null);
    });
    on(surface, ["focusout"], () => {
      if (!held && raised && !raised.matches(":hover")) raise(null);
    });

    on(surface, ["pointerdown"], (event) => {
      if (event.button !== 0 || !event.isPrimary || held) return;
      skipClick = false;
      const card = cardAt(event.target);
      const rom = card && latest.current.findRom(card.dataset.libraryId);
      if (!rom || !latest.current.canPickUp) return;
      letGo();
      const touch = event.pointerType !== "mouse";
      press = { card, rom, touch, id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY };
      if (touch) press.timer = window.setTimeout(pickUp, TOUCH_HOLD);
    });
    on(window, ["pointermove"], (event) => {
      if (event.pointerId !== press?.id) return;
      press.x = event.clientX;
      press.y = event.clientY;
      if (!held) {
        const dx = Math.abs(press.x - press.startX);
        const dy = Math.abs(press.y - press.startY);
        if (Math.hypot(dx, dy) < (press.touch ? 9 : 5)) return;
        if (press.touch && dy > dx) return letGo();
        pickUp();
      }
      held?.move(event.clientX, event.clientY);
    });
    on(window, ["pointerup", "pointercancel"], (event) => {
      if (event.pointerId !== press?.id) return;
      if (held) finish(event.type === "pointercancel");
      else letGo();
    });
    on(window, ["blur"], () => {
      if (held) finish(true);
      else letGo();
    });
    on(window, ["keydown"], (event) => {
      if (!held || event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      finish(true);
    }, { capture: true });
    // Once a cartridge is in hand, the finger must not scroll the shelf.
    on(surface, ["touchmove"], (event) => {
      if (held && event.cancelable) event.preventDefault();
    }, { passive: false });
    on(surface, ["contextmenu"], (event) => {
      if (held || press?.touch) event.preventDefault();
    });
    on(surface, ["dragstart"], (event) => event.preventDefault());
    on(surface, ["click"], (event) => {
      if (!event.detail || !skipClick) return;
      event.preventDefault();
      event.stopPropagation();
    }, { capture: true });

    return () => {
      controller.abort();
      shelf.dispose();
      shelfRef.current = null;
      window.clearTimeout(thump);
      if (held) {
        held.dispose();
        latest.current.onPickUp(null);
      }
      letGo();
    };
  }, []);
}
