import { memo, useLayoutEffect, useRef } from "react";
import { mixPaint } from "./lib/labPaint";

// Paint that answers the light. The pointer or a finger carries the lamp, and a
// turning console tells it how far it has turned.
export const ShellPaint = memo(function ShellPaint({ design, width, height }) {
  const canvasRef = useRef(null);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const light = mixPaint(canvas, design, width || canvas.clientWidth, height || canvas.clientHeight);
    const now = { x: -0.35, y: -0.5 };
    const target = { ...now };
    let turn = 0;
    let frame = 0;
    let last = 0;
    const illuminate = () => light(now.x, now.y, turn, window.performance.now());
    illuminate();
    const follow = (time) => {
      frame = 0;
      const [dx, dy] = [target.x - now.x, target.y - now.y];
      const settled = Math.abs(dx) + Math.abs(dy) < 0.004;
      // Half the display rate is plenty for a glint, and leaves time for the game.
      if (!settled && time - last > 30) {
        last = time;
        now.x += dx * 0.24;
        now.y += dy * 0.24;
        illuminate();
      }
      if (!settled) frame = window.requestAnimationFrame(follow);
    };
    const aim = (event) => {
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width) return;
      const within = (value) => Math.max(-1.8, Math.min(1.8, value));
      target.x = within((event.clientX - bounds.left) / bounds.width * 2 - 1);
      target.y = within((event.clientY - bounds.top) / bounds.height * 2 - 1);
      frame ||= window.requestAnimationFrame(follow);
    };
    const tilt = (event) => {
      turn = event.detail;
      illuminate();
    };
    const handheld = canvas.closest(".handheld");
    window.addEventListener("pointermove", aim, { passive: true });
    window.addEventListener("pointerdown", aim, { passive: true });
    handheld?.addEventListener("shellturn", tilt);
    // Only the beaker needs idle motion. Touch controls share its paint,
    // but can be hidden behind the desk for the whole session.
    const idle = window.setInterval(() => {
      if (!frame && !turn && !document.hidden && canvas.checkVisibility?.({ visibilityProperty: true })) illuminate();
    }, 125);
    return () => {
      window.clearInterval(idle);
      window.cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", aim);
      window.removeEventListener("pointerdown", aim);
      handheld?.removeEventListener("shellturn", tilt);
    };
  }, [design, width, height]);
  return <div className="shell-paint" aria-hidden="true"><canvas ref={canvasRef} /></div>;
});
