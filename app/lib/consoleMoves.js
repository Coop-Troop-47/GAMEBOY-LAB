import { BACK, clearOfSlot, turnCartridge } from "./turnCartridge";
import { playAlong, playSound } from "./deskSounds";
import { swing } from "./mover";
import { HAND_LENGTH, restGrip } from "./robotArms";
import { keyframes, valuesAt } from "./timeline";

export const TAKE_APART_DURATION = 2850;
export const REBUILD_DURATION = 2900;

// `turn` and `tip` swing a part about its upright and its level middle line.
const REST = { x: 0, y: 0, r: 0, s: 1, turn: 0, tip: 0 };
const at = (values) => ({ ...REST, ...values });
const pose = ({ x, y, r, s }) => ({ translate: `${x}px ${y}px`, rotate: `${r}deg`, scale: `${s}` });
// The faceplate also swings open towards you, like a door.
const PERSPECTIVE = 1300;

const radians = (degrees) => degrees * Math.PI / 180;
const rotated = ([x, y], degrees) => {
  const [cos, sin] = [Math.cos(radians(degrees)), Math.sin(radians(degrees))];
  return [x * cos - y * sin, x * sin + y * cos];
};

// Evenly spaced steps along a curve, for movement that no single easing describes.
const trace = (from, to, count, values) =>
  Array.from({ length: count + 1 }, (_, i) => [from + (to - from) * i / count, values(i / count)]);

// How far a part sits from its place before it counts as loose.
const LOOSE = 12;

// A part sounds when it leaves its place and when it returns. Bigger ones
// sound lower, so a new part needs no sound of its own.
function partSounds(node, steps) {
  const loose = steps.map(([, { x, y }]) => Math.hypot(x, y) > LOOSE);
  const { width, height } = node.getBoundingClientRect();
  const size = Math.max(12, Math.sqrt(width * height));
  const sound = { at: node, note: Math.max(-7, Math.min(7, Math.log2(110 / size) * 4)), loudness: Math.max(0.35, Math.min(1, (size / 260) ** 0.5)) };
  for (let i = 1; i < steps.length; i += 1) {
    if (loose[i] === loose[i - 1]) continue;
    playSound(loose[i] ? "release" : "fit", { ...sound, delay: steps[loose[i] ? i - 1 : i][0] });
  }
}

// A part of the console only needs its steps, which render/workshop.js draws.
const animate = (node, duration, steps, style = pose) => node.track ? node.track(steps)
  : node.animate(keyframes(steps, duration, style), { duration, fill: "both" });

function play(node, duration, steps, style) {
  partSounds(node, steps);
  return animate(node, duration, steps, style);
}

// Something flat thrown through the air cuts it twice a turn, and slows as it goes.
const WHOOSH_STEPS = 20;
function whoosh(from, to, turns, options) {
  playAlong("air", Array.from({ length: WHOOSH_STEPS }, (_, i) => {
    const t = i / WHOOSH_STEPS;
    const speed = Math.min(1, t * 8) * (1 - t) ** 0.5;
    const flat = Math.abs(Math.cos(t * Math.PI * 2 * turns));
    return [speed * (0.3 + 0.7 * flat), 5 + speed * 7 + flat * 3];
  }), to - from, { delay: from, loudness: 0.6, ...options });
}

// A ratchet or a screw, whose clicks climb as it tightens.
function ratchet(from, to, count, { loudness = 1, ...options }) {
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    playSound("notch", { delay: from + (to - from) * t, note: -6 + t * 7, loudness: (0.5 + t * 0.4) * loudness, ...options });
  }
}

const SCREW_PATHS = [[-190, -130], [190, -140], [-230, -40], [230, -50], [-190, 50], [200, 40]];
// Outwards, so that none of them passes the LCD.
const BUTTON_PATHS = [[-120, -120], [60, 60], [130, -30], [-60, -60], [50, -60]];
// Those furthest from the side it swings to are free first.
const BUTTON_JUMPS = [50, 110, 140, 60, 85];
const MAT_PATHS = [[-170, -45], [140, 50], [60, -70]];
// How far each tumbles, head over heels, on its way off the page.
const BUTTON_TUMBLES = [260, -420, 480, 620, -560];
const MAT_TUMBLES = [220, -300, 460];
// `rim` is the width of the LCD's surround, as a share of its picture.
const plainRect = ({ left, top, width, height, rim }) => ({ left, top, width, height, rim, roll: 0 });
function shiftRect(rect, { x = 0, y = 0, zoom = 1, roll = 0 }) {
  const width = rect.width * zoom;
  const height = rect.height * zoom;
  return {
    left: rect.left + (rect.width - width) / 2 + x, top: rect.top + (rect.height - height) / 2 + y, width, height, roll,
    rim: rect.rim,
  };
}

const middleOf = ({ left, top, width, height, ...rest }) => ({ x: left + width / 2, y: top + height / 2, width, height, ...rest });
const around = ({ x, y, width, height, ...rest }) => ({ left: x - width / 2, top: y - height / 2, width, height, ...rest });

// In a millisecond, as a share of the page's height. The LCD falls at this rate
// whenever nobody is holding it, so a longer flight has to be thrown higher.
const GRAVITY = 3.6e-6;
// How a pair of hands gives as it takes the weight of what it has caught.
const GIVE = { rate: 25, damping: 0.5 };
const STEADY = { rate: 21, damping: 0.56 };
const STRETCH = { rate: 15, damping: 0.72 };

