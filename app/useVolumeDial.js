import { useLayoutEffect, useRef, useState } from "react";
import { whenLevel } from "./lib/consoleTilt";
import { turnDial } from "./lib/volumeDial";

// Audio changes immediately. During a stroke, coalesce repeated clicks into
// one return stroke to the latest setting. Never restart a hidden animation.
export function useVolumeDial({ rigRef, model, wide, muted, volume, visible, motion }) {
  const { presentationAnimationLocked, lockUntil } = motion;
  const shown = useRef(muted);
  const active = useRef(null);
  const [looks, look] = useState(0);
  useLayoutEffect(() => () => active.current?.cancel(), [model, wide, visible]);
  useLayoutEffect(() => {
    if (shown.current === muted || active.current) return;
    const rig = rigRef.current;
    const stays = !visible || !volume || presentationAnimationLocked || !rig?.animate
      || "inspecting" in rig.dataset || "swapping" in rig.dataset;
    const settling = !stays && whenLevel();
    if (settling) {
      settling.then(() => look((count) => count + 1));
      return;
    }
    shown.current = muted;
    if (stays || "turning" in rig.dataset) return;
    const anim = turnDial(rig, wide, muted ? volume : 0, muted ? 0 : volume);
    if (!anim) return;
    active.current = anim;
    const release = () => { active.current = null; };
    anim.finished.then(release, release);
    lockUntil("dial", [anim]);
  }, [muted, volume, model, wide, visible, presentationAnimationLocked, lockUntil, rigRef, looks]);
}
