import { playAlong, playSound } from "./deskSounds";
import { clamp, mix } from "./numbers";
import { segmentAt, valuesAt } from "./timeline";

// Milliseconds between solved poses. Every step of a held part falls on one, so
// the hand stops dead when the part does.
const FRAME = 5;
// From the wrist to the rubber stop, which rests on the edge of the held part.
export const HAND_LENGTH = 60;
// Page pixels a millisecond at which a motor runs flat out.
const FULL_SPEED = 3.2;
// Poses in each motor note, which lasts about 50 ms however fine the poses are.
const NOTE_FRAMES = Math.max(1, Math.round(50 / FRAME));
// A jaw angle, in degrees, between holding and open.
const GRIPPING = 10;

function layer(className, markup) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", className);
  svg.innerHTML = markup;
  return svg;
}

// Every piece is drawn along +x from the joint that it turns on.
function link(length, base, tip) {
  return `
    <path class="arm-shell" d="M0 ${-base}L${length} ${-tip}V${tip}L0 ${base}Z"/>
    <path class="arm-shine" d="M12 ${-base + 6}L${length - 12} ${-tip + 5}"/>
    <path class="arm-panel" d="M${length * 0.3} ${-base * 0.3}H${length * 0.7}V${base * 0.36}H${length * 0.3}Z"/>
    <path class="arm-stripes" d="M${length * 0.3 + 14} ${base * 0.36}l10 ${-base * 0.66}M${length * 0.5 - 5} ${base * 0.36}l10 ${-base * 0.66}M${length * 0.7 - 24} ${base * 0.36}l10 ${-base * 0.66}"/>`;
}
const joint = (radius) => `<circle class="arm-joint" r="${radius}"/><circle class="arm-bolt" r="${radius * 0.42}"/>`;
// One jaw passes in front of the held part and the other behind it, so the edge
// of the part sits between them. Each is drawn from its own knuckle.
const KNUCKLE = { x: 27, y: 13 };
const JAW = "M-6 -7L16 -19L42 -14L61 4L58 17H47L36 3L16 -4L4 8Z";
const jaw = (flip) => `
  <g class="arm-jaw">
    <g transform="scale(1 ${flip})">
      <path class="arm-claw" d="${JAW}"/>
      <path class="arm-grip" d="M42 -14L61 4L58 17H47L36 3Z"/>
      <path class="arm-ridges" d="M43 5l9 -8M48 12l9 -8"/>
      <circle class="arm-bolt" r="4"/>
    </g>
  </g>`;

// The upper arm, the forearm and the hand, then the two jaws, which turn on the hand.
// `box` is how much room each one's drawing takes.
export function armPieces(length, size) {
  const long = length / size;
  const across = [-40, -40, long + 80, 80];
  return {
    upper: { box: across, markup: link(long, 25, 20) },
    forearm: { box: across, markup: `${link(long, 19, 13)}${joint(27)}` },
    palm: { box: [-24, -30, 100, 60], markup: `<path class="arm-claw" d="M34 -6H54V6H34Z"/>
    <path class="arm-grip arm-stop" d="M52 -12H${HAND_LENGTH}V12H52Z"/>` },
    knuckles: { box: [-24, -30, 100, 60], markup: `<path class="arm-shell" d="M0 -15H18L30 -23L38 -14V14L30 23L18 15H0Z"/>
    ${joint(17)}` },
    jaw: { box: [-14, -30, 84, 60], markup: jaw(1) }, rear: { box: [-14, -30, 84, 60], markup: jaw(-1) },
  };
}

function buildArm(side, length, size) {
  const arm = document.createElement("div");
  arm.className = `robot-arm ${side < 0 ? "arm-left" : "arm-right"}`;
  const pieces = armPieces(length, size);
  const upper = layer("arm-part", pieces.upper.markup);
  const forearm = layer("arm-part", pieces.forearm.markup);
  const hand = layer("arm-part", pieces.palm.markup + pieces.jaw.markup + pieces.knuckles.markup);
  arm.append(upper, forearm, hand);
  const behind = document.createElement("div");
  behind.className = "arm-behind";
  const rear = layer("arm-part", pieces.rear.markup);
  behind.append(rear);
  return { arm, behind, parts: [upper, forearm, hand, rear, hand.querySelector(".arm-jaw"), rear.querySelector(".arm-jaw")] };
}

// A hand moves between grips: [milliseconds, grip, easing to the next].
// A grip is a function of time returning { x, y, angle, open }, so a hand that
// stays on one grip follows whatever it is holding. It can also give `layers`, how
// far forward the front of the arm and its rear jaw are among the parts of a console. The
// jaw goes behind a part only once it is this close to it, until it lets go. See render/workshop.js.
const NEAR = 5;
function handAt(steps, time, size) {
  const { from, to, progress } = segmentAt(steps, time);
  const a = from[1](time);
  const b = to[1](time);
  const between = (key) => mix(a[key], b[key], progress);
  const [x, y] = [between("x"), between("y")];
  const isAround = !b.isClear && Math.hypot(x - b.x, y - b.y) < NEAR * size;
  const layers = b.layers && (isAround ? b.layers : { ...b.layers, back: b.layers.front });
  return { x, y, angle: between("angle"), open: between("open"), layers };
}

