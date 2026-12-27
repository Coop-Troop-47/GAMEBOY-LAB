import { flushSync } from "react-dom";

// pixel-sweep.svg is 256 cells wide. Larger windows use larger pixels, so the
// opaque part of the pattern always reaches the far corner.
const MIN_CELL = 8;
const REACH = 232;
const LEAD_IN = 12;
// Phones can include the hidden address bar in the captured picture.
const MARGIN = 120;

let latest = null;

// The browser holds a picture of the old theme while the live page, already in
// the new one, is revealed over it. Browsers without this change at once.
export function sweepTheme(apply) {
  if (!document.startViewTransition || document.hidden) {
    apply();
    return;
  }
  const root = document.documentElement;
  const distance = window.innerWidth + window.innerHeight + MARGIN;
  const cell = Math.max(MIN_CELL, Math.ceil(distance / REACH));
  root.style.setProperty("--sweep-cell", `${cell}px`);
  root.style.setProperty("--sweep-steps", Math.ceil(distance / cell / 2) + LEAD_IN);
  root.dataset.themeSweep = "";
  const sweep = document.startViewTransition(() => flushSync(apply));
  latest = sweep;
  // A second change skips the first sweep, which is not an error.
  sweep.ready.catch(() => {});
  sweep.finished.finally(() => {
    if (latest !== sweep) return;
    delete root.dataset.themeSweep;
    root.style.removeProperty("--sweep-cell");
    root.style.removeProperty("--sweep-steps");
  });
}
