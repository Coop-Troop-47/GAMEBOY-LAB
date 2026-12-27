import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createFlipSign } from "./lib/flipSign";

const PLAIN = "--chalk";
const GOOD = "--acid";
const MADE = "--cyan";
const BAD = "--magenta";
// How long the last word stays up after the cartridge is down.
const LINGER = 900;
const FOUND_FOR = 950;

// What the sign says in each part of the scene: [word, colour, flash, wait before it].
// The cover is already being looked for while the arms put the cartridge together.
const WORDS = {
  outline: () => [["BUILDING", PLAIN], ["FINDING ART", PLAIN, false, 1650]],
  checking: () => [["FINDING ART", PLAIN]],
  fallback: () => [["NO ART FOUND", MADE, true]],
  painting: (made) => made ? [["GENERATING", MADE]] : [["ARTWORK FOUND!", GOOD, true], ["PRINTING", PLAIN, false, FOUND_FOR]],
  shelving: () => [["ADDED!", GOOD, true]],
  duplicate: () => [["ALREADY ADDED", MADE, true]],
  twin: () => [["ALREADY ADDED", MADE]],
  error: () => [["CAN'T ADD IT", BAD, true]],
};

// The sign hangs above the cartridge and says one or two words at a time. It is let
// down as the scene starts and pulled up a moment after it has ended.
export function CatalogueSign({ cataloguing }) {
  const [hanging, setHanging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  if (cataloguing && (!hanging || leaving)) {
    setHanging(true);
    setLeaving(false);
  }
  const phase = cataloguing?.phase;
  const made = cataloguing?.artworkSource === "generated";

  useEffect(() => {
    if (cataloguing || !hanging) return;
    const timer = window.setTimeout(() => setLeaving(true), LINGER);
    return () => window.clearTimeout(timer);
  }, [cataloguing, hanging]);

  return hanging && (
    <div className="catalogue-sign" aria-hidden="true" data-leaving={leaving ? "" : undefined}
      onAnimationEnd={() => { if (leaving) setHanging(false); }}>
      <SignBoard phase={phase} made={made} />
    </div>
  );
}

function SignBoard({ phase, made }) {
  const canvasRef = useRef(null);
  const signRef = useRef(null);
  const wordRef = useRef("");

  useLayoutEffect(() => {
    signRef.current = createFlipSign(canvasRef.current);
    return () => signRef.current.stop();
  }, []);

  useLayoutEffect(() => {
    if (!phase) return;
    const style = window.getComputedStyle(canvasRef.current);
    const show = ([word, colour, flash]) => {
      if (wordRef.current === word) return;
      wordRef.current = word;
      canvasRef.current.dataset.word = word;
      signRef.current.show(word, style.getPropertyValue(colour).trim(), flash);
    };
    const [first, ...rest] = WORDS[phase](made);
    show(first);
    const timers = rest.map((line) => window.setTimeout(() => show(line), line[3]));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [phase, made]);

  return <canvas ref={canvasRef} />;
}