export function restGrip(side, centre, spread, size) {
  return () => ({ x: centre + side * spread, y: -170 * size, angle: 75, open: 30 });
}

// Read the sounds off the movement: a motor is as loud as its hand is fast and
// winds up with it, straining a little more as the hand rises, and a jaw sounds
// whenever it closes on something or lets it go.
function armSounds(poses, frames, duration, at, sounds) {
  const steps = [];
  for (let i = 0; i < poses.length; i += NOTE_FRAMES) {
    const { x, y } = poses[i];
    const last = poses[Math.max(0, i - NOTE_FRAMES)];
    const speed = Math.hypot(x - last.x, y - last.y) / FRAME / NOTE_FRAMES / FULL_SPEED;
    const height = clamp(1 - y / window.innerHeight, 0, 1);
    steps.push([Math.sqrt(Math.min(1, speed)), Math.min(1, speed) * 12 + height * 3]);
  }
  sounds.push(playAlong("motor", steps, duration, { at }));
  for (let i = 1; i < poses.length; i += 1) {
    const holding = poses[i].open < GRIPPING;
    if (holding !== (poses[i - 1].open < GRIPPING)) {
      sounds.push(playSound(holding ? "grab" : "letGo", { at, delay: frames[i] }));
    }
  }
}

// The same direction as `angle`, by the shortest turn from the last pose. A
// jump from half a turn to minus half a turn would spin the arm right round.
const nearest = (angle, last) => angle - 2 * Math.PI * Math.round((angle - last) / (2 * Math.PI));

// Roughly what an arm covers, as discs: [the piece, how far along it, how far to its side, how
// wide]. A jaw's are from its knuckle.
const COVERS = [
  ...[0, 40, 80, 120, 160, 200, 240].map((x) => ["forearm", -x, 0, 20]), ["hand", 0, 0, 20], ["hand", 28, 0, 24], ["hand", 56, 0, 13],
];
const JAW_COVERS = [[2, 8, 16], [16, 11, 14], [32, 7, 15], [44, 0, 15], [54, -8, 14]];
const jawAt = (open, way) => {
  const turn = open * Math.PI / 180;
  return JAW_COVERS.map(([x, y, wide]) => ["hand", KNUCKLE.x + x * Math.cos(turn) - y * Math.sin(turn), way * (KNUCKLE.y + x * Math.sin(turn) + y * Math.cos(turn)), wide]);
};
// No disc goes further than this from the wrist.
const REACH = 300;
const armCovers = ({ open }) => [...COVERS, ...jawAt(open, -1), ...jawAt(open, 1)];
const rearCovers = ({ open }) => jawAt(open, 1);
function isOver(track, lcd, { side, centre, size }, covers = armCovers) {
  const { hand, forearm } = track;
  // Most of the time it is nowhere near.
  const [far, deep] = [centre - side * hand.x - lcd.left - lcd.width / 2, hand.y - lcd.top - lcd.height / 2];
  if (Math.hypot(far, deep) > Math.hypot(lcd.width, lcd.height) / 2 + REACH * size) return false;
  const [cos, sin] = [Math.cos(lcd.roll * Math.PI / 180), Math.sin(lcd.roll * Math.PI / 180)];
  // The forearm ends at the wrist.
  const ways = { hand: [Math.cos(hand.angle), Math.sin(hand.angle)], forearm: [Math.cos(forearm.angle), Math.sin(forearm.angle)] };
  for (const [piece, along, across, wide] of covers(track)) {
    const way = ways[piece], a = along * size, b = across * size;
    const x = centre - side * (hand.x + way[0] * a - way[1] * b) - lcd.left - lcd.width / 2;
    const y = hand.y + way[1] * a + way[0] * b - lcd.top - lcd.height / 2;
    const past = Math.max(0, Math.abs(x * cos + y * sin) - lcd.width / 2), under = Math.max(0, Math.abs(y * cos - x * sin) - lcd.height / 2);
    if (Math.hypot(past, under) < wide * size) return true;
  }
  return false;
}

// An arm goes over or under the flying LCD only while it is clear of it on the page, as near
// as it can to when its grip asks for that. What it holds comes first.
function sidesOf(poses, tracks, lcds, arm) {
  const wants = poses.map(({ layers }) => (layers?.front === "lcd" ? 1 : 0));
  const isFree = tracks.map((track, i) => !isOver(track, lcds[i], arm));
  const holds = poses.map(({ layers, open }) => layers && open < GRIPPING);
  let costs = [0, 0];
  const from = wants.map((want, i) => {
    const mayCross = i > 0 && isFree[i] && isFree[i - 1];
    const cameFrom = [0, 1].map((under) => (mayCross && costs[1 - under] + 0.5 < costs[under] ? 1 - under : under));
    costs = [0, 1].map((under) => costs[cameFrom[under]] + (cameFrom[under] !== under ? 0.5 : 0) + (under !== want ? (holds[i] ? 1000 : 1) : 0));
    return cameFrom;
  });
  let under = costs[1] < costs[0] ? 1 : 0;
  const sides = [];
  for (let i = from.length - 1; i >= 0; i -= 1) {
    sides[i] = under;
    under = from[i][under];
  }
  return sides;
}

