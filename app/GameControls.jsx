import { useEffect, useRef } from "react";
import { ControlButton, DpadSurface } from "./Controls";

const DIRECTIONS = [
  { button: "up", label: "▲", sublabel: "Up" },
  { button: "left", label: "◀", sublabel: "Left" },
  { button: "right", label: "▶", sublabel: "Right" },
  { button: "down", label: "▼", sublabel: "Down" },
];
// The middle of the pad, as a share of its half width, presses nothing.
const DEAD_ZONE = 0.16;
// An axis counts once the thumb is within 67.5 degrees of it, which gives the
// four straight and four diagonal directions an equal slice each.
const AXIS_SHARE = Math.sin(Math.PI / 8);

function directionsAt(pad, { clientX, clientY }) {
  const bounds = pad.getBoundingClientRect();
  const x = (clientX - bounds.left) / bounds.width * 2 - 1;
  const y = (clientY - bounds.top) / bounds.height * 2 - 1;
  const distance = Math.hypot(x, y);
  if (distance < DEAD_ZONE) return [];
  const directions = [];
  if (Math.abs(x) > distance * AXIS_SHARE) directions.push(x < 0 ? "left" : "right");
  if (Math.abs(y) > distance * AXIS_SHARE) directions.push(y < 0 ? "up" : "down");
  return directions;
}

// Give these a `model` to have them drawn. On a console they are part of its solid model.
// The whole cross is one touch surface, so a thumb can roll between directions
// without lifting. The four buttons inside it serve keyboards and screen readers.
export function Dpad({ model, pressedButtons, pressButton }) {
  const pointer = useRef(null);
  const held = useRef([]);
  const hold = (directions) => {
    for (const button of held.current) if (!directions.includes(button)) pressButton(button, false, held);
    for (const button of directions) if (!held.current.includes(button)) pressButton(button, true, held);
    held.current = directions;
  };
  const letGo = (event) => {
    if (event.pointerId !== pointer.current) return;
    pointer.current = null;
    hold([]);
  };
  useEffect(() => () => {
    held.current.forEach((button) => pressButton(button, false, held));
    held.current = [];
  }, [pressButton]);

  const lean = (positive, negative) => Number(pressedButtons.has(positive)) - Number(pressedButtons.has(negative));
  return (
    <div
      className={["dpad", ...DIRECTIONS.filter(({ button }) => pressedButtons.has(button)).map(({ button }) => `press-${button}`)].join(" ")}
      aria-label="Directional pad"
      role="group"
      style={{
        "--dpad-tilt-x": `${lean("up", "down") * 5}deg`,
        "--dpad-tilt-y": `${lean("right", "left") * 5}deg`,
        "--dpad-press-x": `${lean("right", "left") * 1.25}px`,
        "--dpad-press-y": `${lean("down", "up") * 1.25}px`,
      }}
      onPointerDown={(event) => {
        event.preventDefault();
        if (pointer.current !== null || event.button !== 0) return;
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        hold(directionsAt(event.currentTarget, event));
      }}
      onPointerMove={(event) => {
        if (event.pointerId === pointer.current) hold(directionsAt(event.currentTarget, event));
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onLostPointerCapture={letGo}
      onContextMenu={(event) => event.preventDefault()}
    >
      {model && <DpadSurface model={model} />}
      {DIRECTIONS.map((direction) => (
        <ControlButton key={direction.button} className={`dpad-${direction.button}`} {...direction}
          onPress={pressButton} pressed={pressedButtons.has(direction.button)} pointer={false} />
      ))}
    </div>
  );
}

export function ActionButtons({ model, pressedButtons, pressButton }) {
  return (
    <div className="action-buttons">
      <ControlButton className="button-b" label="B" button="b" onPress={pressButton} pressed={pressedButtons.has("b")} />
      <ControlButton className="button-a" label="A" button="a" onPress={pressButton} pressed={pressedButtons.has("a")} />
      {model === "dmg" && (
        <>
          <span className="action-label action-label-b" aria-hidden="true">B</span>
          <span className="action-label action-label-a" aria-hidden="true">A</span>
        </>
      )}
    </div>
  );
}

export function MetaButton({ label, button, pressedButtons, pressButton }) {
  return (
    <ControlButton label="" sublabel={label} button={button} onPress={pressButton} pressed={pressedButtons.has(button)} />
  );
}
