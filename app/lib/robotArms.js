import { playAlong, playSound } from "./deskSounds";
import { clamp, mix } from "./numbers";
import { segmentAt } from "./timeline";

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

function buildArm(side, length, size) {
  const arm = document.createElement("div");
  arm.className = `robot-arm ${side < 0 ? "arm-left" : "arm-right"}`;
  const upper = layer("arm-part", link(length / size, 25, 20));
  const forearm = layer("arm-part", `${link(length / size, 19, 13)}${joint(27)}`);
  const hand = layer("arm-part", `
    <path class="arm-claw" d="M34 -6H54V6H34Z"/>
    <path class="arm-grip arm-stop" d="M52 -12H${HAND_LENGTH}V12H52Z"/>
    ${jaw(1)}
    <path class="arm-shell" d="M0 -15H18L30 -23L38 -14V14L30 23L18 15H0Z"/>
    ${joint(17)}`);
  arm.append(upper, forearm, hand);
  const behind = document.createElement("div");
  behind.className = "arm-behind";
  const rear = layer("arm-part", jaw(-1));
  behind.append(rear);
  return { arm, behind, parts: [upper, forearm, hand, rear, hand.querySelector(".arm-jaw"), rear.querySelector(".arm-jaw")] };
}

// A hand moves between grips: [milliseconds, grip, easing to the next].
// A grip is a function of time returning { x, y, angle, open }, so a hand that
// stays on one grip follows whatever it is holding. It can also give `layers`, the
// z-index of the front of the arm and of its rear jaw. A hand reaching for a part is
// already among the layers where that part is.
function handAt(steps, time) {
  const { from, to, progress } = segmentAt(steps, time);
  const a = from[1](time);
  const b = to[1](time);
  const between = (key) => mix(a[key], b[key], progress);
  return { x: between("x"), y: between("y"), angle: between("angle"), open: between("open"), layers: b.layers };
}

// Layers change at once, and stay as they were wherever a grip gives none.
function animateLayers(nodes, poses, frames, duration) {
  let last = poses.find(({ layers }) => layers)?.layers;
  if (!last) return [];
  const steps = [[0, last]];
  poses.forEach(({ layers }, index) => {
    if (!layers || layers.every((layer, i) => layer === last[i])) return;
    steps.push([frames[index], last], [frames[index], layers]);
    last = layers;
  });
  steps.push([duration, last]);
  return nodes.map((node, i) => node.animate(
    steps.map(([time, layers]) => ({ zIndex: layers[i], offset: time / duration })),
    { duration, fill: "both" },
  ));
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

// Solve both arms ahead of time. Working in mirrored coordinates lets the
// right arm share the left arm's artwork and elbow direction. The rear jaws go in
// a layer of their own, behind whatever the hands hold. `front` and `back` hold a
// layer for each hand.
export function animateArms([frontLeft, frontRight], [backLeft, backRight], hands, { centre, spread, bend, size, duration, sounds = [] }) {
  const animations = [];
  for (const [side, steps, front, back] of [[-1, hands.left, frontLeft, backLeft], [1, hands.right, frontRight, backRight]]) {
    if (!steps) continue;
    const shoulderX = -spread;
    const frames = [];
    for (let time = 0; time < duration; time += FRAME) frames.push(time);
    frames.push(duration);
    const poses = frames.map((time) => {
      const hand = handAt(steps, time);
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
    const { arm, behind, parts } = buildArm(side, length, size);
    for (const node of [arm, behind]) node.style.transform = `translateX(${centre}px) scaleX(${-side})`;
    front.append(arm);
    back.append(behind);
    animations.push(...animateLayers([front, back], poses, frames, duration));

    const place = (point, angle) => ({ transform: `translate(${point.x}px, ${point.y}px) rotate(${angle}rad) scale(${size})` });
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
      return [
        place(shoulder, upperAngle),
        place(elbow, forearmAngle),
        place(wrist, handAngle),
        place(wrist, handAngle),
        { transform: `translate(${KNUCKLE.x}px, ${-KNUCKLE.y}px) rotate(${-open}deg)` },
        { transform: `translate(${KNUCKLE.x}px, ${KNUCKLE.y}px) rotate(${open}deg)` },
      ];
    });
    parts.forEach((node, part) => {
      animations.push(node.animate(
        tracks.map((track, index) => ({ ...track[part], offset: frames[index] / duration })),
        { duration, fill: "both" },
      ));
    });
  }
  return animations;
}
