import { playSound } from "./deskSounds";
import { clamp, mix, smooth } from "./numbers";
import { BACK, clearOfSlot, turnCartridge } from "./turnCartridge";

const EJECT_MS = 560;
// The share of that spent going straight up.
const CLEAR = .36;

// The seated cart rises behind the shell and arcs into the library tab.
// Move the real element. Changing the cartridge key retires it at handoff.
export async function returnCartridge(rig) {
  const seat = rig?.querySelector(".cartridge-visual-rig");
  const cart = seat?.querySelector(".game-cartridge");
  if (!cart || !seat.animate) return;
  const rect = cart.getBoundingClientRect();
  if (!rect.width) return;
  const scale = rect.width / cart.clientWidth;
  const tab = document.querySelector(".tray-handle")?.getBoundingClientRect();
  const x = ((tab?.width || 0) / 2 - rect.left - rect.width / 2) / scale;
  const y = ((tab ? tab.top + tab.height / 2 : window.innerHeight / 2) - rect.top - rect.height / 2) / scale;
  // Straight up until it is clear of the slot. Where there isn't the room above, the
  // console gives way downwards for the rest of the distance.
  const rise = clearOfSlot(cart);
  const dip = Math.max(0, rise - Math.max(0, (rect.top - 10) / scale));
  const up = rise - dip;
  const timing = { duration: EJECT_MS, fill: "forwards" };
  const turn = seat.animate([
    { transform: "none", easing: "cubic-bezier(.3,.7,.4,1)" },
    { transform: `translate(0px, ${-up}px)`, offset: CLEAR, easing: "cubic-bezier(.4,0,.7,.4)" },
    { transform: `translate(${x * .6}px, ${-up}px) rotate(-18deg) scale(.7)`, offset: .76 },
    { transform: `translate(${x}px, ${y}px) rotate(-36deg) scale(0)` },
  ], timing);
  if (dip) rig.querySelector(".handheld")?.animate([
    { translate: "0 0", easing: "cubic-bezier(.3,.7,.4,1)" },
    { translate: `0 ${dip}px`, offset: CLEAR },
    { translate: `0 ${dip}px`, offset: .76, easing: "ease-in-out" },
    { translate: "0 0" },
  ], { duration: EJECT_MS });
  // Once it is out it comes round to show its label.
  turnCartridge(cart, BACK, BACK * 2, { delay: EJECT_MS * CLEAR, duration: 240 });
  // The tray may still be sliding, so aim at its closed position.
  turn.effect.target.style.transformOrigin = `50% ${cart.offsetTop + cart.clientHeight / 2}px`;
  await turn.finished.catch(() => {});
}

export function waitForMotion(ms) {
  return new Promise((resolve) => { window.setTimeout(resolve, ms); });
}

export function afterNextPaint() {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => window.requestAnimationFrame(resolve));
  });
}

export function waitForVisualStability(element, {
  minimumDuration = 180,
  stableFrames = 4,
  timeout = 1200,
} = {}) {
  if (!element) return Promise.resolve();
  return new Promise((resolve) => {
    const started = window.performance.now();
    let previous = null;
    let stable = 0;
    const sample = (now) => {
      const rect = element.getBoundingClientRect();
      const current = [rect.left, rect.top, rect.width, rect.height];
      const motion = previous
        ? Math.max(...current.map((value, index) => Math.abs(value - previous[index])))
        : Number.POSITIVE_INFINITY;
      stable = motion <= 0.2 && now - started >= minimumDuration ? stable + 1 : 0;
      previous = current;
      if (stable >= stableFrames || now - started >= timeout) {
        resolve();
        return;
      }
      window.requestAnimationFrame(sample);
    };
    window.requestAnimationFrame(sample);
  });
}

