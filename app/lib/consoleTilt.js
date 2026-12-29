import { solidOn } from "./render/console";
import { turnSolid } from "./render/turn";
import { isActiveMotion } from "./timeline";

// The furthest the case turns, in degrees: side to side, and up or down.
const FURTHEST = [38, 20];
// How far the pointer moves, against the size of the case, for about two thirds of that.
const REACH = [.55, .5];
// A click wanders a little.
const SLACK = 4;
// How closely the case follows the hand, how calmly it goes home, and how it gets there
// when something is waiting for it. Each is a spring that never overshoots.
const FOLLOW = 22;
const HOME = 6.5;
const HURRY = 13;
// Under these it has stopped, in degrees and degrees a second.
const STILL = .04;
const RESTING = .6;
const CONTROLS = "button, a, input, summary, .dpad";

let tilt = null;

// For anything about to move the console. A tilted one is let go, and this settles once
// it lies square on again. With nothing to wait for there is no promise.
export function whenLevel() {
  if (!tilt) return null;
  tilt.release(HURRY);
  return tilt.level;
}

// A spring that arrives without passing its target, after `seconds` more.
function follow({ at, speed }, to, pull, seconds) {
  const away = at - to, push = (speed + pull * away) * seconds, left = Math.exp(-pull * seconds);
  return { at: to + (away + push) * left, speed: (speed - pull * push) * left };
}

function pickUp(rig, handheld, level) {
  const shell = turnSolid(solidOn(handheld), rig, level);
  const { width, height } = shell.box;
  const page = new window.AbortController();
  let axes = FURTHEST.map(() => ({ at: 0, speed: 0 })), target = [0, 0], pull = HOME, hand = null;
  let last = window.performance.now(), settled;

  const self = {
    level: new Promise((resolve) => { settled = resolve; }),
    // Taken hold of where it is, which may be on its way home.
    hold({ pointerId, clientX, clientY }) {
      if (hand || pull === HURRY) return;
      hand = { pointerId, x: clientX, y: clientY, from: axes.map(({ at }, i) => Math.atanh(at / FURTHEST[i])) };
      pull = FOLLOW;
      handheld.setPointerCapture(pointerId);
      rig.dataset.held = "true";
    },
    release(next = HOME) {
      if (hand || next === HURRY) pull = next;
      target = [0, 0];
      delete rig.dataset.held;
      const id = hand?.pointerId;
      hand = null;
      if (handheld.hasPointerCapture(id)) handheld.releasePointerCapture(id);
    },
    stop() {
      self.release();
      window.cancelAnimationFrame(frame);
      page.abort();
      tilt = null;
      shell.remove();
      settled();
    },
  };
  function move({ pointerId, clientX, clientY }) {
    if (pointerId !== hand?.pointerId) return;
    // It gives less the further it goes.
    target = [(clientX - hand.x) / width / REACH[0], (clientY - hand.y) / height / REACH[1]]
      .map((far, i) => FURTHEST[i] * Math.tanh(hand.from[i] + far));
  }
  function tick(now) {
    const seconds = Math.min(250, Math.max(0, now - last)) / 1000;
    last = now;
    axes = axes.map((axis, i) => follow(axis, target[i], pull, seconds));
    if (!hand && axes.every(({ at, speed }) => Math.abs(at) < STILL && Math.abs(speed) < RESTING)) return self.stop();
    shell.pose({ angle: axes[0].at, pitch: -axes[1].at });
    frame = window.requestAnimationFrame(tick);
  }
  const options = { signal: page.signal };
  handheld.addEventListener("pointermove", move, options);
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    handheld.addEventListener(name, ({ pointerId }) => { if (pointerId === hand?.pointerId) self.release(); }, options);
  }
  window.addEventListener("blur", () => self.release(), options);
  let frame = window.requestAnimationFrame(tick);
  return self;
}

// Lets a mouse take hold of the case and turn it about. `ready` says whether nothing else
// is moving the console, and `level` how far round its volume wheel is.
export function tiltable(rig, { ready, level }) {
  const page = new window.AbortController();
  const options = { signal: page.signal };
  let grip = null;
  rig.addEventListener("pointerdown", (event) => {
    const handheld = event.target.closest(".handheld");
    grip = null;
    if (event.pointerType !== "mouse" || event.button !== 0 || !handheld || event.target.closest(CONTROLS)) return;
    grip = { handheld, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  }, options);
  window.addEventListener("pointermove", (event) => {
    if (event.pointerId !== grip?.pointerId) return;
    if (!(event.buttons & 1)) {
      grip = null;
      return;
    }
    if (Math.hypot(event.clientX - grip.x, event.clientY - grip.y) < SLACK || !ready()) return;
    // A cartridge still sinking back from under the pointer has to arrive first.
    if (rig.querySelector(".game-cartridge")?.getAnimations({ subtree: true }).some(isActiveMotion)) return;
    if (!solidOn(grip.handheld)?.place()) return;
    tilt ??= pickUp(rig, grip.handheld, level());
    tilt.hold(event);
    grip = null;
  }, options);
  return () => {
    page.abort();
    tilt?.stop();
  };
}
