import { holdSound, playSound } from "./deskSounds";
import { clamp, mix, smooth } from "./numbers";
import {
  STEP, TOP_SPEED, advanceSpring, advanceWheel, landing, reseat, ringRadius, wheelAtRest, wrap,
} from "./ringPhysics";

// The camera is this far from the front cartridge, in pixels. showcase.css has it too.
const CAMERA = 1200;
const TALL = 66 / 57;
const DEPTH = 0.13;
// How long the inserted cartridge takes from the slot to the front of the ring and back.
const RISE_MS = 1000;
const RETURN_MS = 640;
const SHELL_MS = 470;
// How far the rest of the ring stands behind the front cartridge, in widths.
const STAND_BACK = 0.42;
const ARRIVING = { pull: 9.5, damping: 0.72 };
const LEAVING = { pull: 13, damping: 1 };
const LOWERING = { pull: 17, damping: 1 };
const SHUFFLE = { pull: 9, damping: 0.9 };
const SOFT = { pull: 10, damping: 1 };
const PUNCH = { pull: 19, damping: 0.42 };
const GRAVITY = 5200;
const DRAG_SLOP = 6;
// Pixels a millisecond.
const LIGHT_FLICK = 0.25;
const WHEEL_NOTCH = 45;
const rest = (at = 0) => ({ at, speed: 0 });

// Runs a movement that can turn back at any moment. Its speed changes smoothly, so
// opening and closing over the top of one another never jumps.
function runPlayhead(head, target, ms, dt) {
  const wanted = Math.sign(target - head.at) * 1000 / ms;
  if (!wanted) return;
  // Turning back takes longer than setting off, because it is already moving.
  head.speed += (wanted - head.speed) * Math.min(1, dt * (head.speed * wanted < 0 ? 9 : 22));
  head.at += head.speed * dt;
  if ((target - head.at) * wanted <= 0) {
    head.at = target;
    head.speed = 0;
  }
}

