import { playSound } from "./deskSounds";
import { copyCart } from "./render/carts";
import { solidOn } from "./render/console";
import { BACK, turnCartridge } from "./turnCartridge";

// React replaces the shell in place, so take a picture of the old console
// before the model changes. The copy sits beside the rig, outside React.
// A seated cartridge follows the new console in, or leaves with the old one.
export function captureConsole(rig, { cartridgeLeaves = false } = {}) {
  const handheld = rig?.querySelector(".handheld");
  if (!handheld?.animate) return null;
  // Behind the cartridge inspector the console is already out of sight.
  if ("inspecting" in rig.dataset) return null;

  const copy = document.createElement("div");
  copy.className = "console-transition-shell console-swap-shell";
  copy.setAttribute("aria-hidden", "true");
  copy.inert = true;
  const style = window.getComputedStyle(rig);
  for (const property of ["left", "top", "width", "height", "transform"]) {
    copy.style[property] = style[property];
  }
  // These change on the shared wrapper as soon as the new model renders.
  for (const property of [
    "--lens-left", "--lens-top", "--lens-width", "--lens-height",
    "--lcd-bezel-width", "--screen-frame-width", "--screen-frame-height", "--cartridge-width", "--slot-top",
  ]) {
    copy.style.setProperty(property, style.getPropertyValue(property));
  }
  const shell = handheld.cloneNode(true);
  shell.classList.add("transition-shell-clone");
  const canvases = shell.querySelectorAll("canvas");
  handheld.querySelectorAll("canvas").forEach((canvas, index) => {
    if (!canvas.width || !canvas.height) return;
    canvases[index].getContext("2d")?.drawImage(canvas, 0, 0);
  });
  const body = document.createElement("div");
  body.className = "console-swap-body";
  const seated = cartridgeLeaves && rig.querySelector(".cartridge-visual-rig");
  if (seated) {
    const leaving = seated.cloneNode(true);
    copyCart(...[seated, leaving].map((node) => node.querySelector(".game-cartridge")));
    body.append(leaving);
  }
  body.append(shell);
  copy.append(body);
  const cartridge = cartridgeLeaves ? null : rig.querySelector(".game-cartridge")?.getBoundingClientRect();
  const stop = solidOn(handheld)?.leaveOn(shell);
  return { copy, body, cartridge, remove() { copy.remove(); stop?.(); } };
}

const DROP_DURATION = 460;
const HOP_DURATION = 520;
// The shares of the hop spent coming straight up out of the old slot, and waiting high
// while the old console drops out of the way.
const HOP_CLEAR = .22;
const HOP_WAIT = .6;
const LEAN = 24;
const FALL_DELAY = 170;
const LAND_DURATION = 640;
const IMPACT = 0.47;
const TOUCHDOWN = FALL_DELAY + LAND_DURATION * IMPACT;
// The cartridge turns and starts down once the console has all but settled, so that
// its bounce never reaches up to it.
export const CARTRIDGE_FOLLOW_DELAY = FALL_DELAY + Math.round(LAND_DURATION * .89);

// Distances are in shell units because both bodies live inside a scaled rig.
export function swapConsoles(rig, previous, direction) {
  const { copy, body, cartridge } = previous;
  const handheld = rig.querySelector(".handheld");
  const seated = rig.querySelector(".cartridge-visual-rig");
  const bounds = rig.getBoundingClientRect();
  const scale = bounds.width / rig.offsetWidth || 1;
  // Turned, the top corner of a sideways console stands well above its middle.
  const old = copy.getBoundingClientRect();
  const lean = LEAN * Math.PI / 180;
  const corner = (old.width * Math.sin(lean) - old.height * (1 - Math.cos(lean))) / 2;
  const below = (window.innerHeight + Math.max(window.innerHeight * 0.15, corner + 20) - old.top) / scale;
  const above = -(bounds.bottom + 60) / scale;

  const drop = body.animate(
    [
      { transform: "none", easing: "cubic-bezier(.3,0,.5,1)" },
      { transform: `translateY(-12px) rotate(${direction * -2.5}deg)`, offset: 0.2, easing: "cubic-bezier(.55,0,.9,.55)" },
      { transform: `translate(${direction * -70}px, ${below}px) rotate(${direction * -LEAN}deg)` },
    ],
    { duration: DROP_DURATION, fill: "forwards" },
  );
  const landing = [
    { transform: `translateY(${above}px) rotate(${direction * 7}deg)`, easing: "cubic-bezier(.45,.1,.9,.6)" },
    { transform: "none", offset: IMPACT, easing: "cubic-bezier(.1,.7,.4,1)" },
    { transform: "scale(1.035, .955)", offset: 0.57, easing: "cubic-bezier(.3,0,.4,1)" },
    { transform: `translateY(-11px) rotate(${direction * -0.6}deg) scale(.993, 1.012)`, offset: 0.76, easing: "cubic-bezier(.5,0,.8,.6)" },
    { transform: "scale(1.009, .989)", offset: 0.89, easing: "ease-out" },
    { transform: "none" },
  ];
  const timing = { duration: LAND_DURATION, delay: FALL_DELAY, fill: "backwards" };
  const animations = [drop, handheld.animate(landing, timing)];
  // Tilted, its pixels no longer line up with the screen's.
  const drawing = handheld.querySelector(".solid-console");
  if (drawing) animations.push(drawing.animate({ imageRendering: ["auto", "auto"] }, timing));
  playSound("land", { at: rig, delay: TOUCHDOWN });

  if (seated && cartridge) {
    // Start the hop from where the cartridge sat in the old console. The two
    // shells have different slot heights and cartridge widths.
    const next = seated.querySelector(".game-cartridge").getBoundingClientRect();
    const origin = seated.getBoundingClientRect();
    if (!next.width || !cartridge.width) return animations;
    const ratio = cartridge.width / next.width;
    const x = (cartridge.left - origin.left - (next.left - origin.left) * ratio) / scale;
    const y = (cartridge.top - origin.top - (next.top - origin.top) * ratio) / scale;
    const cart = seated.querySelector(".game-cartridge");
    // Straight up out of the old slot, a little further than it needs as that console
    // starts with a lift, and it turns up there. Then down to wait above the new one.
    const sunk = (cartridge.bottom - old.top) / scale + 28;
    // It already waits tilted above the new slot. Square until it is out of the old one.
    animations.push(cart.animate(
      [{ rotate: "3deg" }, { rotate: "3deg", offset: HOP_CLEAR }, { rotate: "0deg" }],
      { duration: HOP_DURATION },
    ));
    turnCartridge(cart, BACK, BACK * 2, { delay: HOP_DURATION * HOP_CLEAR, duration: HOP_DURATION * .5 });
    animations.push(
      seated.animate(
        [
          { transformOrigin: "0 0", transform: `translate(${x}px, ${y}px) scale(${ratio})`, easing: "cubic-bezier(.3,.7,.4,1)" },
          { transformOrigin: "0 0", transform: `translate(${x}px, ${y - sunk}px) scale(${ratio})`, offset: HOP_CLEAR },
          { transformOrigin: "0 0", transform: `translate(${x}px, ${y - sunk}px) scale(${ratio})`, offset: HOP_WAIT, easing: "cubic-bezier(.3,0,.2,1)" },
          { transformOrigin: "0 0", transform: "none" },
        ],
        { duration: HOP_DURATION },
      ),
    );
  }
  return animations;
}