// Solve both arms ahead of time. Working in mirrored coordinates lets the right arm
// share the left arm's artwork and elbow direction. Each pose has where the pieces turn
// (`x`, `y` and an `angle` in radians) and how far open the jaws are, in degrees.
export function solveArms(hands, { centre, spread, bend, size, duration, path, sounds = [] }) {
  return [[-1, hands.left], [1, hands.right]].filter(([, steps]) => steps).map(([side, steps]) => {
    const shoulderX = -spread;
    const frames = [];
    for (let time = 0; time < duration; time += FRAME) frames.push(time);
    frames.push(duration);
    const poses = frames.map((time) => {
      const hand = handAt(steps, time, size);
      const angle = hand.angle * Math.PI / 180;
      const wrist = {
        x: -side * (hand.x - centre) - Math.cos(angle) * HAND_LENGTH * size,
        y: hand.y - Math.sin(angle) * HAND_LENGTH * size,
      };
      // Keep the shoulder above the page and above the hand, or the elbow
      // would swing through the view as the arm folds away.
      const shoulder = { x: shoulderX, y: Math.min(-90 * size, wrist.y - 200 * size) };
      return { ...hand, angle, wrist, shoulder, reach: Math.hypot(wrist.x - shoulder.x, wrist.y - shoulder.y) };
    });
    armSounds(poses, frames, duration, { x: centre + side * spread }, sounds);
    const reach = Math.max(...poses.map((pose) => pose.reach));
    const length = Math.hypot(reach / 2, bend);
    let upperAngle = 0;
    let forearmAngle = 0;
    let handAngle = 0;
    const tracks = poses.map(({ shoulder, wrist, reach: distance, angle, open }) => {
      const dx = (wrist.x - shoulder.x) / distance;
      const dy = (wrist.y - shoulder.y) / distance;
      const out = Math.sqrt(Math.max(0, length ** 2 - (distance / 2) ** 2));
      const elbow = {
        x: (shoulder.x + wrist.x) / 2 - dy * out,
        y: (shoulder.y + wrist.y) / 2 + dx * out,
      };
      upperAngle = nearest(Math.atan2(elbow.y - shoulder.y, elbow.x - shoulder.x), upperAngle);
      forearmAngle = nearest(Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x), forearmAngle);
      handAngle = nearest(angle, handAngle);
      return {
        upper: { ...shoulder, angle: upperAngle }, forearm: { ...elbow, angle: forearmAngle },
        hand: { ...wrist, angle: handAngle }, open,
      };
    });
    if (path) {
      const arm = { side, centre, size }, lcds = frames.map((time) => valuesAt(path, time));
      const sides = sidesOf(poses, tracks, lcds, arm);
      // The rear jaw too goes behind the LCD, or comes out from there, only off its edge, unless
      // it is taking the LCD or letting it go. What goes over the LCD doesn't lead behind it.
      let isUnder = false, last = false;
      poses.forEach((pose, i) => {
        if (!pose.layers) return;
        const { front, back, isOverLcd } = pose.layers, held = back === front ? null : back;
        const wants = Boolean(sides[i] || held);
        if (held === "lcd" || last || !isOver(tracks[i], lcds[i], arm, rearCovers)) isUnder = wants;
        last = held && (held === "lcd" || isOverLcd);
        const across = sides[i] ? "lcd" : "top";
        pose.layers = { front: across, back: !isUnder ? across : held ?? "lcd" };
      });
    }
    return { side, centre, size, length, frames, poses, tracks };
  });
}
export { KNUCKLE, FRAME };

// The same arms as drawings on the page, moved by the browser. The rear jaws go in a
// layer of their own, behind whatever the hands hold.
export function animateArms(front, back, hands, options) {
  const { centre, size, duration } = options;
  const animations = [];
  for (const { side, length, frames, tracks } of solveArms(hands, options)) {
    const { arm, behind, parts } = buildArm(side, length, size);
    for (const node of [arm, behind]) node.style.transform = `translateX(${centre}px) scaleX(${-side})`;
    front.append(arm);
    back.append(behind);
    const place = ({ x, y, angle }) => ({ transform: `translate(${x}px, ${y}px) rotate(${angle}rad) scale(${size})` });
    const steps = tracks.map(({ upper, forearm, hand, open }) => [
      place(upper), place(forearm), place(hand), place(hand),
      { transform: `translate(${KNUCKLE.x}px, ${-KNUCKLE.y}px) rotate(${-open}deg)` },
      { transform: `translate(${KNUCKLE.x}px, ${KNUCKLE.y}px) rotate(${open}deg)` },
    ]);
    parts.forEach((node, part) => {
      animations.push(node.animate(
        steps.map((step, index) => ({ ...step[part], offset: frames[index] / duration })),
        { duration, fill: "both" },
      ));
    });
  }
  return animations;
}