// One loop owns every moving part while the ring is out: the cartridge leaving the
// slot, the console making way, the ring itself and the way back. Each part is a
// position and a speed, so anything can interrupt anything.
export function createSaveRing({ stage, rig, onFront, onAct, onDismiss, onReopen, onGone, onDone }) {
  const dock = rig.querySelector(".game-cartridge");
  const shell = rig.querySelector(".handheld");
  const workspace = stage.parentElement;
  const nodes = new Map();
  const carts = new Map();
  const wheel = { turn: 0, speed: 0, target: 0 };
  const count = rest(1);
  const flight = rest();
  const making = rest();
  const lean = rest();
  const tilt = { x: rest(), y: rest(), toX: 0, toY: 0 };
  const rolling = holdSound("rail", { at: stage, loudness: 0.8 });
  let order = [];
  let front = null;
  let hero = null;
  let open = true;
  let ejecting = false;
  let thrown = null;
  let turns = 540;
  let seated = false;
  let away = 0;
  let drag = null;
  let scrolled = 0;
  let lastScroll = 0;
  let lastHome = null;
  let layout = null;
  let clock = window.performance.now();
  let time = 0;
  let owed = 0;
  let request = 0;

  // Pointing at the cartridge raises it. It leaves from there, and that has to be read
  // before anything else moves it. The slot itself is measured without it.
  const raised = new window.DOMMatrix(window.getComputedStyle(dock).transform);
  dock.style.transition = "none";
  const seatedAt = new window.DOMMatrix(window.getComputedStyle(dock).transform);
  const lift = {
    at: 1, speed: 0,
    x: raised.e - seatedAt.e, y: raised.f - seatedAt.f, roll: Math.atan2(raised.b, raised.a) * 180 / Math.PI,
  };

  // A paused animation outranks whatever styles the console has of its own.
  const rigWidth = rig.getBoundingClientRect().width / rig.offsetWidth;
  const slide = shell.animate(
    [{ translate: "0 0" }, { translate: `0 ${Math.ceil((window.innerHeight * 1.25 + dock.clientHeight) / rigWidth)}px` }],
    { duration: 1000, fill: "both" },
  );
  slide.pause();
  rig.dataset.inspecting = "";

  function measure() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    // Room for the front cartridge, the far side showing over it, and its shadow.
    const size = Math.max(70, Math.min(330, width * 0.54, (height - 16) / 1.42 / TALL));
    const tall = size * TALL;
    layout = { width, height, size, tall, middle: height / 2 + tall * 0.1 };
    stage.style.setProperty("--cart-width", `${size}px`);
    stage.style.setProperty("--ring-middle", `${layout.middle}px`);
  }

  // Where the slot is now, relative to the front of the ring. The console can be
  // sliding across the desk at the time.
  function home() {
    const from = dock.getBoundingClientRect();
    const to = stage.getBoundingClientRect();
    return {
      x: from.left + from.width / 2 - to.left - layout.width / 2,
      y: from.top + from.height / 2 - to.top - layout.middle,
      size: from.width / layout.size,
      room: from.top - to.top,
      zoom: from.width / dock.clientWidth,
    };
  }

  // Half the width of the ring. On a phone it is drawn in to stay on the screen.
  const reach = (n) => Math.min(ringRadius(n) * layout.size, layout.width * 0.5);

  function ringPose(cart) {
    const { size, tall } = layout;
    const n = count.at;
    const d = wrap(cart.at - wheel.turn, n);
    const angle = d * 2 * Math.PI / n + (1 - cart.here.at) * 1.7;
    const facing = smooth(1 - Math.abs(d)) * clamp(cart.here.at, 0, 1);
    const radius = ringRadius(n) * size;
    const far = 2 * radius + STAND_BACK * size;
    const across = Math.sin(angle) * cart.here.at;
    const behind = (1 - Math.cos(angle) * cart.here.at) * radius + STAND_BACK * size * (1 - facing);
    // Seen from a little above, so the far side stands clear of the front.
    const shrink = CAMERA / (CAMERA + far);
    const raise = (tall * 0.76 - tall * 0.5 * shrink) / shrink * behind / far;
    return {
      x: across * reach(n), y: -raise, z: -behind, raise, facing,
      yaw: 180 - across * 40 - (1 - cart.here.at) * 300,
      scale: 0.25 + 0.75 * cart.here.at,
      haze: clamp(behind / (2.4 * size), 0, 1) * 0.5,
    };
  }

  function place(cart) {
    const { size, tall } = layout;
    // One that is falling has left the ring, so the ring turns without it.
    const pose = cart.fall?.from ?? ringPose(cart);
    let { x, y, z, yaw, scale } = pose;
    let roll = 0;
    let pitch = 0;
    let thick = 1;
    let shadow = clamp(cart.here.at * 1.4 - 0.4, 0, 1);
    const isHero = cart.id === hero;
    if (isHero && flight.at < 1) {
      const u = flight.at;
      const slot = lastHome;
      const travel = smooth(u);
      const sideways = smooth((u - 0.16) / 0.84);
      // Straight up out of the slot first, then over to the ring.
      const hopped = Math.min(1, u * 1.6);
      const hop = Math.min(slot.size * tall * 0.3, Math.max(0, slot.room - 14)) * Math.sin(Math.PI * hopped) * smooth(hopped * 4);
      x = mix(slot.x, x, sideways) + lift.x * slot.zoom * lift.at;
      y = mix(slot.y, y, travel) - hop + lift.y * slot.zoom * lift.at;
      z = mix(0, z, travel);
      yaw = mix(0, turns + (yaw - 180), smooth((u - 0.1) / 0.9));
      scale = mix(slot.size, scale, travel);
      const swing = Math.sin(Math.PI * travel);
      pitch = -10 * swing;
      roll = 6 * swing * Math.sign(slot.x || 1) + lift.roll * lift.at;
      // The one in the slot is a flat drawing. Grow the sides as it comes out.
      thick = smooth(u * 5);
      shadow = smooth((u - 0.5) * 2);
    }
    const settled = isHero ? smooth(flight.at) : 1;
    yaw += tilt.x.at * 26 * pose.facing * settled;
    pitch += -tilt.y.at * 20 * pose.facing * settled;
    roll += (lean.at + Math.sin(time * 1.65) * 0.7 * pose.facing) * settled * cart.here.at;
    y += Math.sin(time * 1.65 + 0.6) * tall * 0.011 * pose.facing * settled;
    z += cart.punch.at * size;
    if (cart.fall) {
      x += cart.fall.x;
      y += cart.fall.y;
      z += cart.fall.z;
      roll += cart.fall.roll;
      yaw += cart.fall.yaw;
      shadow = 0;
    }
    if (isHero && thrown) {
      y += thrown.y;
      roll += thrown.roll;
      yaw += thrown.yaw;
      shadow *= clamp(1 + thrown.y / 200, 0, 1);
    }
    if (cart.slip) {
      const { was, left } = cart.slip;
      if (was) {
        cart.slip.by = { x: was.x - x, y: was.y - y, z: was.z - z, yaw: wrap(was.yaw - yaw, 360), pitch: was.pitch - pitch, roll: was.roll - roll, scale: was.scale - scale, thick: was.thick - thick };
        cart.slip.was = null;
      }
      const { by } = cart.slip;
      x += by.x * left;
      y += by.y * left;
      z += by.z * left;
      yaw += by.yaw * left;
      pitch += by.pitch * left;
      roll += by.roll * left;
      scale += by.scale * left;
      thick += by.thick * left;
    }
    cart.pose = { x, y, z, yaw, pitch, roll, scale, thick };

    // The near face is closer than the middle of the cartridge. Line up the face.
    const face = CAMERA / (CAMERA + size * DEPTH * scale * thick / 2);
    if (isHero && flight.at < 1) scale *= mix(face, 1, smooth(flight.at));

    const { node, shade } = cart;
    const hidden = cart.here.at < 0.02;
    const transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,${z.toFixed(2)}px) rotateZ(${roll.toFixed(2)}deg) rotateX(${pitch.toFixed(2)}deg) rotateY(${yaw.toFixed(2)}deg) scale3d(${scale.toFixed(4)},${scale.toFixed(4)},${(scale * thick).toFixed(4)})`;
    if (cart.transform !== transform) node.style.transform = cart.transform = transform;
    if (cart.hidden !== hidden) node.style.visibility = (cart.hidden = hidden) ? "hidden" : "visible";
    // A face that is turned away costs as much to keep as one in view.
    // Far from the middle, one is seen partly from the side or from below.
    const cover = Boolean(cart.fall) || (isHero && thrown !== null) || Math.cos(yaw * Math.PI / 180) > -0.45;
    if (cart.cover !== cover) node.toggleAttribute("data-cover", cart.cover = cover);
    // In the slot it throws the same shadow as the drawing it replaces.
    const cast = isHero ? (1 - smooth(flight.at * 5)).toFixed(2) : "0.00";
    if (cart.cast !== cast) node.style.setProperty("--slot-shadow", cart.cast = cast);
    const haze = pose.haze.toFixed(2);
    if (cart.haze !== haze) node.style.setProperty("--haze", cart.haze = haze);
    const ground = `translate3d(${x.toFixed(1)}px,${(tall * 0.6 - pose.raise).toFixed(1)}px,${pose.z.toFixed(1)}px) scale(${(Math.max(0.01, shadow) * (0.85 + 0.15 * pose.facing)).toFixed(3)})`;
    if (cart.ground !== ground) shade.style.transform = cart.ground = ground;
  }

  function advance(dt) {
    const target = open ? 1 : 0;
    if (!ejecting) runPlayhead(flight, target, open ? RISE_MS : RETURN_MS, dt);
    runPlayhead(making, open || (!ejecting && flight.at > 0.86) ? 1 : 0, SHELL_MS, dt);
    if (flight.at === 1) turns = 180;
    if (open) lift.at = Math.min(lift.at, 1 - smooth(flight.at * 1.6));
    else if (!ejecting) {
      advanceSpring(lift, 0, LOWERING, dt);
      if (Math.abs(lift.at) < 0.004) lift.at = lift.speed = 0;
    }
    if (thrown) {
      thrown.speed += 2600 * dt;
      thrown.y -= thrown.speed * dt;
      thrown.roll -= 190 * dt;
      thrown.yaw += 420 * dt;
    }

    if (!drag) {
      // A very hard flick loses the extra to the air first.
      const limit = Math.min(TOP_SPEED, 1.5 + 1.5 * order.length);
      if (Math.abs(wheel.speed) > limit) wheel.speed += (Math.sign(wheel.speed) * limit - wheel.speed) * dt * 14;
      advanceWheel(wheel, dt);
    }
    advanceSpring(count, order.length, SHUFFLE, dt);
    advanceSpring(lean, clamp(wheel.speed * -1.5, -9, 9), SOFT, dt);
    advanceSpring(tilt.x, tilt.toX, SOFT, dt);
    advanceSpring(tilt.y, tilt.toY, SOFT, dt);
    for (const cart of carts.values()) {
      if (cart.fall) {
        cart.fall.speed += GRAVITY * dt;
        cart.fall.y += cart.fall.speed * dt;
        cart.fall.x += cart.fall.side * 190 * dt;
        cart.fall.z += 260 * dt;
        cart.fall.roll += cart.fall.side * 130 * dt;
        cart.fall.yaw += cart.fall.side * 260 * dt;
        continue;
      }
      const seat = rest(cart.at);
      seat.speed = cart.shuffle;
      advanceSpring(seat, cart.seat, SHUFFLE, dt);
      cart.at = seat.at;
      cart.shuffle = seat.speed;
      advanceSpring(cart.punch, 0, PUNCH, dt);
      if (cart.slip && !cart.slip.was) {
        cart.slip.for += dt;
        cart.slip.left = 1 - smooth(cart.slip.for / 0.4);
        if (!cart.slip.left) cart.slip = null;
      }
      const arrive = cart.id === hero || (open && flight.at > 0.42 && time >= cart.due);
      const before = cart.here.at;
      advanceSpring(cart.here, arrive ? 1 : 0, arrive ? ARRIVING : LEAVING, dt);
      if (arrive && before < 0.85 && cart.here.at >= 0.85) playSound("tick", { at: cart.node, loudness: 0.8 });
    }
  }

  function nearest() {
    let best = null;
    let closest = Infinity;
    for (const id of order) {
      const cart = carts.get(id);
      const d = Math.abs(wrap(cart.at - wheel.turn, count.at));
      if (d < closest) [best, closest] = [id, d];
    }
    return best;
  }

  let notch = 0;
  function listen() {
    const passed = Math.round(wheel.turn);
    if (passed !== notch) {
      notch = passed;
      if (open && order.length > 1) playSound("notch", { at: stage, loudness: 0.9 + Math.min(0.8, Math.abs(wheel.speed) * 0.12) });
    }
    if (open && Math.abs(wheel.speed) > 1.2) rolling.move(Math.abs(wheel.speed) / TOP_SPEED * 1.6, Math.abs(wheel.speed) * 0.3);
  }

  function frame(now) {
    // Set the next one first: finishing below cancels it.
    request = window.requestAnimationFrame(frame);
    owed = Math.min(0.05, owed + (now - clock) / 1000);
    clock = now;
    // Only the flying cartridge needs the live slot coordinates.
    if (!open || flight.at < 1) lastHome = home();
    for (; owed >= STEP; owed -= STEP) {
      time += STEP;
      advance(STEP);
    }
    listen();
    if (open && !carts.get(front)?.fall) {
      const next = nearest();
      if (next !== front) {
        front = next;
        onFront(front);
      }
    }
    draw();
    for (const cart of [...carts.values()]) {
      if (cart.fall && cart.fall.y > layout.height) {
        carts.delete(cart.id);
        onGone(cart.id);
      }
    }
    if (!open && !seated && !ejecting && flight.at < 0.04) {
      seated = true;
      playSound("seat", { at: rig, loudness: 0.7 });
    }
    const clear = [...carts.values()].every((cart) => cart.id === hero || cart.fall || cart.here.at < 0.02);
    const landed = ejecting ? -thrown.y > layout.height + layout.tall : flight.at === 0 && lift.at === 0;
    if (!open && making.at === 0 && landed && clear) {
      dispose();
      onDone();
    }
  }

  function draw() {
    for (const cart of carts.values()) place(cart);
    slide.currentTime = smooth(making.at) * 999.9;
  }

  // `list` is every cartridge in order. A `gone` one falls away.
  function sync(list) {
    const now = list.filter((cart) => !cart.gone).map((cart) => cart.id);
    for (const { id, gone } of list) {
      const cart = carts.get(id);
      if (!gone || !cart || cart.fall) continue;
      away += 1;
      cart.fall = { from: ringPose(cart), x: 0, y: 0, z: 0, roll: 0, yaw: 0, speed: -900, side: away % 2 ? 1 : -1 };
      playSound("lift", { at: cart.node });
      playSound("drop", { at: cart.node, delay: 520, loudness: 0.6 });
    }
    if (now.join() !== order.join()) {
      const first = !order.length;
      const facing = first ? now[0] : now.includes(front) ? front
        // The next one along takes the place of one that fell.
        : now.find((id) => id === order[order.indexOf(front) + 1]) ?? now.at(-1);
      const moved = first
        ? { turn: 0, target: 0, seats: new Map(now.map((id, i) => [id, { at: i, seat: i }])) }
        : reseat({ carts, turn: wheel.turn, count: count.at, order: now, front: facing });
      notch += Math.round(moved.turn) - Math.round(wheel.turn);
      if (drag) drag.turn += moved.turn - wheel.turn;
      wheel.turn = moved.turn;
      wheel.target = moved.target;
      if (first) count.at = now.length;
      now.forEach((id, i) => {
        const seat = moved.seats.get(id);
        if (carts.has(id)) Object.assign(carts.get(id), seat);
        else {
          const { node, shade } = nodes.get(id);
          const near = Math.min(i, now.length - i);
          carts.set(id, { id, node, shade, ...seat, shuffle: 0, here: rest(), punch: rest(), due: time + (first ? near * 0.075 : 0.16) });
        }
      });
      order = now;
      if (first || !now.includes(hero)) {
        hero = facing;
        if (first) carts.get(hero).here = rest(1);
      }
      if (facing !== front) onFront(front = facing, true);
    }
    lastHome = home();
    draw();
  }

  function turnTo(target) {
    wheel.target = target;
  }
  function step(by) {
    if (!open || drag || order.length < 2) return;
    turnTo(Math.round(wheel.target ?? wheel.turn) + by);
  }
  function show(id) {
    const cart = carts.get(id);
    if (cart && !cart.fall) turnTo(Math.round(wheel.turn + wrap(cart.seat - wheel.turn, order.length)));
  }

  // The front cartridge goes back into the slot, whichever one that is. They are all
  // the same game.
  function close({ eject = false, load = false } = {}) {
    if (!open) return;
    open = false;
    drag = null;
    seated = false;
    delete stage.dataset.dragging;
    if (front !== hero) {
      // Only one can be on its way, so a cartridge that has left the slot counts as
      // arrived once another takes over.
      // It joins the ring from wherever it had got to.
      if (flight.at < 1) carts.get(hero).slip = { was: carts.get(hero).pose, left: 1, for: 0 };
      hero = front;
      flight.at = 1;
      flight.speed = 0;
    }
    show(hero);
    if (load) turns = flight.at === 1 ? 540 : turns;
    if (eject) {
      ejecting = true;
      thrown = { y: 0, speed: 900, roll: 0, yaw: 0 };
      playSound("eject", { at: stage });
      return;
    }
    // The library's tray stays in for a moment while the cartridge clears its path.
    if (workspace.dataset.trayOpen === "true") workspace.dataset.trayWait = "300";
  }
  function reopen() {
    if (open || ejecting) return;
    open = true;
    seated = false;
    delete workspace.dataset.trayWait;
  }

  function stamp() {
    const cart = carts.get(front);
    if (!cart) return;
    cart.punch.speed = -3.4;
    playSound("saved", { at: cart.node });
  }

  // Pointer. The ring follows the hand exactly, then keeps the speed it was let go at.
  const perCart = () => reach(count.at) * 2 * Math.PI / count.at;
  const listeners = new window.AbortController();
  const on = (target, name, handler, options) => target.addEventListener(name, handler, { signal: listeners.signal, ...options });
  on(stage, "pointerdown", (event) => {
    if (!open && !ejecting && event.button === 0) {
      // Caught on its way back, unless the console already covers it there.
      if (event.clientY < shell.getBoundingClientRect().top) onReopen();
      return;
    }
    if (!open || drag || event.button !== 0 || !event.isPrimary) return;
    const id = Number(event.target.closest(".ring-cart")?.dataset.id ?? NaN);
    drag = { pointer: event.pointerId, x: event.clientX, turn: wheel.turn, moved: false, on: id, still: wheelAtRest(wheel) || wheel.target === null && Math.abs(wheel.speed) < 0.4, trail: [[event.timeStamp, event.clientX]] };
    // Taking hold of a spinning ring stops it.
    wheel.speed = 0;
    stage.setPointerCapture(event.pointerId);
  });
  on(stage, "pointermove", (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const moved = event.clientX - drag.x;
    if (!drag.moved && Math.abs(moved) < DRAG_SLOP) return;
    if (!drag.moved) {
      // Start from here, so passing the threshold is not a jump.
      drag.moved = true;
      drag.x = event.clientX;
      stage.dataset.dragging = "";
    }
    wheel.target = null;
    wheel.turn = drag.turn - (event.clientX - drag.x) / perCart();
    drag.trail.push([event.timeStamp, event.clientX]);
    while (drag.trail.length > 2 && event.timeStamp - drag.trail[0][0] > 90) drag.trail.shift();
    const [from, x] = drag.trail[0];
    wheel.speed = -(event.clientX - x) / perCart() / Math.max(0.008, (event.timeStamp - from) / 1000);
  });
  const release = (event, cancelled) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const held = drag;
    drag = null;
    delete stage.dataset.dragging;
    if (held.moved) {
      const last = held.trail.at(-1)[0];
      // Held still before letting go, so there is no throw in it.
      if (cancelled || event.timeStamp - last > 70) wheel.speed = 0;
      // A light flick is still meant to go somewhere, even if the notch would win.
      const began = Math.round(held.turn);
      const swipe = Math.abs(wheel.speed) * perCart() / 1000;
      if (swipe > LIGHT_FLICK && Math.sign(wheel.turn - held.turn) === Math.sign(wheel.speed) && landing(wheel) === began) {
        wheel.target = began + Math.sign(wheel.speed);
      }
      return;
    }
    wheel.target = Math.round(wheel.turn);
    if (cancelled) return;
    const cart = carts.get(held.on);
    if (!cart) {
      if (held.still) onDismiss();
    } else if (held.on !== front) show(held.on);
    else if (held.still && flight.at > 0.9) onAct();
  };
  on(stage, "pointerup", (event) => release(event, false));
  // A finger is captured by what it lands on first. Losing that is not letting go.
  on(stage, "lostpointercapture", (event) => event.target === stage && release(event, true));
  on(stage, "wheel", (event) => {
    event.preventDefault();
    if (!open || drag) return;
    const by = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (event.timeStamp - lastScroll > 200 || by * scrolled < 0) scrolled = 0;
    lastScroll = event.timeStamp;
    scrolled += by * (event.deltaMode ? 30 : 1);
    if (Math.abs(scrolled) < WHEEL_NOTCH) return;
    step(Math.sign(scrolled));
    // One click of a mouse wheel is one cartridge, however far it says it went.
    scrolled = 0;
  }, { passive: false });
  on(window, "pointermove", (event) => {
    if (event.pointerType === "touch") return;
    const box = stage.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    const inside = Math.abs(x) < 0.5 && Math.abs(y) < 0.5;
    tilt.toX = inside ? x : 0;
    tilt.toY = inside ? y : 0;
  }, { passive: true });
  on(document.documentElement, "pointerleave", () => {
    tilt.toX = 0;
    tilt.toY = 0;
  });
  const resized = new window.ResizeObserver(measure);
  resized.observe(stage);

  function dispose() {
    window.cancelAnimationFrame(request);
    listeners.abort();
    resized.disconnect();
    rolling.stop();
    slide.cancel();
    dock.style.transition = "";
    delete workspace.dataset.trayWait;
    delete stage.dataset.dragging;
    delete rig.dataset.inspecting;
  }

  measure();
  playSound("unseat", { at: rig });
  request = window.requestAnimationFrame(frame);
  return { nodes, sync, step, show, close, reopen, stamp, dispose };
}