// Thrown from one place to another and once around. It is swung up to speed first,
// from `ready` to `start`, and its flight carries on from there. It is at its
// smallest for most of the way, so the work behind it can be seen. `landing` is how
// fast it is still going when it is caught.
function thrown(fromRect, toRect, ready, start, end) {
  const [from, to] = [middleOf(fromRect), middleOf(toRect)];
  const time = end - start;
  const fall = GRAVITY * window.innerHeight;
  const launch = {
    x: (to.x - from.x) / time, y: (to.y - from.y) / time - fall * time / 2, roll: (to.roll - from.roll) / time,
  };
  const smaller = to.width < from.width;
  const between = (key, t) => from[key] + (to[key] - from[key]) * t;
  const flight = trace(start, end, 30, (t) => {
    const size = smaller ? 1 - (1 - t) ** 2.2 : t ** 2;
    const passed = t * time;
    return around({
      x: from.x + launch.x * passed, y: from.y + launch.y * passed + fall * passed ** 2 / 2, roll: between("roll", t),
      width: between("width", size), height: between("height", size), rim: between("rim", size),
    });
  });
  const reach = (start - ready) / 2;
  const windUp = trace(ready, start, 8, (t) => {
    const back = reach * (1 - t * t);
    return around({ ...from, x: from.x - launch.x * back, y: from.y - launch.y * back, roll: from.roll - launch.roll * back });
  }).slice(0, -1);
  const growth = smaller ? 0 : 2 / time;
  return {
    path: [...windUp, ...flight],
    landing: {
      x: launch.x, y: launch.y + fall * time, roll: launch.roll,
      width: (to.width - from.width) * growth, height: (to.height - from.height) * growth,
    },
  };
}

// The hands take its weight. It carries on the way it was going until they have
// slowed it down, then settles at `to`.
function caughtBy(caughtRect, landing, toRect, start, end) {
  const [from, to] = [middleOf(caughtRect), middleOf(toRect)];
  const springs = { x: GIVE, y: GIVE, roll: STEADY, width: STRETCH, height: STRETCH, rim: { rate: STRETCH.rate, damping: 1 } };
  const steps = trace(start, end, Math.round((end - start) / 10), (t) => {
    const seconds = t * (end - start) / 1000;
    // A sliver is still swinging at the end. Take it out over the whole way.
    return around(Object.fromEntries(Object.entries(springs).map(([key, spring]) => {
      const speed = (landing[key] ?? 0) * 1000;
      const [away] = swing(from[key] - to[key], speed, spring, seconds);
      const [left] = swing(from[key] - to[key], speed, spring, (end - start) / 1000);
      return [key, to[key] + away - left * t * t];
    })));
  });
  return steps.slice(1);
}

const sizeOf = (scale) => Math.max(0.62, Math.min(1.25, scale));
// Hands take the sides of a part, or its top edge when there is too little desk beside it.
function isNarrow({ left, top, width }, size) {
  const beside = Math.min(left, window.innerWidth - left - width);
  return beside < 110 * size && top > Math.min(beside, HAND_LENGTH * size);
}

// How far along the ribbon a hand takes it, or halfway if it is short.
const alongRibbon = ({ offsetHeight }) => Math.min(46, Math.max(offsetHeight - 20, offsetHeight / 2));
// The room the hand needs beside it. The Color's is short, so an open jaw reaches further past it.
const BESIDE = { dmg: 46, cgb: 64 };
// How far the LCD slides up or down the page, whichever is nearer, so that a hand gets to the
// ribbon beside it.
function clearOfRibbon({ ribbon, pull, lcd, bounds, scale }) {
  const { offsetTop, offsetHeight } = ribbon, along = alongRibbon(ribbon);
  const held = bounds.top + (pull < 0 ? offsetTop + along : offsetTop + offsetHeight - along) * scale;
  const beside = (pull < 0 ? BESIDE.dmg : BESIDE.cgb) * scale;
  const [down, up] = [held + beside - lcd.top, held - beside - lcd.top - lcd.height];
  return down < -up ? down : up;
}

