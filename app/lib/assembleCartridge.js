import { playAlong, playSound } from "./deskSounds";
import { clamp } from "./numbers";
import { animateArms, restGrip } from "./robotArms";
import { PERSPECTIVE } from "./solidCartridge";
import { EASE, valuesAt } from "./timeline";

// A new cartridge is thrown up from below the desk and turns the way the inspected
// one does. A finished one ends on its front. A new one is only its front shell and
// ends face down, open, so its parts can go in from behind as they do on a real one.
export const SPIN_IN_TIME = 860;

// The left arm catches the shell and the right one swings the board in. They change
// over for the back shell, then one holds while the other winds the screw home. Last
// they throw the cartridge up between them and catch it with its front to you.
const CATCH = 740;
const BOARD = { start: 640, hover: 870, land: 940 };
const LID = { start: 1170, hover: 1390, land: 1460 };
const SCREW = { start: 1640, bite: 1790, home: 2170 };
const TOSS = { dip: 2350, release: 2430, catch: 2770, settle: 2900 };
const ARMS_AWAY = 3180;
export const ASSEMBLY_TIME = TOSS.settle;

const SIDES_WAIT = 55;

const SCREW_TURNS = 2;
const NOTCHES = 11;
const SPIN_STEPS = 24;
const REST = { x: 0, y: 0, z: 0, s: 1, roll: 0, turn: 0, tilt: 0 };
const at = (values) => ({ ...REST, ...values });

const move = ({ x, y, s, roll, turn, tilt }) => ({
  transform: `translate3d(${x}px,${y}px,0) perspective(${PERSPECTIVE}px) scale3d(${s},${s},${s}) rotateZ(${roll}deg) rotateY(${turn}deg) rotateX(${tilt}deg)`,
});
// Parts are inside the face-down shell, so they are turned to face you.
const moveInside = ({ x, y, z, roll, tilt }) => ({
  transform: `rotateY(180deg) translate3d(${x}px,${y}px,${z}px) rotateZ(${roll}deg) rotateX(${tilt}deg)`,
  visibility: "visible",
});

function run(target, steps, style) {
  const [start, end] = [steps[0][0], steps.at(-1)[0]];
  return target.animate(steps.map(([time, values, easing = "linear"]) => ({
    ...style(values), offset: (time - start) / (end - start), easing: `cubic-bezier(${EASE[easing]})`,
  })), { delay: start, duration: end - start, fill: start ? "forwards" : "both" });
}

// Evenly spaced steps along a curve, for movement that no single easing describes.
const trace = (from, to, count, values) =>
  Array.from({ length: count + 1 }, (_, i) => [from + (to - from) * i / count, values(i / count)]);

// The air is cut twice a turn, as the flat of the shell comes round.
function whoosh(mount, duration, turns, { delay = 0, loudness = 0.55, slowing = 0.8 } = {}) {
  const steps = Array.from({ length: SPIN_STEPS }, (_, i) => {
    const t = i / SPIN_STEPS;
    const speed = (1 - t) ** slowing;
    const flat = Math.abs(Math.cos(t ** 0.7 * Math.PI * 2 * turns));
    return [speed * (0.25 + 0.75 * flat), 5 + speed * 7 + flat * 3];
  });
  let stop = () => {};
  const timer = window.setTimeout(() => { stop = playAlong("air", steps, duration, { at: mount, loudness }); }, delay);
  return () => {
    window.clearTimeout(timer);
    stop();
  };
}

function thrownUp(mount, from, duration) {
  const { top, height } = mount.getBoundingClientRect();
  const below = window.innerHeight - top + height * 0.1;
  return [
    [0, at({ x: height * -0.42, y: below, s: 0.72, turn: from, roll: -16 }), "rise"],
    [duration * 0.46, at({ x: height * -0.06, y: height * -0.09, s: 0.9, turn: from + 152, tilt: 8, roll: -3 }), "brake"],
    [duration, at({ turn: from + 360 })],
  ];
}

export function spinIn(mount) {
  const flight = run(mount, thrownUp(mount, 0, SPIN_IN_TIME), move);
  const stop = whoosh(mount, SPIN_IN_TIME, 1);
  return () => {
    flight.cancel();
    stop();
  };
}

