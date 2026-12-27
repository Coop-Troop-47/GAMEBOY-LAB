import { playSound } from "./deskSounds";
import { mix, smooth } from "./numbers";
import { animateArms, restGrip } from "./robotArms";

// Removing a cartridge from the list. A robotic hand reaches in from above, takes it by
// its top edge, works it loose and carries it off the page. Its row clears and closes up.
const GRIP = 340;
const LOOSE = GRIP + 210;
const GONE = LOOSE + 330;
const CLOSE = { start: GONE - 170, duration: 260 };
export const REMOVE_TIME = CLOSE.start + CLOSE.duration;

const TUGS = [[0, 0, 0], [0.26, -7, -4], [0.5, 1, 1.5], [0.76, -10, 5], [1, -3, 0]];

// Returns a function that puts everything back.
export function removeCartridge(card) {
  const graphic = card.querySelector(".library-cartridge-graphic");
  const box = graphic.getBoundingClientRect();
  const size = Math.max(0.5, Math.min(0.8, box.width / 150));
  const away = -box.bottom - 60;

  // The cartridge's own place and lean, which the hand follows.
  const placeAt = (time) => {
    if (time <= GRIP) return { x: 0, y: 0, roll: 0 };
    if (time < LOOSE) {
      const t = (time - GRIP) / (LOOSE - GRIP);
      const next = TUGS.findIndex(([at]) => at >= t);
      const [a, b] = [TUGS[Math.max(0, next - 1)], TUGS[next]];
      const p = b[0] === a[0] ? 0 : smooth((t - a[0]) / (b[0] - a[0]));
      return { x: 0, y: mix(a[1], b[1], p), roll: mix(a[2], b[2], p) };
    }
    const t = Math.min(1, (time - LOOSE) / (GONE - LOOSE));
    return { x: 46 * t * t, y: mix(-3, away, t ** 2.2), roll: Math.sin(Math.min(1, t * 1.3) * Math.PI) * -7 };
  };
  // It hangs from the hand, so it leans about its top edge.
  const top = { x: box.left + box.width / 2, y: box.top + box.height * 0.015 };
  const hold = (open, gap) => (time) => {
    const { x, y } = placeAt(time);
    return { x: top.x + x, y: top.y + y - gap * size, angle: 90, open };
  };

  const layer = document.createElement("div");
  layer.className = "removal";
  layer.setAttribute("aria-hidden", "true");
  const [behind, front] = [document.createElement("div"), document.createElement("div")];
  const carried = graphic.cloneNode(true);
  carried.setAttribute("class", `${graphic.getAttribute("class")} removal-cartridge`);
  Object.assign(carried.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  layer.append(behind, carried, front);
  card.closest(".app-shell").append(layer);
  graphic.style.visibility = "hidden";

  const spread = 150 * size;
  const rest = restGrip(1, top.x, spread, size);
  const idle = restGrip(-1, top.x, spread, size);
  const arms = animateArms([front, front], [behind, behind], {
    left: [[0, idle], [GONE, idle]],
    right: [
      [0, rest, "land"], [GRIP - 90, hold(34, 34), "inOut"], [GRIP - 35, hold(34, 0), "in"], [GRIP, hold(0, 0)], [GONE, hold(0, 0)],
    ],
  }, { centre: top.x, spread, size, duration: GONE, bend: 90 * size });

  const steps = Array.from({ length: 61 }, (_, i) => placeAt(GONE * i / 60));
  const moves = [
    ...arms,
    carried.animate(steps.map(({ x, y, roll }) => ({ transform: `translate(${x}px, ${y}px) rotate(${roll}deg)` })), { duration: GONE, fill: "both" }),
  ];
  // The row shuts like a drawer, and the ones below close the gap with it.
  const { height, paddingTop, paddingBottom } = window.getComputedStyle(card);
  const gap = window.getComputedStyle(card.parentElement).rowGap;
  moves.push(card.animate([
    { height, minHeight: 0, paddingTop, paddingBottom, marginBottom: 0, opacity: 1 },
    { opacity: 0, offset: 0.55 },
    { height: 0, minHeight: 0, paddingTop: 0, paddingBottom: 0, marginBottom: `-${gap}`, opacity: 0 },
  ], { delay: CLOSE.start, duration: CLOSE.duration, easing: "cubic-bezier(.42, 0, .2, 1)", fill: "both" }));

  const sounds = [
    playSound("notch", { at: card, delay: GRIP + 60, loudness: 0.8 }),
    playSound("unseat", { at: card, delay: LOOSE - 30, note: 5, loudness: 0.6 }),
    playSound("stop", { at: card, delay: REMOVE_TIME - 20, note: 4, loudness: 0.7 }),
  ];
  return () => {
    moves.forEach((move) => move.cancel());
    sounds.forEach((stop) => stop());
    layer.remove();
    graphic.style.visibility = "";
  };
}