// Where things are on the page while the whole console moves under the hands.
function layoutOf(parts, stageSteps, lcdSteps, fullScreen) {
  const { scale, bounds, width, height } = parts;
  const centre = { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
  const size = sizeOf(scale);
  const faceFromAbove = isNarrow(bounds, size);
  const screenFromAbove = isNarrow(fullScreen, size);

  // Both ends of a hand, on both its grips, ask where the same things are at the same moment.
  const known = new Map();
  function placeOf(steps, time) {
    const last = known.get(steps);
    if (last?.time === time && last.length === steps.length) return last.place;
    const place = valuesAt(steps, time);
    known.set(steps, { time, place, length: steps.length });
    return place;
  }
  // A point on a part, both measured from the middle of the console.
  function onPart(steps, [x, y], time) {
    const part = placeOf(steps, time);
    const near = PERSPECTIVE / (PERSPECTIVE + x * Math.sin(radians(part.turn)));
    [x, y] = rotated([x * Math.cos(radians(part.turn)) * near * part.s, y * near * part.s], part.r);
    const stage = placeOf(stageSteps, time);
    [x, y] = rotated([(x + part.x) * stage.s, (y + part.y) * stage.s], stage.r);
    return { x: centre.x + (x + stage.x) * scale, y: centre.y + (y + stage.y) * scale };
  }
  // A point on the LCD, from -1 to 1 each way.
  function onLcd([across, down], time) {
    const lcd = placeOf(lcdSteps, time);
    const [x, y] = rotated([across * lcd.width / 2, down * lcd.height / 2], lcd.roll);
    return { x: lcd.left + lcd.width / 2 + x, y: lcd.top + lcd.height / 2 + y };
  }
  // A hand at the point `edge`, reaching towards `inside`. Both turn with the
  // part, so nothing slides while it is held. `gap` backs the hand away.
  function grip(side, edge, inside, { open, gap = 0, isClear = false }) {
    const distance = Math.hypot(inside.x - edge.x, inside.y - edge.y) || 1;
    const [dx, dy] = [(inside.x - edge.x) / distance, (inside.y - edge.y) / distance];
    return {
      x: edge.x - dx * gap * size, y: edge.y - dy * gap * size,
      angle: Math.atan2(dy, -side * dx) * 180 / Math.PI, open, isClear,
    };
  }
  // Where a hand works among the parts, which render/workshop.js finds the depth of. The
  // rear jaw is right behind the held part, `back`, which may go over the LCD itself. Inside the console, the rest of the arm
  // passes under the LCD while it is in the air.
  const overAll = (back = "lcd") => ({ front: "top", back });
  const underLcd = (back = "lcd") => ({ front: "lcd", back });
  const holdAt = (side, place, edge, inside, layers) => (fingers, moment) => (time) => ({
    ...grip(side, place(edge, moment ?? time), place(inside, moment ?? time), fingers),
    layers: typeof layers === "function" ? layers(time) : layers,
  });
  // Each makes a grip for one side. A `moment` keeps the hand waiting where the
  // part will be then. The faceplate has the whole console behind it while it is on.
  const face = (steps, side, isOn) => {
    const [edge, inside] = faceFromAbove
      ? [[side * width * 0.35, height * -0.5 - 4], [side * width * 0.35, 0]]
      : [[side * width * 0.5, height * -0.13], [0, height * -0.13]];
    return holdAt(side, (point, time) => onPart(steps, point, time), edge, inside,
      (time) => ({ ...overAll(isOn(time) ? "deep" : parts.face), isOverLcd: true }));
  };
  const lens = (steps, side) => {
    const { left, right, top, bottom } = parts.lens.getBoundingClientRect();
    const [x, y] = [((side < 0 ? left : right) - centre.x) / scale, (top - centre.y) / scale];
    const middle = ((top + bottom) / 2 - centre.y) / scale;
    const [edge, inside] = faceFromAbove ? [[x * 0.6, y], [x * 0.6, middle]] : [[x, middle], [0, middle]];
    return holdAt(side, (point, time) => onPart(steps, point, time), edge, inside, { ...overAll(parts.lens), isOverLcd: true });
  };
  const top = (steps, side, node, reach = 0.2) => {
    const [x, y] = node.rimAt(width * (0.5 + side * reach)).map((along, axis) => along - [width, height][axis] / 2);
    return Object.assign(holdAt(side, (point, time) => onPart(steps, point, time), [x, y], [x, y + 100], underLcd(node)), { side: "under" });
  };
  // The LCD, which flies between its `toss` and its `caught` time.
  const screen = (side, toss, caught) => {
    const [edge, inside] = screenFromAbove ? [[side * 0.7, -1], [side * 0.7, 0]] : [[side, 0], [0, 0]];
    return Object.assign(holdAt(side, onLcd, edge, inside, (time) => (
      time > toss + 70 && time < caught - 40 ? underLcd() : overAll()
    )), { side: "over", away: screenFromAbove ? 280 : 110 });
  };
  // The free end of the ribbon, pinched by its side. It turns on its other end,
  // which is fixed behind the LCD. The hand is over the LCD but for the time in between.
  const ribbon = (steps, side, bared, covered) => {
    const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = parts.ribbon;
    const down = parts.pull < 0 ? 1 : -1;
    const root = [offsetLeft + offsetWidth / 2 - width / 2, offsetTop + (down > 0 ? 0 : offsetHeight) - height / 2];
    const place = ([across, along], time) => {
      const { r, s } = valuesAt(steps, time);
      const [x, y] = rotated([across, along * s], r);
      return onPart([[0, REST], [1, REST]], [root[0] + x, root[1] + y], time);
    };
    const along = down * alongRibbon(parts.ribbon);
    return holdAt(side, place, [side * offsetWidth / 2, along], [0, along],
      (time) => overAll(time > bared && time < covered ? parts.ribbon : "top"));
  };
  const reach = {
    centre: centre.x,
    spread: faceFromAbove ? window.innerWidth * 0.3 : bounds.width / 2 + 40 * size,
    bend: faceFromAbove ? window.innerWidth * 0.1 : Math.min(window.innerHeight * 0.24, window.innerWidth * 0.2),
    size,
  };
  return { face, lens, top, screen, ribbon, reach, rest: (side) => restGrip(side, reach.centre, reach.spread, size) };
}

// The LCD sits loosely in the console, so it follows each jolt this many
// milliseconds late and the boards show around it. Cooper likes the shake, so it stays.
const LCD_SLACK = 65;

// Where the LCD goes while it is still in a moving console. The walls of the case stop
// it, and below it the edge that the lens sits in.
const WALL = 13, SILL = 20;
function seatedPath({ lcd, bounds, scale }, stageSteps, from, to) {
  const middle = { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
  const centre = [lcd.left + lcd.width / 2 - middle.x, lcd.top + lcd.height / 2 - middle.y];
  return trace(from, to, Math.round((to - from) / 10), (t) => {
    const time = from + (to - from) * t;
    const lcdAt = valuesAt(stageSteps, time - LCD_SLACK), caseAt = valuesAt(stageSteps, time);
    const zoom = caseAt.s, [width, height] = [lcd.width * zoom, lcd.height * zoom];
    // Across the case itself, however far it is turned.
    const late = rotated(centre.map((along) => along * lcdAt.s), lcdAt.r);
    const inside = rotated([late[0] + (lcdAt.x - caseAt.x) * scale, late[1] + (lcdAt.y - caseAt.y) * scale], -caseAt.r).map((along) => along / zoom);
    const lean = Math.abs(lcdAt.r - caseAt.r) * Math.PI / 180;
    const reach = [lcd.width * Math.cos(lean) + lcd.height * Math.sin(lean), lcd.height * Math.cos(lean) + lcd.width * Math.sin(lean)];
    const stopped = inside.map((along, axis) => {
      const most = Math.max(0, ([bounds.width, bounds.height][axis] - reach[axis]) / 2 - (WALL + lcd.rim * lcd.width / scale) * scale);
      return Math.max(-most, Math.min(axis ? centre[1] + SILL * scale - (reach[1] - lcd.height) / 2 : most, along));
    });
    const [across, down] = rotated(stopped.map((along) => along * zoom), caseAt.r);
    return {
      width, height, roll: lcdAt.r, rim: lcd.rim,
      left: middle.x + across + caseAt.x * scale - width / 2, top: middle.y + down + caseAt.y * scale - height / 2,
    };
  });
}

// Open and clear of the edge, open around it, and clamped on.
const CLEAR = { open: 34, gap: 40, isClear: true };
const AROUND = { open: 34 };
const LOOSED = { open: 34, isClear: true };
const SHUT = { open: 0 };
const take = (hand, time, far = CLEAR) => [
  [time - 95, hand(far, time), "inOut"], [time - 40, hand(AROUND, time), "in"], [time, hand(SHUT)],
];
const letGo = (hand, time, far = CLEAR) => [
  [time, hand(SHUT), "out"], [time + 35, hand(LOOSED, time), "inOut"], [time + 70, hand(far, time), "swing"],
];
// With less time than this between two parts, a hand goes straight across.
const RUSHED = 240;
// One hand's work: [grip, when it closes, when it opens, whether it brings the part in].
function work(rest, duration, holds) {
  const isRushed = (index) => index >= 0 && index + 1 < holds.length && holds[index + 1][1] - holds[index][2] < RUSHED;
  // Between the LCD and what is under it, an arm swings out of reach of the LCD's corners to
  // get from one side of it to the other.
  const isCrossing = (hand, other) => hand.side === "over" && other?.[0].side === "under";
  return [
    [0, rest, "land"],
    ...holds.flatMap(([hand, from, to, brings], index) => {
      const away = { ...CLEAR, gap: hand.away };
      const [comes, goes] = [holds[index - 1], holds[index + 1]].map((other) => isCrossing(hand, other));
      return [
        ...(brings ? [[from, hand(SHUT)]] : take(hand, from, comes ? away : CLEAR).slice(isRushed(index - 1) && !comes ? 1 : 0)),
        ...letGo(hand, to, goes ? away : CLEAR).slice(0, isRushed(index) && !goes ? 2 : 3),
      ];
    }),
    [duration, rest],
  ];
}

// A sideways console's boards are wide, so its hands keep further apart.
const isWide = ({ width, height }) => width > height;
const APART = 0.34;

// How far parts travel, in the console's own pixels, before they are off the page.
function edges({ scale, bounds, width, height }) {
  // A turned part that is wider than it is tall needs further to go.
  const overhang = Math.max(0, width - height) / 2;
  return {
    below: (window.innerHeight - bounds.top) / scale + 80 + overhang,
    above: -(bounds.top / scale + height * 1.2),
    aside: Math.max(bounds.left + bounds.width, window.innerWidth - bounds.left) / scale + Math.hypot(width, height) / 2,
  };
}

// The big parts inside the console, nearest the player first. The hands take turns
// with them, so each has a hand of its own. The headphone board stays on the shell.
function insideParts(parts) {
  const { front, main, jack } = parts.boards;
  return [
    { node: front.node, turn: front.turn },
    ...(main ? [{ node: main.node, turn: main.turn }] : []),
    { node: parts.shell, attached: jack?.node },
  ];
}

// Each returns the animations and the path for the live LCD, as page bounds.
export function takeApart(parts, target) {
  const { scale, face, lens, ribbon, cartridge, pull } = parts;
  const duration = TAKE_APART_DURATION;
  const run = (node, steps, style) => play(node, duration, steps, style);
  const { below, above, aside } = edges(parts);
  const lcd = plainRect(parts.lcd);

  // Both hands clamp on and wrench the console one way and the other, which
  // shakes the screws out. It slams down, which cracks the front open.
  const HOLD = 210;
  const WRENCH = [385, 515];
  const SLAM = 670;
  const SETTLED = 800;
  const stageSteps = [
    [0, REST], [HOLD + 10, REST, "out"], [285, at({ y: 17, s: 0.97 }), "in"],
    [WRENCH[0], at({ x: -10, y: -30, r: -11, s: 1.04 }), "inOut"], [WRENCH[1], at({ x: 12, y: -42, r: 11, s: 1.07 }), "inOut"],
    [600, at({ y: -52, r: -4, s: 1.09 }), "slam"], [SLAM, REST, "out"], [SLAM + 40, at({ y: 14, r: 1.4, s: 0.97 }), "inOut"],
    [SLAM + 85, at({ y: -5, r: -0.7, s: 1.006 }), "inOut"], [SETTLED, REST], [duration, REST],
  ];
  // The left hand peels the lens off and throws it. The right one has not let go
  // of the faceplate, and swings it open like a door.
  const PEEL = 865;
  const LENS_OFF = 1000;
  const lensSteps = [
    [0, REST], [PEEL, REST, "in"], [LENS_OFF, at({ x: -70, y: -34, r: -9, s: 1.07 }), "linear"],
    [LENS_OFF + 400, at({ x: -aside, y: 60, r: -140, s: 1.2, tip: 150 })], [duration, at({ x: -aside, y: 60, r: -140, s: 1.2, tip: 150 })],
  ];
  const OPEN = 880;
  const DOOR = 1080;
  const faceSteps = [
    [0, REST], [OPEN, REST, "in"], [1000, at({ x: 26, y: -34, r: 3, s: 1.06, turn: -36 }), "linear"],
    [DOOR, at({ x: 110, y: -84, r: 13, s: 1.1, turn: -52 }), "linear"],
    [isNarrow(parts.bounds, sizeOf(scale)) ? 1310 : 1400, at({ x: aside, y: -420, r: 130, s: 1.16, turn: -20, tip: 55 })],
    [duration, at({ x: aside, y: -420, r: 130, s: 1.16, turn: -20, tip: 55 })],
  ];
  // The right hand slides the LCD clear of its ribbon and the left one unplugs it.
  // It stays on its board, and leaves with it.
  const HELD = 1255;
  const PINCH = 1315;
  const UNPLUGGED = 1400;
  const ribbonSteps = [
    [0, { r: 0, s: 1 }], [PINCH + 15, { r: 0, s: 1 }, "inOut"], [PINCH + 45, { r: 2 * pull, s: 0.99 }, "in"],
    [UNPLUGGED, { r: -13 * pull, s: 0.88 }], [duration, { r: -13 * pull, s: 0.88 }],
  ];
  // Then the right hand swings the LCD down and throws it up. It turns over once,
  // both hands take its weight and stretch it out to full size.
  const READY = 1450;
  const TOSS = 1540;
  const CATCH = 2200;
  const STRETCHED = 2520;
  const CLEAR_OF_RIBBON = { y: clearOfRibbon(parts) };
  const loose = shiftRect(lcd, { y: -30 * scale, x: 8 * scale, zoom: 1.1, roll: -7 });
  const caught = { ...shiftRect(target, { zoom: 0.7 }), roll: 360, rim: lcd.rim };
  const LET_GO = STRETCHED + 120;
  const toss = thrown(loose, caught, READY, TOSS, CATCH);
  const path = [
    [0, lcd], ...seatedPath(parts, stageSteps, HOLD + 10, SETTLED + LCD_SLACK), [HELD, lcd, "inOut"], [HELD + 65, shiftRect(lcd, CLEAR_OF_RIBBON), "linear"],
    [UNPLUGGED + 5, shiftRect(lcd, CLEAR_OF_RIBBON), "inOut"],
    ...toss.path, ...caughtBy(caught, toss.landing, { ...plainRect(target), roll: 360 }, CATCH, LET_GO),
    [duration, { ...plainRect(target), roll: 360 }],
  ];

  // While it is in the air the hands take turns to lift out whatever is left.
  // A sideways DMG's main board is held near its middle, so the front board has to be past there.
  const RIPS = isWide(parts) && parts.boards.main ? [1520, 1765, 1865] : [1550, 1730, 1865];
  const RIP_TIME = 135;
  const inside = insideParts(parts).map((part, index) => {
    const side = index % 2 ? 1 : -1;
    const start = RIPS[index];
    const release = start + RIP_TIME;
    const gone = at({ x: side * aside, y: -60, r: side * 100, s: 1.12, tip: side * 38 });
    return { ...part, side, start, release, steps: [
      [0, REST], [start, REST, "in"], [release, at({ x: side * 120, y: -72, r: side * 14, s: 1.05 }), "linear"],
      [release + 420, gone], [duration, gone],
    ] };
  });

  const { face: byFace, lens: byLens, top, screen, ribbon: byRibbon, reach, rest } = layoutOf(parts, stageSteps, path, target);
  const isOn = (time) => time < OPEN;
  const [leftFace, rightFace] = [byFace(faceSteps, -1, isOn), byFace(faceSteps, 1, isOn)];
  const [leftScreen, rightScreen] = [screen(-1, TOSS, CATCH), screen(1, TOSS, CATCH)];
  const lensHand = byLens(lensSteps, -1);
  const ribbonHand = byRibbon(ribbonSteps, -1, HELD + 35, Infinity);
  const lifts = (side) => inside.filter((part) => part.side === side)
    .map(({ node, steps, start, release }) => [top(steps, side, node, isWide(parts) && side > 0 ? APART : undefined), start, release]);

  const animations = parts.stages.map((stage) => animate(stage, duration, stageSteps));
  animations.push(
    run(face, faceSteps),
    run(lens, lensSteps),
    animate(ribbon, duration, ribbonSteps),
  );
  for (const { node, turn, attached, steps, release } of inside) {
    animations.push(run(node, steps));
    if (attached) animations.push(animate(attached, duration, steps));
    if (turn) animations.push(animate(turn, duration, [[release, { turn: 0 }, "inOut"], [release + 280, { turn: 180 }]]));
  }
  // The hands are placed once the parts know where they will be.
  parts.reach({
    left: work(rest(-1), duration, [
      [leftFace, HOLD, SLAM + 20], [lensHand, PEEL, LENS_OFF], [ribbonHand, PINCH, UNPLUGGED],
      ...lifts(-1), [leftScreen, CATCH, LET_GO],
    ]),
    right: work(rest(1), duration, [
      [rightFace, HOLD, DOOR], [rightScreen, HELD, TOSS], ...lifts(1), [rightScreen, CATCH, LET_GO],
    ]),
  }, { ...reach, duration, path });
  // The rubber mats only rest on the front board, so they bounce off as it goes.
  parts.mats.forEach((mat, index) => {
    const [x, r] = MAT_PATHS[index];
    const start = RIPS[0] + 20 + index * 25;
    animations.push(run(mat, [
      [start, REST, "out"], [start + 200, at({ x: x * 0.8, y: isWide(parts) ? -50 : -135, r, s: 1.18, tip: MAT_TUMBLES[index] * 0.35 }), "fall"],
      [start + 620, at({ x: x * 2, y: below, r: r * 4, s: 1.18, tip: MAT_TUMBLES[index] })],
    ]));
  });
  parts.screws.forEach((screw, index) => {
    const [x, y] = SCREW_PATHS[index];
    const spun = Math.sign(x) * 900;
    // Each side's screws go as that side is wrenched up.
    const start = WRENCH[x < 0 ? 1 : 0] - 50 + Math.floor(index / 2) * 22;
    animations.push(run(screw, [
      [start, REST, "out"], [start + 260, at({ x: x * 1.1, y: y * 1.2, r: spun * 0.55, tip: spun * 0.4 }), "fall"],
      [start + 780, at({ x: x * 1.9, y: below, r: spun * 1.5, tip: spun * 1.2 })],
    ]));
  });
  // Their rims are inside the front, so the buttons stay on their rubber until it swings
  // clear of them, and it flicks them off as it goes.
  // On a sideways console the lens passes over the D-pad first.
  const jumps = BUTTON_JUMPS.map((jump, index) => (isWide(parts) && !index ? 100 : jump));
  parts.buttons.forEach((button, index) => {
    const [x, y] = BUTTON_PATHS[index];
    const start = DOOR + jumps[index];
    const spun = Math.sign(x) * 110;
    animations.push(run(button, [
      [start, REST, "out"], [start + 250, at({ x: x * 0.8, y: y * 1.25, r: spun, s: 1.32, tip: BUTTON_TUMBLES[index] * 0.4 }), "fall"],
      [start + 730, at({ x: x * 2.2, y: below, r: spun * 3, s: 1.32, tip: BUTTON_TUMBLES[index] })],
    ]));
  });
  // The hands jerk the console down, and the cartridge pops straight up out of its slot
  // before the wrench tips the case. Only then does it fly off and turn.
  if (cartridge) {
    const out = HOLD + 130;
    animations.push(run(cartridge, [
      [HOLD, REST, "out"], [out, at({ y: -clearOfSlot(cartridge) - 40 }), "linear"], [600, at({ x: 60, y: above, r: 34 })],
    ]));
    const turn = turnCartridge(cartridge, BACK, BACK * 2, { delay: out, duration: 270 });
    if (turn) animations.push(turn);
  }


  const middle = parts.face;
  const toLeft = { x: window.innerWidth * 0.2 };
  const toRight = { x: window.innerWidth * 0.8 };
  ratchet(WRENCH[0] - 85, 600, 8, { at: middle, loudness: 2.4 });
  playSound("lift", { at: middle, delay: 290, loudness: 0.8 });
  playSound("land", { at: middle, delay: SLAM });
  whoosh(LENS_OFF - 40, LENS_OFF + 360, 0.75, { at: toLeft, loudness: 0.45 });
  whoosh(DOOR - 60, 1480, 1, { at: toRight });
  for (const [index, jump] of jumps.entries()) playSound("notch", { at: middle, delay: DOOR + jump, note: index, loudness: 0.8 });
  playSound("notch", { at: middle, delay: PINCH + 15, note: -4, loudness: 2 });
  playSound("unseat", { at: middle, delay: UNPLUGGED - 25, note: 3 });
  whoosh(TOSS, CATCH, 1, { at: middle, loudness: 0.75 });
  for (const { side, release } of inside) {
    whoosh(release, release + 380, 0.75, { at: side < 0 ? toLeft : toRight, loudness: 0.45 });
  }
  playSound("slap", { at: middle, delay: CATCH, note: 4, loudness: 0.4 });
  playSound("fit", { at: middle, delay: STRETCHED, note: -5 });
  animations.push(parts.play(duration, path, { freed: PEEL }));
  return { animations: animations.filter(Boolean), duration, path };
}

export function putTogether(parts, source, looseCartridge) {
  const { scale, face, lens, ribbon, cartridge, pull } = parts;
  const duration = REBUILD_DURATION;
  const run = (node, steps, style) => play(node, duration, steps, style);
  const { below, above, aside } = edges(parts);
  const lcd = plainRect(parts.lcd);

  // Last of all, both hands wring the closed console tight.
  const SHUT_AT = 2025;
  const TIGHT = 2610;
  // The hands take turns to bring in the back shell and the boards, and each lands with a thump.
  const isPhone = isWide(parts) || isNarrow(parts.bounds, sizeOf(parts.scale));
  const SECOND = isPhone ? 45 : 0;
  const LANDS = [[475, 655, 720], [605, 785, 850].map((time) => time + SECOND), [865, 1020, 1085]].slice(0, insideParts(parts).length);
  const thump = (land, side) => [[land, REST, "out"], [land + 30, at({ y: 7, r: side * 0.7, s: 0.985 }), "inOut"], [land + 100, REST]];
  const stageSteps = [
    [0, REST], ...LANDS.flatMap(([, , land], index) => thump(land, index % 2 ? 1 : -1)),
    [SHUT_AT, REST, "out"], [SHUT_AT + 45, at({ y: 18, r: 1.8, s: 0.97 }), "inOut"], [SHUT_AT + 105, at({ y: -8, r: -1.1, s: 1.012 }), "inOut"],
    [SHUT_AT + 165, REST, "inOut"], [2360, REST, "inOut"], [2440, at({ x: -6, y: -18, r: -7.5, s: 1.03 }), "inOut"], [2540, at({ x: 6, y: -24, r: 7.5, s: 1.05 }), "slam"],
    [TIGHT, REST, "out"], [TIGHT + 40, at({ y: 12, s: 0.975 }), "inOut"], [TIGHT + 100, REST], [duration, REST],
  ];
  // Parts are carried in from above the page, straight to their place.
  const swungIn = (x, r, start, hover, land, high = 56) => [
    [0, at({ x, y: above, r })], [start, at({ x, y: above, r }), "land"],
    [hover, at({ x: x * 0.03, y: -high, r: r * 0.12, s: 1.05 }), "slam"], [land, REST], [duration, REST],
  ];
  // The right hand slams the faceplate shut and the left one sets the lens in it.
  const FACE = 1785;
  const faceSteps = swungIn(aside * 0.45, 58, FACE, 1950, SHUT_AT);
  const LENS = { start: 1900, hover: 2110, land: 2185 };
  // Lower where a hand holds the top of the faceplate.
  const lensSteps = swungIn(-aside * 0.45, -58, LENS.start, LENS.hover, LENS.land, isNarrow(parts.bounds, sizeOf(parts.scale)) ? 8 : 56);
  // The hands throw the LCD up, build the inside of the console while it turns
  // over, then catch it. The right one holds it clear of its ribbon, then presses it
  // home.
  const READY = 255;
  const TOSS = 330;
  const CATCH = 1255;
  const HOME = 1640;
  const loose = shiftRect(plainRect(source), { y: -26 * scale, zoom: 0.98, roll: -5 });
  const clear = clearOfRibbon(parts);
  const caught = shiftRect(lcd, { y: clear, zoom: 1.08, roll: -360 });
  const toss = thrown(loose, caught, READY, TOSS, CATCH);
  const path = [
    [0, plainRect(source)], [205, plainRect(source), "inOut"],
    ...toss.path, ...caughtBy(caught, toss.landing, shiftRect(lcd, { y: clear, roll: -360 }), CATCH, HOME - 65).slice(0, -1),
    [HOME - 65, shiftRect(lcd, { y: clear, roll: -360 }), "slam"],
    [HOME, shiftRect(lcd, { roll: -360 }), "out"], [HOME + 35, shiftRect(lcd, { y: 6 * scale, roll: -360 }), "out"],
    [HOME + 85, shiftRect(lcd, { roll: -360 })], [SHUT_AT, shiftRect(lcd, { roll: -360 })],
    ...seatedPath(parts, stageSteps, SHUT_AT, TIGHT + 100 + LCD_SLACK).slice(1).map(([time, { roll, ...rect }]) => [time, { ...rect, roll: roll - 360 }]),
    [duration, shiftRect(lcd, { roll: -360 })],
  ];
  // The ribbon comes in on its board, and the left hand plugs it in.
  const PINCH = 1470;
  const PLUGGED = 1575;
  const ribbonSteps = [
    [0, { r: -13 * pull, s: 0.88 }], [PINCH + 10, { r: -13 * pull, s: 0.88 }, "inOut"], [PLUGGED - 30, { r: 0, s: 0.93 }, "in"], [PLUGGED, { r: 0, s: 1 }],
    [duration, { r: 0, s: 1 }],
  ];
  const inside = insideParts(parts).reverse().map((part, index) => {
    const side = index % 2 ? 1 : -1;
    const [start, hover, land] = LANDS[index];
    return { ...part, side, start, hover, land, steps: swungIn(side * aside * 0.45, side * 58, start, hover, land) };
  });

  const { face: byFace, lens: byLens, top, screen, ribbon: byRibbon, reach, rest } = layoutOf(parts, stageSteps, path, source);
  const isOn = (time) => time >= SHUT_AT;
  const [leftFace, rightFace] = [byFace(faceSteps, -1, isOn), byFace(faceSteps, 1, isOn)];
  const [leftScreen, rightScreen] = [screen(-1, TOSS, CATCH), screen(1, TOSS, CATCH)];
  const lensHand = byLens(lensSteps, -1);
  const ribbonHand = byRibbon(ribbonSteps, -1, -Infinity, PLUGGED + 37);
  const brings = (side) => inside.filter((part) => part.side === side)
    .map(({ node, steps, start, land }) => [top(steps, side, node, isWide(parts) ? APART : undefined), start, land, true]);

  const animations = parts.stages.map((stage) => animate(stage, duration, stageSteps));
  animations.push(
    run(face, faceSteps),
    run(lens, lensSteps),
    animate(ribbon, duration, ribbonSteps),
  );
  for (const { node, turn, attached, start, hover, steps } of inside) {
    animations.push(run(node, steps));
    if (attached) animations.push(animate(attached, duration, steps));
    if (turn) animations.push(animate(turn, duration, [[start, { turn: 0 }], [hover, { turn: 0 }]]));
  }
  // The hands are placed once the parts know where they will be.
  parts.reach({
    left: work(rest(-1), duration, [
      [leftScreen, 200, TOSS], ...brings(-1), [leftScreen, CATCH, CATCH + 45], [ribbonHand, PINCH, PLUGGED + 10],
      [lensHand, LENS.start, LENS.land + 10, true], [leftFace, 2355, TIGHT],
    ]),
    right: work(rest(1), duration, [
      [rightScreen, 200, TOSS], ...brings(1), [rightScreen, CATCH, HOME + 10], [rightFace, FACE, TIGHT, true],
    ]),
  }, { ...reach, duration, path });
  const built = inside.at(-1).land;
  parts.mats.forEach((mat, index) => {
    const [x, r] = MAT_PATHS[index];
    const land = built + 150 + index * 50;
    animations.push(run(mat, [
      [land - 330, at({ x: x * 1.8, y: below, r: r * 4, s: 1.18, tip: MAT_TUMBLES[index] }), "land"], [land - 65, at({ y: -40, r: r * 0.15, s: 1.18 }), "slam"],
      [land, at({ s: 0.94 }), "out"], [land + 50, REST],
    ]));
  });
  parts.buttons.forEach((button, index) => {
    const [x] = BUTTON_PATHS[index];
    const spun = Math.sign(x) * 110;
    // Onto their mats, before the front goes over them.
    const land = 1490 + index * 45;
    animations.push(run(button, [
      [land - 430, at({ x: x * 2.2, y: below, r: spun * 3, s: 1.32, tip: BUTTON_TUMBLES[index] }), "land"],
      [land - 90, at({ x: x * 0.2, y: 10, r: spun * 0.2, s: 1.36 }), "in"],
      [land, at({ s: 0.88 }), "out"], [land + 55, at({ s: 1.08 }), "inOut"], [land + 110, REST],
    ]));
  });
  parts.screws.forEach((screw, index) => {
    const [x, y] = SCREW_PATHS[index];
    const spun = Math.sign(x) * 900;
    const home = 2410 + index * 22;
    animations.push(run(screw, [
      [home - 520, at({ x: x * 1.9, y: below, r: spun * 1.6, tip: spun * 1.2 }), "land"],
      [home - 160, at({ x: x * 0.8, y: y * 0.8, r: spun * 0.7 }), "slam"], [home, REST],
    ]));
  });
  // React replays the usual insertion once the console is whole.
  if (cartridge) cartridge.style.visibility = "hidden";
  if (looseCartridge) {
    // Its layer turns about a corner, which would leave part of the cartridge on the
    // page. Move the cartridge inside, which turns about its middle.
    const cart = looseCartridge.firstChild;
    const { bottom, width, height } = looseCartridge.getBoundingClientRect();
    // Clear the far corner even at the largest screen-only scale.
    const clearance = Math.hypot(width, height) / 2 - height / 2 + 32;
    const hidden = Number(looseCartridge.dataset.hiddenBottom);
    // It comes straight up until none of it is behind the screen, and only then turns.
    const lifted = Number(looseCartridge.dataset.inSlot) + 16;
    if (hidden > 0) animations.push(animate(cart, duration, [
      [210, { cut: hidden }, "in"], [380, { cut: 0 }],
    ], ({ cut }) => ({ clipPath: `inset(-5% -5% ${cut}px)` })));
    animations.push(cartridge
      // It flies out when the hands jerk the LCD down.
      ? run(cart, [
        [210, REST, "in"], [380, at({ y: -lifted }), "linear"], [620, at({ x: 50, y: -bottom - clearance - lifted, r: 30 })],
      ])
      // With its animation off, tuck it behind the LCD. The board brings it back.
      : run(cart, [[0, { x: 0, y: 0, opacity: 1 }, "in"], [120, { x: 0, y: 40, opacity: 1 }], [121, { x: 0, y: 40, opacity: 0 }]],
        ({ y, opacity }) => ({ translate: `0 ${y}px`, opacity })));
    const turn = cartridge && turnCartridge(cart, BACK, BACK * 2, { delay: 380, duration: 240 });
    if (turn) animations.push(turn);
  }


  const middle = parts.face;
  playSound("lift", { at: middle, delay: TOSS - 30, loudness: 0.9 });
  whoosh(TOSS, CATCH, 1.5, { at: middle, loudness: 0.75 });
  playSound("slap", { at: middle, delay: CATCH, note: 5, loudness: 0.35 });
  playSound("seat", { at: middle, delay: HOME - 15, loudness: 0.75 });
  playSound("fit", { at: middle, delay: PLUGGED, note: 6, loudness: 0.8 });
  playSound("notch", { at: middle, delay: PLUGGED + 30, note: -4, loudness: 2 });
  whoosh(FACE, 1950, 0.5, { at: { x: window.innerWidth * 0.75 }, loudness: 0.5 });
  // The closing faceplate shakes the desk.
  playSound("land", { at: middle, delay: SHUT_AT, loudness: 0.75 });
  whoosh(LENS.start, LENS.hover, 0.5, { at: { x: window.innerWidth * 0.25 }, loudness: 0.45 });
  ratchet(2380, TIGHT - 5, 8, { at: middle, loudness: 1.8 });
  playSound("slap", { at: middle, delay: TIGHT, note: 1, loudness: 0.45 });
  animations.push(parts.play(duration, path, { seated: SHUT_AT }));
  return { animations: animations.filter(Boolean), duration, path };
}
