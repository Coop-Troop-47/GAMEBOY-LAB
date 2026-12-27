import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { createTray } from "./lib/tray";

// The library tray. `out` is true from the moment it is pulled or opened until it
// has slid all the way back, which is longer than the library counts as open.
// `carrying` is true while a cartridge from it is in the hand.
export function useTray(open, carrying) {
  const [tray] = useState(createTray);
  const [isOut, setIsOut] = useState(false);
  if (open && !isOut) setIsOut(true);
  useLayoutEffect(() => tray.slide(open), [open, tray]);
  useLayoutEffect(() => tray.stepAside(carrying), [carrying, tray]);
  useEffect(() => tray.onAway(() => setIsOut(false)), [tray]);
  const pullTray = useCallback(() => setIsOut(true), []);
  return { tray, trayOut: open || isOut, trayRef: tray.attach, pullTray };
}
