import { useLayoutEffect, useRef } from "react";
import { turnDial } from "./lib/volumeDial";

// Audio changes immediately. During a stroke, coalesce repeated clicks into
// one return stroke to the latest setting. Never restart a hidden animation.
export function useVolumeDial({ rigRef, model, wide, muted, volume, visible, motion }) {
  const { presentationAnimationLocked, lockUntil } = motion;
  const shown = useRef(muted);
  const active = useRef(null);
  useLayoutEffect(() => () => active.current?.cancel(), [model, wide, visible]);
  useLayoutEffect(() => {
    if (shown.current === muted || active.current) return;
    shown.current = muted;
    const rig = rigRef.current;
    if (!visible || !volume || presentationAnimationLocked || !rig?.animate
      || "turning" in rig.dataset || "inspecting" in rig.dataset || "swapping" in rig.dataset) return;
    const anim = turnDial(rig, wide, muted ? volume : 0, muted ? 0 : volume);
    if (!anim) return;
    active.current = anim;
    const release = () => { active.current = null; };
    anim.finished.then(release, release);
    lockUntil("dial", [anim]);
  }, [muted, volume, model, wide, visible, presentationAnimationLocked, lockUntil, rigRef]);
}
