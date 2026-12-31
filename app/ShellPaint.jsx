import { memo, useLayoutEffect, useRef } from "react";
import { startPaint } from "./lib/shellPaint";

// Paint that never holds still and answers the light. A turning console tells it how
// far it has turned. Without a size it covers a flat plate.
export const ShellPaint = memo(function ShellPaint({ design, width, height }) {
  const canvasRef = useRef(null);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const turnTo = startPaint(canvas, design, width || canvas.clientWidth, height || canvas.clientHeight, !width);
    const tilt = (event) => turnTo(event.detail);
    const handheld = canvas.closest(".handheld");
    handheld?.addEventListener("shellturn", tilt);
    return () => handheld?.removeEventListener("shellturn", tilt);
  }, [design, width, height]);
  return <div className="shell-paint" aria-hidden="true"><canvas ref={canvasRef} /></div>;
});
