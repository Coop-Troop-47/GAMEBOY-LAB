import { playSound } from "./deskSounds";

export const INSERTION_MS = 480;
// It turns over while still clear of the slot, rests square for a beat, then goes straight in.
export const TURN_MS = 200;
export const HOLD_MS = TURN_MS + 40;
// A cartridge that comes back from off the page takes this much longer to reach the slot.
export const ARRIVAL_MS = 300;
// Lead the 48% contact keyframe slightly so sound and impact arrive together.
const IMPACT_DELAY = Math.round(INSERTION_MS * 0.48) - 7;
// Angle above the shell's top edge, length and thickness, in shell units.
const CLICK_LINES = [
  [14, 46, 4],
  [39, 30, 4],
  [64, 40, 4],
];

// Straight strokes snap away from both ends of the slot. Each one is drawn
// at full speed, holds for a beat, then its tail catches up with its tip.
function clickLines(rig, delay) {
  const layer = document.createElement("div");
  layer.className = "seat-lines";
  layer.setAttribute("aria-hidden", "true");
  const reach = (rig.querySelector(".game-cartridge")?.clientWidth ?? 250) / 2 + 9;
  const strokes = [];
  for (const side of [-1, 1]) {
    for (const [angle, length, thickness] of CLICK_LINES) {
      const line = document.createElement("i");
      line.style.cssText = `width:${length}px;height:${thickness}px;margin-top:${-thickness / 2}px`;
      layer.append(line);
      const from = `translateX(${side * reach}px) rotate(${side > 0 ? -angle : angle - 180}deg)`;
      strokes.push([line, [
        { transform: `${from} translateX(5px) scaleX(0)`, easing: "cubic-bezier(.1,.9,.3,1)" },
        { transform: `${from} translateX(9px) scaleX(1)`, offset: 0.32 },
        { transform: `${from} translateX(12px) scaleX(1)`, offset: 0.5, easing: "cubic-bezier(.6,0,.9,.5)" },
        { transform: `${from} translateX(${length + 16}px) scaleX(0)` },
      ]]);
    }
  }
  rig.append(layer);
  const running = strokes.map(([line, frames]) =>
    line.animate(frames, { duration: 210, delay, fill: "both" }),
  );
  Promise.allSettled(running.map((animation) => animation.finished)).then(() => layer.remove());
}

// The desk takes the hit too: click lines snap from the slot, the shell's shadow
// flattens and the surface gives slightly before it settles.
export function playSeatImpact(rig, wait = 0) {
  const impact = IMPACT_DELAY + wait;
  const handheld = rig?.querySelector(".handheld");
  if (!handheld?.animate) return;
  playSound("insert", { at: handheld, delay: wait });
  playSound("seat", { at: handheld, delay: impact });
  handheld.animate(
    [
      { "--shell-lift": 1 },
      { "--shell-lift": 0.15, offset: 0.2 },
      { "--shell-lift": 1.45, offset: 0.52 },
      { "--shell-lift": 0.8, offset: 0.76 },
      { "--shell-lift": 1 },
    ],
    { duration: 420, delay: impact, easing: "ease-out" },
  );
  const at = (y) => `50% calc(50% + ${y}px)`;
  rig.closest(".app-shell").animate(
    [
      { backgroundPosition: at(0) },
      { backgroundPosition: at(7), offset: 0.22 },
      { backgroundPosition: at(-3), offset: 0.52 },
      { backgroundPosition: at(1), offset: 0.78 },
      { backgroundPosition: at(0) },
    ],
    { duration: 380, delay: impact + 20, easing: "ease-out" },
  );
  clickLines(rig, impact);
}
