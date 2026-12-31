import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { spinShell } from "./lib/shellSpin";

// The case on the console trails the one that was picked until it has turned.
export function useShellColour({ rigRef, model, colour, viewMode, motion, level }) {
  const { lockUntil, shellTurning } = motion;
  const [worn, setWorn] = useState({ model, colour });
  const spinRef = useRef(null);
  const shown = worn.model === model ? worn.colour : colour;

  const change = useEffectEvent(() => {
    if (shown === colour && worn.model === model) return;
    const rig = rigRef.current;
    if (worn.model !== model || viewMode !== "console" || !rig?.animate || "inspecting" in rig.dataset) {
      setWorn({ model, colour });
      return;
    }
    const animation = spinShell(rig, {
      level, from: shown, to: colour,
      // The swap has to land in the frame where the console is edge on.
      wear: (next) => flushSync(() => setWorn({ model, colour: next })),
    });
    if (!animation) return;
    spinRef.current = animation;
    lockUntil("shell", [animation]).then(() => {
      if (spinRef.current === animation) spinRef.current = null;
    });
  });

  useEffect(() => {
    if (shellTurning) return;
    // flushSync cannot run inside an effect.
    const frame = window.requestAnimationFrame(() => change());
    return () => window.cancelAnimationFrame(frame);
  }, [colour, model, shellTurning]);
  useLayoutEffect(() => () => spinRef.current?.cancel(), [model]);

  return shown;
}
