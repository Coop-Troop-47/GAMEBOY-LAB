import { dialTravel, mountShell } from "./consoleShell";
import { playSound } from "./deskSounds";
import { animateArms, restGrip } from "./robotArms";
import { valuesAt } from "./timeline";

const GRIP = 340;
const STOP = 570;
const DURATION = 960;
// Just far enough round to show the wheel and the hand on it.
const TILT = 30;

// Measure once in the contact pose. The browser projects the contact point
// through the same perspective, drawer translation and scale as the shell.
function contact(shell, pose) {
  const { x, y, z } = shell.volume;
  const marker = document.createElement("span");
  marker.style.cssText = `position:absolute;left:${x}px;top:${y}px;transform:translateZ(${z}px)`;
  shell.body.append(marker);
  shell.pose(pose);
  const { x: left, y: top } = marker.getBoundingClientRect();
  marker.remove();
  shell.pose({ angle: 0, solid: 0 });
  return { x: left, y: top };
}

export function turnDial(rig, model, wide, from, to) {
  const shell = mountShell(rig, model, wide, from);
  const { box, volume } = shell;
  const { hand } = volume;
  const angle = -hand * TILT;
  // The case gives a little under the stroke. The hand follows the same two poses.
  const direction = to > from ? -1 : 1;
  const met = { angle, y: 0, solid: 1 };
  const pushed = { angle: angle * 1.06, y: direction * 2, solid: 1 };
  const start = contact(shell, met);
  const grip = [[GRIP, start, "inOut"], [STOP, contact(shell, pushed)]];
  const { x } = start;
  const centre = box.left + box.width / 2;
  const scale = box.width / shell.width;
  const room = hand > 0 ? window.innerWidth - x : x;
  const size = Math.min(1, scale * (wide ? .64 : .86), Math.max(.36, room / 135));
  const compact = room < 182 * size;
  const spread = Math.abs(x - centre) + (compact ? -26 : 70) * size;
  const rest = restGrip(hand, centre, spread, size);
  const stroke = direction * size * Math.min(22, Math.abs(to - from) * .66);
  const hold = (offset, tilt, open, away = 0) => (time) => {
    const point = valuesAt(grip, Math.max(GRIP, Math.min(time, STOP)));
    return { x: point.x + hand * (away + 13) * size, y: point.y + offset, angle: tilt, open };
  };
  const path = [
    [0, rest, "brake"], [220, hold(-60 * size, 40, 32, 50), "inOut"],
    [290, hold(-stroke, 14, 23, 6), "land"], [GRIP, hold(-stroke, 9, 1), "swing"],
    [STOP, hold(stroke, 9 + direction * 13, 1), "land"],
    [640, hold(stroke, 22, 30, 50), "in"], [DURATION, rest],
  ];
  // The case leans round to meet the hand, gives a little under the stroke, and
  // settles back in one movement.
  const drawn = { angle: 0, y: 0, solid: 0 }, square = { angle: 0, y: 0, solid: 1 };
  const poses = [
    [0, drawn], [60, square, "inOut"], [GRIP - 30, met],
    [GRIP, met, "inOut"], [STOP, pushed, "inOut"],
    [DURATION - 100, square], [DURATION, drawn],
  ];
  const turn = [[GRIP, { level: from }, "swing"], [STOP, { level: to }]];
  const layer = document.createElement("div");
  layer.className = "console-transition-shell parts-arms dial-arm";
  layer.setAttribute("aria-hidden", "true");
  rig.closest(".app-shell").append(layer);
  const sounds = [];
  const pair = [layer, layer];
  const arms = animateArms(pair, pair, { [hand < 0 ? "left" : "right"]: path },
    { centre, spread, size, duration: DURATION, bend: (compact ? 12 : 76) * size, sounds });
  sounds.push(playSound("stop", { at: { x }, delay: STOP, loudness: .6 }));
  const ticks = Math.ceil(Math.abs(from - to) / 14);
  for (let i = 0; i < ticks; i++) {
    sounds.push(playSound("notch", { at: { x }, delay: GRIP + 45 + i * 140 / ticks,
      note: -direction * (i - ticks / 2), loudness: .65 }));
  }
  function draw(time) {
    shell.pose(valuesAt(poses, time));
    if (time >= GRIP) {
      const { level } = valuesAt(turn, Math.min(time, STOP));
      volume.wheel.style.setProperty("--roll", dialTravel(volume, level));
    }
  }
  function finish() {
    arms.forEach(animation => animation.cancel());
    layer.remove();
  }
  return shell.play({ duration: DURATION, draw, finish, sounds, cancelOnResize: true });
}
