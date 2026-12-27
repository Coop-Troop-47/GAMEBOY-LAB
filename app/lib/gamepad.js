// Button positions in the browser's "standard" gamepad layout. A sits right of
// B on a Game Boy, so the right and top buttons are A, bottom and left are B.
const PAD_BUTTONS = {
  up: [12],
  down: [13],
  left: [14],
  right: [15],
  a: [1, 3],
  b: [0, 2],
  select: [8],
  start: [9],
};

// A direction needs a firmer push to start than to hold, so a stick resting
// near the edge does not flicker between pressed and released.
const STICK_PRESS = 0.5;
const STICK_RELEASE = 0.35;

export function connectedGamepads() {
  try {
    return Array.from(window.navigator.getGamepads?.() ?? []).filter((pad) => pad?.connected);
  } catch {
    // An embedding page can forbid gamepad access.
    return [];
  }
}

export function readStick(pad, held = new Set()) {
  const [x = 0, y = 0] = pad.axes;
  const pushes = { left: -x, right: x, up: -y, down: y };
  return new Set(Object.keys(pushes).filter(
    (direction) => pushes[direction] > (held.has(direction) ? STICK_RELEASE : STICK_PRESS),
  ));
}

export function readButtons(pad) {
  return Object.keys(PAD_BUTTONS).filter(
    (button) => PAD_BUTTONS[button].some((index) => pad.buttons[index]?.pressed),
  );
}

// "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)"
// and Firefox's "045e-02fd-Xbox Wireless Controller" both become the name.
export function gamepadName(pad) {
  return pad.id
    .replace(/\s*\((?:[^)]*(?:gamepad|vendor)[^)]*)\)\s*$/i, "")
    .replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, "")
    .trim() || "Gamepad";
}
