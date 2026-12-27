import { useEffect, useState } from "react";

// Long enough to notice it and read it twice.
const readTime = (text) => Math.min(9000, Math.max(4000, 2400 + text.length * 70));

// A line of text that comes and goes. Its time starts when it is on the page, not when
// it was written, and it stays there to animate out once `text` is empty.
export function Hint({ className, text, onRead }) {
  const [shown, setShown] = useState(text);
  if (text && text !== shown) setShown(text);

  useEffect(() => {
    if (!text || !onRead) return;
    const timer = window.setTimeout(onRead, readTime(text));
    return () => window.clearTimeout(timer);
  }, [onRead, text]);

  return shown && (
    <div className={className} role="status" data-leaving={text ? undefined : ""}
      onAnimationEnd={() => { if (!text) setShown(""); }}>
      {shown}
    </div>
  );
}