const radians = (degrees) => degrees * Math.PI / 180;
// Turn a point the way `rotateZ() rotateY() rotateX()` does.
function rotated([x, y, z], { roll, turn, tilt }) {
  const [cx, sx] = [Math.cos(radians(tilt)), Math.sin(radians(tilt))];
  const [cy, sy] = [Math.cos(radians(turn)), Math.sin(radians(turn))];
  const [cz, sz] = [Math.cos(radians(roll)), Math.sin(radians(roll))];
  [y, z] = [y * cx - z * sx, y * sx + z * cx];
  [x, z] = [x * cy + z * sy, z * cy - x * sy];
  return [x * cz - y * sz, x * sz + y * cz, z];
}

// How far open the fingers are and how far they are from the edge.
const CLEAR = { open: 34, gap: 40 };
const AROUND = { open: 34, gap: 0 };
const SHUT = { open: 0, gap: 0 };

export function assembleCartridge(mount, armsFront, armsBehind) {
  const cartridge = mount.querySelector(".inspection-tilt");
  const box = mount.getBoundingClientRect();
  const { width, height } = box;
  const centre = { x: box.left + width / 2, y: box.top + height / 2 };
  const thickness = parseFloat(window.getComputedStyle(cartridge.querySelector(".cart-end")).height);
  cartridge.dataset.open = "";
  cartridge.dataset.unscrewed = "";

  const lift = height * 0.2;
  const held = at({ turn: 180 });
  const mountSteps = [
    ...thrownUp(mount, -180, CATCH).slice(0, -1),
    // Caught by one side, it swings on the hand that has it.
    [CATCH, held, "out"],
    [CATCH + 70, at({ turn: 188, x: 12, y: 8, roll: 5 }), "inOut"],
    [CATCH + 150, at({ turn: 178, roll: -2 }), "inOut"],
    [BOARD.land, at({ turn: 180, roll: -1, tilt: -3 }), "out"],
    [BOARD.land + 45, at({ turn: 180, y: 13, roll: 1.5, tilt: 5, s: 0.985 }), "inOut"],
    [BOARD.land + 160, held],
    [LID.land, at({ turn: 180, tilt: -3 }), "out"],
    [LID.land + 45, at({ turn: 180, y: 15, roll: -1.5, tilt: 6, s: 0.975 }), "inOut"],
    [LID.land + 170, held],
    // It is dragged round a little by whoever is turning the screw.
    ...trace(SCREW.bite, SCREW.home, 16, (t) => at({
      turn: 180 + Math.sin(t * t * SCREW_TURNS * 2 * Math.PI) * 2.2, roll: Math.sin(t * Math.PI) * 1.6,
    })),
    [TOSS.dip, held, "inOut"],
    [TOSS.dip + 45, at({ turn: 180, y: 16, s: 0.98 }), "in"],
    ...trace(TOSS.release, TOSS.catch, 24, (t) => at({
      y: height * -0.07 * (1 - t) - lift * 4 * t * (1 - t),
      turn: 180 + 540 * t, roll: Math.sin(t * Math.PI) * -7, tilt: Math.sin(t * Math.PI * 2) * 9, s: 1 + Math.sin(t * Math.PI) * 0.05,
    })),
    [TOSS.catch + 45, at({ turn: 724, y: 15, s: 0.985 }), "inOut"],
    [TOSS.catch + 90, at({ turn: 718, y: -3 }), "inOut"],
    [TOSS.settle, at({ turn: 720 })],
  ];

  // Parts are carried in from above the page by their top edge, on opposite sides.
  const above = -(centre.y + height * 0.8);
  // Chromium loses the lower end of the back while much of it is still off the page. It
  // loses least when the back stays low, and its sides wait so that no gap shows.
  const swungIn = ({ start, hover, land }, side, { z, tilt }) => [
    [start, at({ x: side * width * 0.75, y: above, z, roll: side * 64, tilt }), "land"],
    [hover, at({ x: side * width * 0.05, y: height * -0.12, z: z * 0.7, roll: side * 7, tilt: tilt * 0.55 }), "slam"],
    [land, REST],
  ];
  const boardSteps = swungIn(BOARD, 1, { z: 190, tilt: -30 });
  const lidSteps = swungIn(LID, -1, { z: 60, tilt: -9 });
  const screwTurn = (time) => {
    const t = clamp((time - SCREW.bite) / (SCREW.home - SCREW.bite), 0, 1);
    return t ** 1.35 * SCREW_TURNS * 360;
  };
  const seat = thickness / 2;
  // The screw is already placed over its post, this far from the middle.
  const looseScrew = cartridge.querySelector(".loose-screw");
  const post = { x: width / 2 - looseScrew.offsetLeft, y: looseScrew.offsetTop - height / 2 };
  const screwSteps = [
    [SCREW.start, at({ x: width * 0.6, y: above - post.y, z: seat + 150 }), "land"],
    ...trace(SCREW.bite, SCREW.home, 24, (t) => at({
      z: seat + 15 - 14 * t, roll: screwTurn(SCREW.bite + (SCREW.home - SCREW.bite) * t),
    })),
  ];

  const size = Math.max(0.62, Math.min(1.1, width / 390));
  // With too little desk beside the cartridge the hands take it by its top edge.
  const fromAbove = box.left < 110 * size;
  // Where a point on the cartridge, or on a part inside it, is on the page.
  function onPage(point, time, part, from = { x: 0, y: 0 }) {
    if (part) {
      const place = valuesAt(part, Math.max(time, part[0][0]));
      const [x, y, z] = rotated(point, { ...place, turn: 0 });
      point = [-(x + place.x + from.x), y + place.y + from.y, -(z + place.z)];
    }
    const whole = valuesAt(mountSteps, time);
    const [x, y, z] = rotated(point, whole).map((value) => value * whole.s);
    const near = PERSPECTIVE / (PERSPECTIVE - z);
    return { x: centre.x + whole.x + x * near, y: centre.y + whole.y + y * near };
  }
  // A hand at `point`, reaching towards `into`, both on the same part.
  function grip(side, point, into, time, { open, gap }, part, from) {
    const edge = onPage(point, time, part, from);
    const inside = onPage(into, time, part, from);
    const distance = Math.hypot(inside.x - edge.x, inside.y - edge.y);
    const [dx, dy] = [(inside.x - edge.x) / distance, (inside.y - edge.y) / distance];
    return {
      x: edge.x - dx * gap * size, y: edge.y - dy * gap * size,
      angle: Math.atan2(dy, -side * dx) * 180 / Math.PI, open,
    };
  }
  // The cartridge's own edge. A `moment` keeps the hand waiting where it will be then.
  const shell = (side, fingers, moment) => (time) => {
    const when = moment ?? time;
    const facing = Math.cos(radians(valuesAt(mountSteps, when).turn)) < 0 ? -1 : 1;
    const x = facing * side * width * 0.4765 - width * 0.0095;
    return fromAbove
      ? grip(side, [x * 0.72, height * -0.496, 0], [x * 0.72, 0, 0], when, fingers)
      : grip(side, [x, height * -0.1, 0], [0, height * -0.1, 0], when, fingers);
  };
  const carry = (side, part, { start }, top, fingers, moment) => (time) =>
    grip(side, [side * width * 0.16, top, 0], [side * width * 0.16, 0, 0], Math.max(start, moment ?? time), fingers, part);
  const board = (fingers, moment) => carry(1, boardSteps, BOARD, height * -0.335, fingers, moment);
  const lid = (fingers, moment) => carry(-1, lidSteps, LID, height * -0.496, fingers, moment);
  // The hand holds the screw by its rim and goes round with it, starting from above.
  const screw = (fingers, moment) => (time) =>
    grip(1, [0, width * -0.038, 0], [0, 0, 0], moment ?? time, fingers, screwSteps, post);

  const spread = fromAbove ? window.innerWidth * 0.3 : width / 2 + 40 * size;
  const rest = (side) => restGrip(side, centre.x, spread, size);
  const letGo = (hand, time) => [[time, hand(SHUT), "out"], [time + 35, hand(AROUND, time), "in"], [time + 65, hand(CLEAR, time), "swing"]];
  const take = (hand, time) => [[time - 85, hand(CLEAR, time), "inOut"], [time - 35, hand(AROUND, time), "in"], [time, hand(SHUT)]];
  // One hand going straight from one grip to the next. There is no time to back off
  // from the first before it sets out, or it would cross in a single frame.
  const change = (hand, time, next, then) => [
    [time, hand(SHUT), "out"], [time + 35, hand(AROUND, time), "inOut"],
    [then - 55, next(CLEAR, then), "inOut"], [then - 25, next(AROUND, then), "in"], [then, next(SHUT)],
  ];
  const left = (fingers, moment) => shell(-1, fingers, moment);
  const right = (fingers, moment) => shell(1, fingers, moment);
  const hands = {
    left: [
      [0, rest(-1)], [330, rest(-1), "land"],
      ...take(left, CATCH), ...letGo(left, BOARD.land + 50),
      [LID.start, lid(SHUT)], ...letGo(lid, LID.land + 10),
      ...take(left, SCREW.bite - 40), ...letGo(left, TOSS.release),
      ...take(left, TOSS.catch), ...letGo(left, TOSS.settle - 40),
      [ARMS_AWAY, rest(-1)],
    ],
    right: [
      [0, rest(1)], [BOARD.start - 60, rest(1), "inOut"],
      [BOARD.start, board(SHUT)], ...change(board, BOARD.land + 10, right, BOARD.land + 200),
      ...letGo(right, LID.land + 10),
      [SCREW.start, screw(SHUT)], ...change(screw, SCREW.home, right, TOSS.dip),
      ...letGo(right, TOSS.release),
      ...take(right, TOSS.catch), ...letGo(right, TOSS.settle - 40),
      [ARMS_AWAY, rest(1)],
    ],
  };
  const arms = animateArms([armsFront, armsFront], [armsBehind, armsBehind], hands, {
    centre: centre.x, spread, size, duration: ARMS_AWAY,
    bend: fromAbove ? window.innerWidth * 0.1 : Math.min(window.innerHeight * 0.24, window.innerWidth * 0.2),
  });
  const clearArms = () => {
    arms.forEach((animation) => animation.cancel());
    armsFront.replaceChildren();
    armsBehind.replaceChildren();
  };
  arms.at(-1).onfinish = clearArms;

  const boarding = run(cartridge.querySelector(".cart-board"), boardSteps, moveInside);
  const closing = run(cartridge.querySelector(".cart-lid"), lidSteps, moveInside);
  for (const side of cartridge.querySelectorAll(".cart-lid > :not(.inspection-back)")) {
    side.animate({ visibility: ["hidden", "hidden"] }, { delay: LID.start, duration: SIDES_WAIT });
  }
  const turning = run(looseScrew, screwSteps, moveInside);
  const moves = [run(mount, mountSteps, move), boarding, closing, turning];
  // The finished cartridge takes over from its parts.
  closing.onfinish = () => {
    delete cartridge.dataset.open;
    boarding.cancel();
    closing.cancel();
  };
  turning.onfinish = () => {
    delete cartridge.dataset.unscrewed;
    turning.cancel();
  };

  const sound = (name, delay, options) => playSound(name, { at: mount, delay, ...options });
  const sounds = [
    whoosh(mount, CATCH, 1),
    sound("fit", BOARD.land, { note: 3, loudness: 0.8 }),
    sound("seat", LID.land - 15, { note: 5, loudness: 0.55 }),
    ...Array.from({ length: NOTCHES }, (_, i) => {
      const t = i / (NOTCHES - 1);
      return sound("notch", SCREW.bite + (SCREW.home - SCREW.bite) * t ** (1 / 1.35), { note: -6 + t * 6, loudness: 0.55 + t * 0.35 });
    }),
    sound("release", SCREW.home, { note: -3, loudness: 0.8 }),
    sound("lift", TOSS.release - 20, { loudness: 0.9 }),
    whoosh(mount, TOSS.catch - TOSS.release, 1.5, { delay: TOSS.release, slowing: 0.4 }),
    sound("slap", TOSS.catch, { note: 4, loudness: 0.35 }),
  ];
  return () => {
    moves.forEach((animation) => {
      animation.onfinish = null;
      animation.cancel();
    });
    clearArms();
    sounds.forEach((stop) => stop());
    delete cartridge.dataset.open;
    delete cartridge.dataset.unscrewed;
  };
}
