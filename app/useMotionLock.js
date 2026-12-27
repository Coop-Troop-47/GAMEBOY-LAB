import { useCallback, useState } from "react";

// A drawer, a cartridge and the console can move together. Release navigation
// only when the last finite movement ends, including cancellation.
export function useMotionLock() {
  const [pending, setPending] = useState(0);
  const lockUntil = useCallback((animations) => {
    const active = animations.filter((animation) => {
      const { endTime } = animation.effect.getComputedTiming();
      return animation.playState === "running" && Number.isFinite(endTime) && endTime > 1;
    });
    if (!active.length) return;
    setPending((count) => count + 1);
    Promise.allSettled(active.map((a) => a.finished)).then(() => setPending((count) => count - 1));
  }, []);
  return [pending > 0, lockUntil];
}

export function blockNavigation(event) {
  if (event.key === "Tab" || !event.target.closest("button, summary")) return;
  event.preventDefault();
  event.stopPropagation();
}
