import { memo, useLayoutEffect, useRef } from "react";
import "./solid.css";
import { outlineOf, showConsole } from "./lib/render/console";

// The console itself, drawn on the graphics card. The page's own elements stay on top
// of it for clicks, touch and screen readers, and hold the screen.
export const SolidConsole = memo(function SolidConsole({ model, form, shell, pressedButtons, lit }) {
  const shadowRef = useRef(null);
  const viewRef = useRef(null);
  useLayoutEffect(() => {
    const view = showConsole(shadowRef.current.parentElement, { model, form, lit });
    viewRef.current = view;
    view.fit();
    return () => {
      viewRef.current = null;
      view.remove();
    };
    // One that takes over with a game in it is already lit. The effect below fades the rest.
  }, [model, form]);
  const worn = useRef(shell);
  useLayoutEffect(() => {
    if (worn.current === shell) return;
    worn.current = shell;
    viewRef.current?.wear();
  }, [shell]);
  useLayoutEffect(() => { viewRef.current?.press(pressedButtons); }, [pressedButtons]);
  useLayoutEffect(() => {
    // An eject starts while the console is below the desk. Keep the last of the light
    // until it is back in view.
    const leaving = shadowRef.current.closest(".is-cartridge-switching:not(.is-cartridge-starting)");
    viewRef.current?.light(lit, leaving ? 260 : 0);
  }, [lit]);
  return (
    <svg ref={shadowRef} className="solid-shadow" aria-hidden="true"><path d={outlineOf(model, form, shell)} /></svg>
  );
});
