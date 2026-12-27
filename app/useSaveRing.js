import { useCallback, useRef, useState } from "react";
import { arrangeRing } from "./lib/ringPhysics";
import { MAX_SLOTS } from "./lib/saveStore";

let lastId = 0;
const newId = () => (lastId += 1);

// What the save ring holds and which cartridge faces the player. The movement
// itself is in lib/saveRing.js.
export function useSaveRing({ open, saveSlots, onTurn }) {
  const controlsRef = useRef(null);
  const loadedRef = useRef(false);
  const [ring, setRing] = useState({ out: false, slots: null, carts: [] });
  const [frontId, setFrontId] = useState(null);

  // The ring stays out until its cartridge is back in the slot. On the way there it
  // keeps what it held, so nothing changes in the air.
  if (open && (!ring.out || ring.slots !== saveSlots)) {
    const carts = arrangeRing(ring.out ? ring.carts : [], saveSlots, newId);
    setRing({ out: true, slots: saveSlots, carts });
    if (!ring.out) setFrontId(carts[0].id);
  }

  // `moved` means the ring changed around the player, who did not turn it.
  const showFront = useCallback((id, moved) => {
    setFrontId(id);
    if (!moved) onTurn();
  }, [onTurn]);
  const dropCart = useCallback((id) => setRing((now) => ({ ...now, carts: now.carts.filter((cart) => cart.id !== id) })), []);
  const putAway = useCallback(() => setRing({ out: false, slots: null, carts: [] }), []);
  const step = useCallback((by) => controlsRef.current?.step(by), []);

  const stamp = useCallback(() => controlsRef.current?.stamp(), []);

  const kept = ring.carts.filter((cart) => !cart.gone);
  const place = Math.max(0, kept.findIndex((cart) => cart.id === frontId));
  const freeSlot = Array.from({ length: MAX_SLOTS }, (_, slot) => slot).find((slot) => !saveSlots[slot]) ?? null;
  return {
    controlsRef, loadedRef, carts: ring.carts, out: ring.out, returning: ring.out && !open,
    front: kept[place] ?? null, place, count: kept.length, freeSlot, showFront, dropCart, putAway, step, stamp,
  };
}
