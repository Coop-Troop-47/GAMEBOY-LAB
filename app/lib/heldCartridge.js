import { clamp, mix, smooth } from "./numbers";

const HELD_SCALE = 1.12;
const HOME_DURATION = 360;
const SLOT_REACH = 190;
const STEP = 1 / 240;

// Read the angle and size a card currently shows, including its hover lift.
function pose(card) {
  const { a, b } = new window.DOMMatrix(window.getComputedStyle(card.querySelector(".cart-body")).transform);
  return { angle: Math.atan2(b, a), scale: Math.hypot(a, b) };
}

// Hang a copy of a library cartridge from the pointer. The hand is a stiff
// spring and the cartridge is a pendulum below it, so speed turns into swing.
export function holdCartridge({ card, rig, x, y }) {
  const graphic = card.querySelector("svg");
  const width = graphic.clientWidth;
  const height = graphic.clientHeight;
  const bounds = graphic.getBoundingClientRect();
  const start = pose(card);

  const held = document.createElement("div");
  held.className = "cartridge-held";
  held.setAttribute("aria-hidden", "true");
  const body = graphic.cloneNode(true);
  body.classList.remove("tabletop-cartridge-graphic");
  body.style.width = `${width}px`;
  held.append(body);
  document.body.append(held);
  card.dataset.held = "true";

  const hand = { x, y, vx: 0, vy: 0 };
  const pointer = { x, y };
  let { angle, scale } = start;
  let swing = 0;
  let stretch = 0;
  let stretchSpeed = 0;
  // The grip slides from where the cartridge was grabbed to its ridged top.
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const px = (x - bounds.left - bounds.width / 2) / scale;
  const py = (y - bounds.top - bounds.height / 2) / scale;
  const grip = { x: px * cos + py * sin, y: py * cos - px * sin };
  let frame = 0;
  let last = window.performance.now();
  let over = false;
  const onPhone = Boolean(rig.closest(".phone"));

  function draw() {
    const tall = 1 + clamp(stretch, -0.07, 0.09);
    held.style.transform = `translate(${hand.x}px, ${hand.y}px)`;
    body.style.transform = `rotate(${angle}rad) scale(${scale / tall}, ${scale * tall}) translate(${-width / 2 - grip.x}px, ${-height / 2 - grip.y}px)`;
  }

  function centre() {
    const dx = -grip.x * scale;
    const dy = -grip.y * scale;
    return {
      x: hand.x + dx * Math.cos(angle) - dy * Math.sin(angle),
      y: hand.y + dx * Math.sin(angle) + dy * Math.cos(angle),
    };
  }

  function step(target, pull) {
    const ax = 1600 * (target.x - hand.x) - 74 * hand.vx;
    const ay = 1600 * (target.y - hand.y) - 74 * hand.vy;
    hand.vx += ax * STEP;
    hand.vy += ay * STEP;
    hand.x += hand.vx * STEP;
    hand.y += hand.vy * STEP;
    // The slot steadies the cartridge as it lines up.
    swing += (-(90 + 160 * pull) * Math.sin(angle) - (3.2 + 16 * pull) * swing + 0.0038 * ax * Math.cos(angle)) * STEP;
    angle = clamp(angle + swing * STEP, -1.25, 1.25);
    stretchSpeed += (-520 * stretch - 15 * stretchSpeed - 0.0011 * ay) * STEP;
    stretch += stretchSpeed * STEP;
    grip.x -= grip.x * 9 * STEP;
    grip.y += (-height * 0.41 - grip.y) * 9 * STEP;
    scale += (HELD_SCALE - scale) * 14 * STEP;
  }

  function hang(now) {
    const slot = rig.getBoundingClientRect();
    const mouth = { x: slot.left + slot.width / 2, y: slot.top - height * 0.3 };
    const near = clamp(1 - Math.hypot(pointer.x - mouth.x, pointer.y - mouth.y) / SLOT_REACH, 0, 1);
    const pull = smooth(near) * 0.7;
    const target = {
      x: mix(pointer.x, mouth.x, pull),
      y: mix(pointer.y, mouth.y, pull),
    };
    const steps = clamp(Math.round((now - last) / 1000 / STEP), 1, 12);
    last = now;
    for (let i = 0; i < steps; i += 1) step(target, pull);
    draw();
    const { x: cx, y: cy } = centre();
    // The outline on screen is the drop area. A phone only accepts the slot
    // itself, because the console fills the screen and leaves nowhere to miss.
    const ring = rig.querySelector(".drop-ring");
    const area = ring?.getBoundingClientRect();
    const inside = (px, py) => px > area.left && px < area.right && py > area.top && py < area.bottom;
    over = Boolean(area) && (inside(pointer.x, pointer.y) || inside(cx, cy) || (!onPhone && near > 0.25));
    ring?.toggleAttribute("data-over", over);
    frame = window.requestAnimationFrame(hang);
  }

  draw();
  frame = window.requestAnimationFrame(hang);

  function dispose() {
    window.cancelAnimationFrame(frame);
    delete card.dataset.held;
    held.remove();
  }

  return {
    move(nextX, nextY) {
      pointer.x = nextX;
      pointer.y = nextY;
    },
    isOver: () => over,
    // The insertion flight carries on from this exact position and angle.
    release: () => ({ ...centre(), angle, width: width * scale }),
    // Toss it back. The shelf may still be sliding, so follow the empty spot.
    goHome() {
      window.cancelAnimationFrame(frame);
      const from = { ...centre(), angle, scale };
      grip.x = 0;
      grip.y = 0;
      stretch = 0;
      const began = window.performance.now();
      return new Promise((resolve) => {
        const fly = (now) => {
          if (!card.isConnected || !held.isConnected) return resolve(false);
          const t = clamp((now - began) / HOME_DURATION, 0, 1);
          const p = smooth(t);
          const home = graphic.getBoundingClientRect();
          const rest = pose(card);
          hand.x = mix(from.x, home.left + home.width / 2, p);
          hand.y = mix(from.y, home.top + home.height / 2, p) - Math.sin(Math.PI * t) * 34;
          angle = mix(from.angle, rest.angle, p);
          scale = mix(from.scale, rest.scale, p) + Math.sin(Math.PI * t) * 0.08;
          draw();
          if (t < 1) frame = window.requestAnimationFrame(fly);
          else resolve(true);
        };
        frame = window.requestAnimationFrame(fly);
      }).finally(dispose);
    },
    dispose,
  };
}
