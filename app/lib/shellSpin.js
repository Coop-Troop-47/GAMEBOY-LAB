import { mountShell } from "./consoleShell";
import { smooth } from "./numbers";
import { playAlong, playSound } from "./deskSounds";

// Changing colour: the console is flicked into the air like a coin and comes down
// in its new case. It shows its back on the way.
const RISE = 60;
const WIND_UP = 180;
const IMPACT = 900;
const SPIN_DURATION = 1320;
const TURNS = 720;
const TWIST = -26;
const HOP = 92;

const turnedBy = (t) => TWIST + (TURNS - TWIST) * (1 - (1 - t) ** 1.45);

function poseAt(time, hop) {
  if (time < RISE) return { angle: 0, solid: time / RISE };
  if (time < WIND_UP) {
    const t = 1 - (1 - (time - RISE) / (WIND_UP - RISE)) ** 2;
    return { angle: TWIST * t, y: 0, sx: 1 + 0.018 * t, sy: 1 - 0.04 * t, lift: 1 - 0.7 * t };
  }
  if (time < IMPACT) {
    const t = (time - WIND_UP) / (IMPACT - WIND_UP);
    const angle = turnedBy(t);
    const height = 4 * t * (1 - t);
    return { angle, y: -hop * height, sx: 1 + .018 * (1 - t) ** 6, sy: 1 + .02 * height - .04 * (1 - t) ** 6, lift: 1 + 2.4 * height };
  }
  // It lands flat, gives, and rocks to a stop.
  const t = (time - IMPACT) / (SPIN_DURATION - IMPACT);
  const fade = (1 - t) ** 2;
  const give = Math.sin(t * Math.PI * 4) * fade;
  // It rocks over and back, then flattens into the drawing once it lies still.
  const still = 2 / 3;
  return {
    angle: t < still ? TURNS + Math.sin(t * Math.PI * 3) * 13 * fade : TURNS, y: -7 * Math.sin(Math.min(1, t * 1.6) * Math.PI) * fade,
    sx: 1 + 0.03 * give, sy: 1 - 0.045 * give, lift: 1 - 0.8 * give, solid: 1 - smooth(Math.max(0, t - still) / (1 - still)),
  };
}

// The air is loudest and highest while the console turns fastest, and is cut twice
// a turn as the flat of the case comes round. The landing rocks with the last pose.
const AIR_STEPS = 60;
function spinSounds(at) {
  const air = Array.from({ length: AIR_STEPS }, (_, i) => {
    const t = (i / AIR_STEPS * IMPACT - WIND_UP) / (IMPACT - WIND_UP);
    if (t < 0) return [0, 0];
    const speed = (1 - t) ** 0.45;
    const flat = Math.abs(Math.cos(turnedBy(t) * Math.PI / 180));
    return [speed * (0.2 + 0.8 * flat), speed * 9 + flat * 5];
  });
  return [playAlong("air", air, IMPACT, { at }), playSound("slap", { at, delay: IMPACT })];
}

// `wear` is called with the case to show each time the console is edge on.
// Returns the animation that times the whole move.
export function spinShell(rig, { model, wide, level, from, to, wear }) {
  const shell = mountShell(rig, model, wide, level);
  const { handheld, height, box } = shell;
  const hop = Math.min(HOP, Math.max(0, (box.top - 18) * height / box.height - 0.03 * height));
  const glint = document.createElement("div");
  glint.className = `shell-glint ${model}${wide ? " wide" : ""}`;
  // Front, back, front, back, front.
  const faces = [from, from, to, to, to];
  let face = -1;
  let landed = false;
  function draw(time) {
    const pose = poseAt(time, hop);
    const { angle } = pose;
    const next = Math.min(4, Math.max(0, Math.floor((angle + 90) / 180)));
    if (next !== face) {
      face = next;
      const shown = faces[face];
      wear(shown);
      shell.setColour(shown);
    }
    shell.pose(pose);
    if (!landed && time >= IMPACT) {
      landed = true;
      // Over the case, its paint and its print, under the screen and buttons.
      const surface = [...handheld.querySelectorAll(":scope > :is(.shell-paint, .shell-insides, .case-edges, .shell-print)")].at(-1);
      if (surface) surface.after(glint);
      else handheld.prepend(glint);
      const at = (offset) => `50% calc(50% + ${offset}px)`;
      rig.closest(".app-shell").animate(
        [0, 6, -3, 1, 0].map((offset) => ({ backgroundPosition: at(offset) })), { duration: 360, easing: "ease-out" },
      );
    }
  }

  function finish() {
    wear(to);
    // The last of the shine is still crossing the case.
    window.setTimeout(() => glint.remove(), 260);
  }
  return shell.play({ duration: SPIN_DURATION, draw, finish, sounds: spinSounds(handheld) });
}
