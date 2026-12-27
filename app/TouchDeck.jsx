import { ActionButtons, Dpad, MetaButton } from "./GameControls";
import { ShellPaint } from "./ShellPaint";
import { findShell } from "./lib/shells";
import "./touch.css";

// Screen-only mode on a touch screen. The console is in pieces, so its controls sit on
// two offcuts of the case: under an upright screen or beside a sideways one.
export function TouchDeck({ model, shellColour, state, beside, pressedButtons, pressButton }) {
  const { paint } = findShell(model, shellColour);
  const controls = { pressedButtons, pressButton };
  return (
    <div className={`touch-deck ${beside ? "beside" : ""}`} data-state={state} inert={state === "leaving" || state === "away"}
      role="group" aria-label="Game Boy controls">
      <div className={`touch-plate plate-left ${model}`} data-shell={shellColour}>
        {paint && <ShellPaint design={paint} />}
        <Dpad model={model} {...controls} />
        <div className="meta-buttons"><MetaButton label="Select" button="select" {...controls} /></div>
      </div>
      <div className={`touch-plate plate-right ${model}`} data-shell={shellColour}>
        {paint && <ShellPaint design={paint} />}
        <ActionButtons model={model} {...controls} />
        <div className="meta-buttons"><MetaButton label="Start" button="start" {...controls} /></div>
      </div>
    </div>
  );
}