// A drawer session owns its reveals. Surviving search matches and cards
// scrolled out of view keep their animation state until the session ends.
export function watchReveals(root, selector, { dynamic = false, wait = 0 } = {}) {
  if (!root || !window.IntersectionObserver) return;
  let active = true;
  // The library can wait for a cartridge to clear its path.
  const startsAt = window.performance.now() + wait;
  const observer = new window.IntersectionObserver(
    (entries) => {
      if (!active) return;
      // Stagger each batch diagonally, in one sweep across adjacent cards.
      const visible = entries.filter((entry) => entry.isIntersecting && root.contains(entry.target));
      if (!visible.length) return;
      const origin = Math.min(...visible.map(({ boundingClientRect: r }) => r.left + r.top));
      const speed = Math.max(2.2, (root.clientWidth + root.clientHeight + 160) / 520);
      for (const entry of visible) {
        const rect = entry.boundingClientRect;
        const delay = (rect.left + rect.top - origin) / speed;
        // Reuse this batch's geometry. Measuring each item after styling
        // the previous one forces repeated layout on the reveal frame.
        const steps = Math.ceil((rect.width + rect.height + 192) / 16);
        entry.target.style.setProperty("--pixel-steps", steps);
        entry.target.style.setProperty("--reveal-time", `${(steps * 16) / speed}ms`);
        entry.target.style.setProperty("--reveal-delay", `${Math.max(0, startsAt - window.performance.now()) + delay}ms`);
        entry.target.removeAttribute("data-reveal-pending");
        entry.target.setAttribute("data-revealed", "pixel");
        observer.unobserve(entry.target);
      }
    },
    { root },
  );
  const observe = (item) => {
    if (item.hasAttribute("data-revealed")) return;
    item.setAttribute("data-reveal-pending", "");
    observer.observe(item);
  };
  root.querySelectorAll(selector).forEach(observe);

  // Search can add and remove siblings without replacing the whole shelf.
  // Observe just those changes before paint, including a rebuilt grid.
  const visit = (node, callback) => {
    if (node.nodeType !== 1) return;
    if (node.matches(selector)) callback(node);
    else node.querySelectorAll(selector).forEach(callback);
  };
  const changes =
    dynamic &&
    new window.MutationObserver((records) => {
      for (const record of records) {
        record.removedNodes.forEach((node) => visit(node, (item) => observer.unobserve(item)));
        record.addedNodes.forEach((node) => visit(node, observe));
      }
    });
  if (changes) changes.observe(root, { childList: true, subtree: true });
  return () => {
    active = false;
    if (changes) changes.disconnect();
    observer.disconnect();
    root.querySelectorAll(selector).forEach((item) => {
      item.removeAttribute("data-reveal-pending");
      item.removeAttribute("data-revealed");
      for (const name of ["--pixel-steps", "--reveal-delay", "--reveal-time"])
        item.style.removeProperty(name);
    });
  };
}

