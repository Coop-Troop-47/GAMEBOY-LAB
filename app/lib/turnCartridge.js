import { turnCart } from "./render/carts";

// A seated cartridge faces out of the back of the console, as a real one does, and
// comes and goes with its label to the player. This turns it over on the way.
export const BACK = 180;
export const FRONT = 0;

// Air left under a cartridge before it may turn, in its own element's units.
const GAP = 16;

// How far a seated cartridge has to come straight up to be clear of its slot. Its top
// stands above the case by as much as `top` is negative.
export const clearOfSlot = (cart) => cart.offsetHeight + cart.offsetTop + GAP;

// Returns the animation that times it.
export function turnCartridge(cart, from, to, { duration, delay = 0 }) {
  if (!cart?.animate) return null;
  const clock = cart.animate(null, { duration, delay, easing: "cubic-bezier(.45,0,.3,1)", fill: "both" });
  let last = null;
  const tick = () => {
    if (clock.playState === "idle" || !cart.isConnected) return;
    const angle = from + (to - from) * (clock.effect.getComputedTiming().progress ?? 0);
    if (angle !== last) turnCart(cart, last = angle);
    if (clock.playState !== "finished") window.requestAnimationFrame(tick);
  };
  tick();
  return clock;
}

export function settleCartridge(cart, turn) {
  turn?.cancel();
  if (cart) turnCart(cart, BACK);
}
