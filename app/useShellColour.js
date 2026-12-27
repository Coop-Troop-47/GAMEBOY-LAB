import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { spinShell } from "./lib/shellSpin";

// The case on the console trails the one that was picked until it has turned.
export function useShellColour({ rigRef, model, colour, wide, viewMode, lockUntil }) {
  const [worn, setWorn] = useState({ model, colour });
  const [turning, setTurning] = useState(false);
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
      model, wide, from: shown, to: colour,
      // The swap has to land in the frame where the console is edge on.
      wear: (next) => flushSync(() => setWorn({ model, colour: next })),
    });
    spinRef.current = animation;
    lockUntil([animation]);
    setTurning(true);
    const done = () => {
      if (spinRef.current !== animation) return;
      spinRef.current = null;
      setTurning(false);
    };
    animation.finished.then(done, done);
  });

  useEffect(() => {
    if (spinRef.current) return;
    // flushSync cannot run inside an effect.
    const frame = window.requestAnimationFrame(() => change());
    return () => window.cancelAnimationFrame(frame);
  }, [colour, model, turning]);
  useLayoutEffect(() => () => spinRef.current?.cancel(), [model]);

  return [shown, turning];
}