// Keep one moving cartridge behind the shell through the whole arc.
// Convert the viewport path into the rig's moving coordinate system.
export function liftCartridge(id, rig, drop) {
  if (!rig || !id) return null;
  const card = Array.from(document.querySelectorAll("#library-drawer [data-library-id]")).find(
    (node) => node.dataset.libraryId === id,
  );
  const graphic = card?.querySelector(".tabletop-cartridge-graphic, .library-cartridge-graphic");
  const layer = rig.querySelector(".flight-layer");
  if (!graphic || !layer) return null;
  const rect = graphic.getBoundingClientRect();
  if (!rect.width || (!drop && rect.right < 0)) return null;
  const ghost = graphic.cloneNode(true);
  ghost.classList.remove("tabletop-cartridge-graphic", "library-cartridge-graphic");
  ghost.classList.add("cartridge-flight");
  const lift = drop ? null : new window.DOMMatrix(window.getComputedStyle(graphic.closest(".cart-body") ?? card).transform);
  const x = drop?.x ?? rect.left + rect.width / 2;
  const y = drop?.y ?? rect.top + rect.height / 2;
  const place = (cx, cy, tilt, sx, sy) => {
    const bounds = layer.getBoundingClientRect();
    const inverse = layer.offsetWidth / bounds.width;
    const tx = (cx - bounds.left) * inverse;
    const ty = (cy - bounds.top) * inverse;
    ghost.style.transform = `translate(${tx}px, ${ty}px) translate(-50%, -50%) rotate(${tilt}rad) scale(${sx * inverse}, ${sy * inverse})`;
  };
  // It keeps the size and angle it had in the hand or on the table.
  const heldAngle = drop?.angle ?? Math.atan2(lift.b, lift.a);
  ghost.style.width = (drop?.width ?? graphic.clientWidth * Math.hypot(lift.a, lift.b)) + "px";
  layer.append(ghost);
  place(x, y, 0, 1, 1);
  rig.dataset.lifting = "true";
  if (!drop) {
    playSound("lift", { at: { x } });
    // Its spot stays empty until the tray is away, as it does after a drag.
    card.dataset.held = "true";
  }

  function dispose() {
    delete rig.dataset.lifting;
    ghost.remove();
    front?.remove();
  }

  const source = ghost.getBoundingClientRect();
  const tilt = (-3 * Math.PI) / 180;
  const tiltedWidth = source.width * Math.cos(tilt) - source.height * Math.sin(tilt);
  const startTop = y - (source.height * Math.cos(heldAngle) + source.width * Math.abs(Math.sin(heldAngle))) / 2;
  place(x, y, heldAngle, 1, 1);
  const direction = x < window.innerWidth / 2 ? 1 : -1;
  let front = null;
  if (drop) {
    front = layer.cloneNode(true);
    front.classList.add("flight-front");
    front.firstChild.classList.replace("cartridge-flight", "cartridge-flight-front");
    rig.append(front);
  }
  const lifted = window.performance.now();
  let last = lifted;
  let pace = 1;
  let t = 0;
  let cart = null;

  // Start moving as soon as the tray closes. During power-down the new
  // cartridge isn't mounted yet. Blend in its actual bounds once available.
  const flight = new Promise((resolve) => {
    function fly(now) {
      if (!ghost.isConnected || !rig.isConnected) return resolve();
      // Slow to a hover partway until the slot is ready, then pick up speed again.
      const passed = Math.max(0, now - last);
      last = now;
      pace = cart ? Math.min(1, pace + passed / 90) : clamp((0.48 - t) / 0.14, 0, 1);
      t = Math.min(1, t + pace * passed / 570);
      const end = cart?.getBoundingClientRect();
      const align = end ? smooth((t - 0.4) / 0.38) : 0;
      const p = smooth(t);
      const grow = smooth(t / 0.84);
      const bend = Math.sin(t * Math.PI);
      const angle = heldAngle * (1 - smooth(t / 0.5)) + tilt * grow + direction * 0.14 * bend * bend;
      const stretch = 1 + 0.038 * Math.sin(2 * Math.PI * t) * bend;
      const scale = 1 + 0.3 * (grow - align) + align * ((end?.width ?? tiltedWidth) / tiltedWidth - 1);
      const sx = scale / stretch;
      const sy = scale * stretch;
      const halfHeight =
        (source.height * sy * Math.cos(angle) + source.width * sx * Math.abs(Math.sin(angle))) / 2;
      const centre = window.innerWidth / 2;
      const targetX = end ? mix(centre, end.left + end.width / 2, align) : centre;
      const targetTop = end ? mix(10, end.top, align) : 10;
      const top = targetTop + (startTop - targetTop) * (1 - t) ** 2.6;
      place(mix(x, targetX, p), top + halfHeight, angle, sx, sy);
      if (front) {
        // Wipe the front copy away from the bottom while both are moving fast.
        // This keeps going during a hover, so nothing is left half wiped.
        const hidden = smooth(((now - lifted) / 570 - 0.36) / 0.2);
        front.firstChild.style.transform = ghost.style.transform;
        front.firstChild.style.clipPath = `inset(-20% -20% ${hidden * 110 - 10}% -20%)`;
        if (hidden === 1) {
          front.remove();
          front = null;
        }
      }
      if (t < 1) window.requestAnimationFrame(fly);
      else resolve();
    }
    window.requestAnimationFrame(fly);
  });

  async function dock() {
    cart = rig.querySelector(".game-cartridge");
    if (!cart) return;
    await flight;
  }
  return { dock, dispose };
}
