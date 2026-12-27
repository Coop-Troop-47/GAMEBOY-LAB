import { playAlong, playSound } from "./deskSounds";
import { mix, smooth } from "./numbers";
import { glideAside } from "./shelf";
import { faceSize, PERSPECTIVE } from "./solidCartridge";

const FLIGHT = 780;
// The last part of the flight is the drop onto the tray.
const HOVER = 0.76;
const BOUNCE = 640;
// The neighbours make room while it hovers and close up when it lands.
const MAKE_ROOM = 0.5;
const SETTLE = 460;
const REJECT = 660;

function air(at, duration, loudness) {
  return playAlong("air", Array.from({ length: 16 }, (_, i) => [Math.sin(i / 16 * Math.PI) ** 0.7, 4 + i / 3]), duration, { at, loudness });
}

function pose(x, y, size, turn, roll, tilt = 0) {
  return `translate3d(${x}px,${y}px,0) perspective(${PERSPECTIVE}px) scale3d(${size},${size},${size}) rotateZ(${roll}deg) rotateY(${turn}deg) rotateX(${tilt}deg)`;
}

// Carry the finished cartridge to its own place in the open tray. The tray is still
// sliding, so follow the empty spot. A duplicate finds its twin already there and
// bounces off it. `onDone` runs once it is down, however long the page took to get
// going. Returns a function that stops everything.
export function shelveCartridge(mount, id, { duplicate = false, onDone } = {}) {
  const drawer = document.querySelector("#library-drawer");
  const card = [...drawer.querySelectorAll("[data-library-id]")].find((node) => node.dataset.libraryId === id);
  const graphic = card?.querySelector(".tabletop-cartridge-graphic, .library-cartridge-graphic");
  const start = mount.getBoundingClientRect();
  const home = { x: start.left + start.width / 2, y: start.top + start.height / 2 };
  const sound = air(mount, FLIGHT, 0.4);
  mount.getAnimations().forEach((animation) => animation.cancel());
  let frame = 0;
  let began = 0;
  let landed = null;
  const surface = card?.closest(".tabletop-surface");
  let closeUp = null;
  let finished = false;
  if (graphic && !duplicate) {
    card.dataset.arriving = "";
    // Take on the colours it has in the tray, or they would change as it lands.
    const { fill } = window.getComputedStyle(graphic.querySelector(".cart-label-shadow"));
    mount.querySelector(".cart-label-shadow").animate({ fill }, { duration: FLIGHT * 0.8, fill: "forwards" });
  }
  playSound("lift", { at: mount });

  // The one in the tray takes over on contact. It carries on down at the speed it fell,
  // springs back, rocks once and lies still while its shadow closes up beneath it.
  function settle() {
    mount.style.visibility = "hidden";
    const { filter } = window.getComputedStyle(graphic);
    const shade = { duration: SETTLE * 0.35, easing: "ease-out" };
    const moves = [
      graphic.animate([
        { transform: "none", easing: "cubic-bezier(.33,.67,.67,1)" },
        { transform: "translateY(3%) scale(.935) rotate(-1.2deg)", offset: 0.16, easing: "ease-in-out" },
        { transform: "translateY(-.4%) scale(1.012) rotate(.6deg)", offset: 0.56, easing: "ease-in-out" },
        { transform: "none" },
      ], { duration: SETTLE }),
      graphic.querySelector(".cart-shadow").animate([{ opacity: 0 }, { opacity: 1 }], shade),
    ];
    if (filter !== "none") moves.push(graphic.animate([{ filter: filter.replace(/-?[\d.]+px/g, "0px") }, { filter }], shade));
    // Left alone they would start a frame late, and it would hang there for that frame.
    for (const move of moves) move.startTime = document.timeline.currentTime;
  }

  function land() {
    closeUp?.();
    if (!card.isConnected) return;
    delete card.dataset.arriving;
    playSound("drop", { at: card, note: duplicate ? 2 : 0 });
    if (!duplicate) return settle();
    graphic.animate([
      { transform: "none" },
      { transform: "translateY(9%) rotate(5deg) scale(.95)", offset: 0.2 },
      { transform: "translateY(-3%) rotate(-3deg) scale(1.02)", offset: 0.55 },
      { transform: "none" },
    ], { duration: 340, easing: "ease-out" });
  }

  function fly(now) {
    began ||= now;
    // Opening the tray scrolls it to the top, so bring the spot into view after that.
    if (now === began && card) {
      const results = card.closest(".library-results");
      const top = card.getBoundingClientRect().top - results.getBoundingClientRect().top;
      if (top < 0 || top + card.offsetHeight > results.clientHeight) results.scrollTop += top - (results.clientHeight - card.offsetHeight) / 2;
    }
    const t = Math.min(1, (now - began) / FLIGHT);
    if (surface && t > MAKE_ROOM) closeUp ??= glideAside(surface, card);
    if (!landed) {
      const spot = graphic?.getBoundingClientRect();
      const { a = 1, b = 0 } = graphic ? new window.DOMMatrix(window.getComputedStyle(card.querySelector(".cart-body") ?? card).transform) : {};
      const angle = Math.atan2(b, a) * 180 / Math.PI;
      // With nowhere to land, it leaves on the side the tray is on.
      const target = spot?.width
        ? { x: spot.left + spot.width / 2 - home.x, y: spot.top + spot.height / 2 - home.y, size: faceSize(graphic.clientWidth / start.width, mount) }
        : { x: -home.x - start.width, y: 0, size: 0.4 };
      const p = smooth(t / HOVER);
      const fall = Math.max(0, (t - HOVER) / (1 - HOVER)) ** 2;
      const lift = 1 - fall;
      const bank = Math.sin(p * Math.PI);
      mount.style.transform = pose(
        target.x * p,
        target.y * p - bank * start.height * 0.12 - p * lift * target.size * start.height * 0.16,
        mix(1, target.size * mix(1, 1.24, lift), p),
        bank * -38, angle * p + bank * -7, bank * 10,
      );
      if (t === 1 && spot?.width) {
        land();
        landed = { ...target, angle, now };
      }
    } else if (duplicate) {
      const u = (now - landed.now) / BOUNCE;
      const rise = window.innerHeight * 0.34;
      mount.style.transform = pose(
        landed.x + u * start.width * 0.9, landed.y - rise * 4 * u * (0.42 - u) * 2.2,
        landed.size * (1 + u * 0.5), u * 300, landed.angle + u * 130, u * 80,
      );
    }
    const bounced = landed ? now - landed.now > BOUNCE : true;
    if (t === 1 && !finished && (!duplicate || bounced)) {
      finished = true;
      onDone?.();
    }
    if (t < 1 || (duplicate && landed)) frame = window.requestAnimationFrame(fly);
  }
  frame = window.requestAnimationFrame(fly);
  return () => {
    window.cancelAnimationFrame(frame);
    sound();
    // Once it has landed they are already on their way back.
    if (!landed) closeUp?.();
    if (card) delete card.dataset.arriving;
  };
}

// Thrown out, end over end, past the bottom of the page.
export function throwOut(mount, delay) {
  const { height, top } = mount.getBoundingClientRect();
  const below = window.innerHeight - top + height * 0.4;
  const flight = mount.animate([
    { transform: pose(0, 0, 1, 0, 0), easing: "cubic-bezier(.2,.7,.5,1)" },
    { transform: pose(height * 0.05, height * -0.12, 1.08, 14, 5, -16), offset: 0.24, easing: "cubic-bezier(.5,0,.85,.6)" },
    { transform: pose(height * 0.34, below, 1.3, 70, 64, -190) },
  ], { delay, duration: REJECT, fill: "both" });
  const sounds = [playSound("eject", { at: mount, delay }), playSound("drop", { at: mount, delay: delay + REJECT + 120, note: -5, loudness: 0.5 })];
  return () => {
    flight.cancel();
    sounds.forEach((stop) => stop());
  };
}
