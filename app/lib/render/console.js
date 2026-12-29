import { casePath } from "../caseShape";
import { cgbParts } from "../models/cgb";
import { dmgParts } from "../models/dmg";
import { LIP, lensOf, likenessOf, poseOf, SHOULDER, slopeOf } from "./camera";
import { colourOf, onOnePalette } from "./art";
import { INK } from "./ink";
import { lean, move, size, times, turnX, turnY, turnZ } from "./matrix";
import { DEPTH, WIDTH, seated } from "../models/cartridge";
import { loopsOf } from "./outline";
import { solidOf } from "./solids";
import { createStage } from "./stage";
import { showStill } from "./still";
import { cartOn, fitCart, wearCart } from "./carts";
import { lcdOn } from "../lcdShader";
import { sharePaint } from "../shellPaint";

const MODELS = { dmg: dmgParts, cgb: cgbParts };

// Built once for each case, and kept. A shell changes colours and prints, not shapes. Each
// part is made solid when something first asks for it, as a closed case hides most of them.
const built = new Map(), shapes = new Map();
export function partsOf(model, form, shell) {
  const key = `${model} ${form} ${shell}`;
  if (!built.has(key)) {
    const parts = MODELS[model]({ form, shell });
    for (const part of parts) {
      // Some editions move a hole.
      const name = `${model} ${form} ${part.id} ${JSON.stringify(part.plate?.holes ?? "")}`;
      part.isBuilt = () => shapes.has(name);
      Object.defineProperty(part, "solid", { get() {
        if (!shapes.has(name)) shapes.set(name, solidOf(part));
        return shapes.get(name);
      } });
    }
    built.set(key, parts);
  }
  return built.get(key);
}

export const outlineOf = (model, form, shell) => partsOf(model, form, shell).find((part) => part.outline)?.outline ?? casePath(model);

// How deep the front half and the walls behind it are.
const SIDES = { dmg: 121, cgb: 59 }, SIDEWAYS = 78;
// Room round the case for its lip, wheels and ink, and for a turn in the air.
const ROOM = 24;
const AIR = 150;

// A button goes down quickly and comes back a little slower. The D-pad rocks.
const DOWN = 42;
const UP = { button: 85, dpad: 170 };
// A button in its hole is a little darker.
const DIM = 0.1;
const ease = (t) => 1 - (1 - t) ** 3;
// The D-pad springs past its rest and back.
const spring = (t) => t < 1 ? 1 - Math.exp(-5.9 * t) * Math.cos(12.2 * t) : 1;
const warm = (t) => t * t * (3 - 2 * t);
const LEAN = 5;
const DIRECTIONS = { up: [1, 0], down: [-1, 0], left: [0, -1], right: [0, 1] };

const views = new WeakMap();
export const solidOn = (handheld) => views.get(handheld);

// The part that shows the running game, which covers all of its face.
function areaOn(part) {
  const points = loopsOf(part.plate.path)[0];
  const [x, y] = ["x", "y"].map((axis) => points.map((p) => p[axis]));
  const [left, top] = [Math.min(...x), Math.min(...y)];
  return [left, top, Math.max(...x) - left, Math.max(...y) - top];
}

// How far a wheel, a switch or a port reaches past the case. The drawing seen square on
// has none of that, so they sit back until the console turns.
function tuckOf(item, [width, height]) {
  const { part, seat } = item;
  if (part.layer === "inside" || /^(case|lens)/.test(part.id) || part.group === "back" || part.id.startsWith("screw")) return null;
  const { shape } = item;
  let [left, right, top, bottom] = [0, 0, 0, 0];
  for (let i = 0; i < shape.points.length; i += 3) {
    const [x, y, z] = [shape.points[i], shape.points[i + 1], shape.points[i + 2]];
    const across = seat[0] * x + seat[4] * y + seat[8] * z + seat[12], down = seat[1] * x + seat[5] * y + seat[9] * z + seat[13];
    left = Math.min(left, across);
    right = Math.max(right, across - width);
    top = Math.min(top, down);
    bottom = Math.max(bottom, down - height);
  }
  // The underside shows a little, so whatever opens there sits right up behind the face.
  const past = [-left - right, bottom > .5 ? -bottom - LIP : -top];
  return Math.hypot(...past) > .5 && Math.hypot(...past) < height / 8 ? past.map((n) => n + 2 * Math.sign(n)) : null;
}

export const tuck = (item, much) => {
  if (item.tuck) item.pushed = move(item.tuck[0] * much, item.tuck[1] * much);
};

// What the living paint covers. See shellPaint.js.
const PAINTED = /^(case-|battery-door|door-latch|door-lip)/;

// The shine that crosses a new case as it lands: a wide band and a thin one.
const GLINT = { duration: 600, steps: 12 };
function paintGlint(width, height, scale) {
  const sheet = document.createElement("canvas");
  Object.assign(sheet, { width: Math.ceil(width * 3 * scale), height: Math.ceil(height * scale) });
  const ink = sheet.getContext("2d");
  const turn = 118 * Math.PI / 180, [x, y] = [Math.sin(turn), -Math.cos(turn)];
  const [cx, cy] = [sheet.width / 2, sheet.height / 2], reach = Math.abs(cx * x) + Math.abs(cy * y);
  const band = ink.createLinearGradient(cx - x * reach, cy - y * reach, cx + x * reach, cy + y * reach);
  for (const [from, to, colour] of [[0, .46, "#fff0"], [.46, .51, "#ffffffb8"], [.51, .525, "#fff0"], [.525, .54, "#ffffff8c"], [.54, 1, "#fff0"]]) {
    band.addColorStop(from, colour);
    band.addColorStop(to, colour);
  }
  ink.fillStyle = band;
  ink.fillRect(0, 0, sheet.width, sheet.height);
  return sheet;
}

// Shows the console `handheld` lays out as a solid one, on a canvas inside it. The
// page's own buttons stay where they are, unseen, and take the clicks and touches.
export function showConsole(handheld, { model, form }) {
  const canvas = document.createElement("canvas");
  canvas.className = "solid-console";
  canvas.setAttribute("aria-hidden", "true");
  const stage = createStage(canvas);
  const side = form === "wide" ? SIDEWAYS : SIDES[model];
  const rig = handheld.parentElement;
  const wrap = rig.parentElement;
  let home = document.createElement("span");
  home.className = "solid-home";
  home.setAttribute("aria-hidden", "true");
  handheld.append(canvas, home);
  if (!stage) return showStill(handheld, home, canvas, partsOf(model, form, handheld.dataset.shell));

  let cart = null, parts = [], place = null, dressedFor = "", pose = {}, turning = false, live = null, frame = 0, until = 0, lent = false, shine = null, warming = 0, heir = null;
  const held = new Set(), glow = { from: 0, to: 0, at: 0, start: 0, duration: 1 };
  const moves = new Map(), spins = new Map();

  // Its own size, which is lost while only the screen shows.
  const measured = [0, 0];
  function measure() {
    if (handheld.closest(".screen-only")) return null;
    const box = rig.getBoundingClientRect();
    const [width, height] = [handheld.offsetWidth, handheld.offsetHeight];
    if (!box.width || !width) return null;
    measured.splice(0, 2, width, height);
    const density = window.devicePixelRatio || 1;
    const scale = box.width / rig.offsetWidth;
    const px = scale * density, room = (turning ? AIR : ROOM) * px;
    const [x, y] = [box.left * density, box.top * density];
    const [left, top] = [Math.floor(x - room), Math.floor(y - room)];
    const across = Math.ceil(x + width * px + room) - left, down = Math.ceil(y + height * px + room) - top;
    const middle = wrap.getBoundingClientRect();
    return {
      width, height, px, across, down, origin: [x - left, y - top],
      // Its pixels are laid out as whole ones and then scaled, or the browser rounds its
      // box and blurs them.
      css: `translate(${(left - x) / px}px, ${(top - y) / px}px) scale(${1 / px})`,
      foot: (box.bottom - middle.top - middle.height / 2) / scale,
    };
  }

  const fitFor = (px, origin) => `${px} ${origin.map((n) => (n % 1).toFixed(2))}`;
  function dress({ px, origin } = place) {
    parts.forEach(stage.strip);
    parts = onOnePalette(() => partsOf(model, form, handheld.dataset.shell).map((part) => stage.dress(part, home, px, origin, true)));
    dressedFor = fitFor(px, origin);
    const poured = handheld.querySelector(":scope > .shell-paint canvas");
    if (poured) stage.paint(poured, ...measured);
    for (const item of parts) item.painted = Boolean(poured) && PAINTED.test(item.part.id);
    for (const item of parts) {
      item.pose = spins.get(item.part.id) ?? null;
      item.tuck = tuckOf(item, measured);
    }
    pressed(window.performance.now());
    live = null;
  }

  // Fit the canvas to the pixels it covers. Art is only painted again once the size
  // has settled, and is stretched until then.
  function fit(settled = true) {
    if (lent) return;
    const next = measure();
    if (!next) return;
    place = next;
    if (canvas.width !== place.across) canvas.width = place.across;
    if (canvas.height !== place.down) canvas.height = place.down;
    Object.assign(canvas.style, { width: `${place.across}px`, height: `${place.down}px`, transform: place.css });
    if (!parts.length || (settled && fitFor(place.px, place.origin) !== dressedFor)) dress();
    draw();
    if (!settled || turning) return;
    fitCart(rig.querySelector(".game-cartridge"));
    warmUp();
  }

  // The sides, the back and the insides are made while nothing else is going on.
  function warmUp() {
    window.clearTimeout(warming);
    warming = window.setTimeout(() => {
      if (turning || lent) return;
      // Asking for a shape makes it.
      const next = parts.find(({ part }) => !part.isBuilt());
      if (next ? next.shape : stage.warm(parts)) warmUp();
    }, 60);
  }

  // The cartridge in the slot turns with the console, its label out of the back, as one
  // more solid in the scene. Square on, it is exactly over its picture on the page.
  function seat(on) {
    if (cart) cart.items.forEach(stage.strip);
    cart = null;
    const node = rig.querySelector(".game-cartridge"), look = cartOn(node);
    if (!on || !look || !place) return;
    // Measured, because offsetTop and the others are rounded.
    const [box, desk] = [node, handheld].map((el) => el.getBoundingClientRect()), scale = desk.width / handheld.offsetWidth;
    const [x, y, wide] = [box.left - desk.left, box.top - desk.top, box.width].map((n) => n / scale);
    const at = seated(model, form === "wide"), k = wide / WIDTH, deep = at.behind - DEPTH * k / 2;
    cart = {
      items: wearCart(stage, home, look, place.px * k), ink: place.px * k * 2,
      // The case leans back to show its underside, and the cartridge doesn't.
      at: (tucked) => times(lean(tucked * slopeOf(side)), move(x + wide / 2, y, -deep), size(k, k, k), turnY(180), move(-WIDTH / 2, 0, DEPTH / 2)),
    };
  }

  function pressed(now) {
    let busy = false;
    for (const item of parts) {
      const { id, press } = item.part;
      const motion = moves.get(id);
      if (!motion) continue;
      const t = Math.min(1, (now - motion.start) / motion.duration);
      const along = id === "dpad" && motion.duration === UP.dpad ? spring(t) : ease(t);
      motion.at = motion.from.map((n, i) => n + (motion.to[i] - n) * along);
      if (t < 1) busy = true;
      if (id === "dpad") {
        const [x, y] = [handheld.querySelector(".dpad"), handheld].map((el) => el.getBoundingClientRect());
        const k = y.width / handheld.offsetWidth;
        const [cx, cy] = [(x.left + x.width / 2 - y.left) / k, (x.top + x.height / 2 - y.top) / k];
        item.pose = times(move(cx, cy, 0), turnX(motion.at[0] * LEAN), turnY(motion.at[1] * LEAN), move(-cx, -cy, 0));
      } else {
        const [px, py, pz] = press ?? [0, 0, -4];
        item.dim = DIM * motion.at[0];
        item.pose = move(px * motion.at[0], py * motion.at[0], pz * motion.at[0]);
      }
    }
    const lit = parts.find(({ part }) => part.lit);
    if (lit) {
      if (glow.start && now < glow.start + glow.duration) busy = true;
      const t = glow.start ? Math.max(0, Math.min(1, (now - glow.start) / glow.duration)) : 1;
      glow.at = glow.from + (glow.to - glow.from) * (glow.to ? warm(t) : ease(t));
      lit.colour = lit.off.map((n, i) => n + (lit.lit[i] - n) * glow.at);
      for (const item of parts) for (const print of item.prints) if (print.light) print.fade = print.light === "on" ? glow.at : 1 - glow.at;
    }
    if (shine) {
      const step = Math.floor((now - shine.start) / GLINT.duration * GLINT.steps);
      const body = parts.find(({ part }) => part.id === "case-front");
      const { width, height } = place;
      busy = step < GLINT.steps;
      body.shine = busy ? { texture: shine.texture, area: [-width + (step / GLINT.steps * .76 - .38) * width * 3, 0, width * 3, height] } : null;
      if (!busy) {
        stage.gl.deleteTexture(shine.texture);
        shine = null;
      }
    }
    return busy;
  }

  // How much everything is as in the drawing seen square on: all of it at 1. Tipping
  // the case opens its ends sooner, as they are square to the eye until then.
  function settle(tucked, pitch = 0) {
    const shut = tucked * Math.cos(Math.min(90, Math.abs(pitch) * 6) * Math.PI / 180);
    for (const item of parts) {
      tuck(item, shut);
      if (item.part.layer === "case") {
        item.lip = tucked ** 6;
        item.level = [SHOULDER - side, tucked ** 8];
      }
      // A lid over a hole in the underside closes as the console lies square on.
      if (item.part.lid) {
        const [x, y, z] = item.part.at;
        item.pose = times(move(x, y, z), size(shut, shut, shut), move(-x, -y, -z));
        item.hidden = shut < .01;
      }
    }
  }

  function draw() {
    if (lent || !place || !parts.length) return;
    const screen = parts.find((item) => item.part.live);
    const lcd = lcdOn(handheld.querySelector(".lcd-output"));
    if (turning && screen && lcd?.lastFrame) {
      // WebGL forgets its picture between tasks, so have it drawn again first.
      lcd.render();
      live = stage.picture(lcd.canvas, live);
      screen.live = { texture: live, area: areaOn(screen.part) };
    } else if (screen) screen.live = null;
    // Nothing inside shows through a solid case.
    const clear = parts.some(({ part, colour }) => part.id === "case-front" && colour[3] < 1);
    for (const item of parts) item.hidden = !clear && item.part.layer === "inside";
    const tucked = likenessOf(pose);
    settle(tucked, pose.pitch);
    const view = times(lensOf(place.px, place.origin, place.across, place.down), poseOf(pose, { ...place, side }));
    const line = colourOf(home, INK);
    const models = [{ parts, ink: place.px, line, view }];
    if (cart) models.unshift({ parts: cart.items, ink: cart.ink, line, view: times(view, cart.at(tucked)) });
    stage.draw(models);
  }

  function tick(now) {
    frame = 0;
    const busy = pressed(now);
    if (now < until) {
      const next = measure();
      if (next && (next.px !== place?.px || next.origin.some((n, i) => Math.abs(n - place.origin[i]) > 0.01))) fit(false);
      else if (busy) draw();
    } else if (until) {
      until = 0;
      fit();
    } else draw();
    if (busy || until) again();
  }
  const again = () => { frame ||= window.requestAnimationFrame(tick); };

  const fitted = ({ detail }) => { follow(detail); };
  function follow(duration = 300) {
    until = Math.max(until, window.performance.now() + duration);
    again();
  }
  const painted = ({ target }) => {
    if (!parts.length) return;
    stage.paint(target.querySelector(":scope > .shell-paint canvas"), ...measured);
    if (!turning) draw();
  };
  handheld.addEventListener("shellpaint", painted);
  const restored = () => { stage.restart(); parts = []; fit(); };
  canvas.addEventListener("webglcontextrestored", restored);
  handheld.addEventListener("lcdfit", fitted);
  function leave() {
    home.remove();
    canvas.remove();
    stage.remove();
  }
  const view = {
    handheld, canvas, model, side, fit, draw,
    place: () => place,
    part: (id) => partsOf(model, form, handheld.dataset.shell).find((part) => part.id === id),
    // Rolls a wheel about its own middle.
    spin(id, angle) {
      const item = parts.find(({ part }) => part.id === id);
      const [x, y, z = 0] = item.part.at;
      item.pose = times(move(x, y, z), turnZ(angle), move(-x, -y, -z));
      spins.set(id, item.pose);
    },
    wear() {
      if (place && !lent) dress();
      draw();
    },
    press(buttons) {
      const set = (id, to, duration) => {
        const last = moves.get(id);
        const from = last?.at ?? to.map(() => 0);
        if (last && last.to.every((n, i) => n === to[i])) return;
        moves.set(id, { from, to, at: from, start: window.performance.now(), duration });
      };
      for (const id of ["a", "b", "select", "start"]) {
        if (buttons.has(id) === held.has(id)) continue;
        if (buttons.has(id)) held.add(id);
        else held.delete(id);
        set(id, [buttons.has(id) ? 1 : 0], buttons.has(id) ? DOWN : UP.button);
      }
      const lean = [0, 0];
      for (const [name, way] of Object.entries(DIRECTIONS)) if (buttons.has(name)) way.forEach((n, i) => { lean[i] += n; });
      if (moves.has("dpad") || lean.some(Boolean)) set("dpad", lean, lean.some(Boolean) ? DOWN : UP.dpad);
      again();
    },
    // Shines the case, under the lens and buttons.
    glint() {
      const { width, height, px } = place;
      shine = { start: window.performance.now(), texture: stage.picture(paintGlint(width, height, Math.min(1, px))) };
      again();
    },
    // The light warms up, and dims as the last of the charge drains.
    light(on, delay = 0) {
      if (glow.to === Number(on)) return;
      Object.assign(glow, { from: glow.at, to: Number(on), start: window.performance.now() + delay, duration: on ? 650 : 900 });
      again();
    },
    // Lends the drawing to workshop.js, for a console of this size at `origin`.
    lend(px, origin) {
      measured.splice(0, 2, handheld.offsetWidth, handheld.offsetHeight);
      if (fitFor(px, origin) !== dressedFor) dress({ px, origin });
      lent = true;
      settle(1);
      handheld.dataset.lent = "true";
      canvas.removeAttribute("style");
      canvas.className = "workshop";
      document.body.append(canvas);
      return {
        stage, canvas, items: parts, home, line: colourOf(home, INK),
        giveBack() {
          lent = false;
          delete handheld.dataset.lent;
          if (views.get(handheld) !== view) {
            leave();
            return;
          }
          canvas.width = canvas.height = 1;
          canvas.className = "solid-console";
          handheld.append(canvas);
          fit();
        },
      };
    },
    // `turning` gives the canvas room for the whole move, and puts the live picture on
    // the screen, which can then turn with the rest.
    turn(on) {
      if (turning === on) return;
      turning = on;
      if (!on) pose = {};
      seat(on);
      fit(false);
    },
    pose(next) {
      pose = next;
      draw();
    },
    // Living paint goes on moving on `copy`, a copy of the console on its way out. Returns
    // what to call once that is gone.
    leaveOn(copy) {
      const paint = handheld.querySelector(":scope > .shell-paint canvas");
      if (paint) heir = { copy, paint };
      return () => {
        if (heir && !views.has(handheld)) stage.remove();
        heir = null;
      };
    },
    remove() {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(warming);
      canvas.removeEventListener("webglcontextrestored", restored);
      handheld.removeEventListener("lcdfit", fitted);
      handheld.removeEventListener("shellpaint", painted);
      views.delete(handheld);
      // A console held sideways makes way for an upright one while the arms still have it.
      if (lent) return;
      if (heir) {
        const { copy, paint } = heir;
        home.remove();
        home = copy.querySelector(".solid-home");
        copy.querySelector(".solid-console").replaceWith(canvas);
        sharePaint(paint, copy.querySelector(":scope > .shell-paint canvas"));
        copy.addEventListener("shellpaint", painted);
        return;
      }
      leave();
    },
  };
  views.set(handheld, view);
  return view;
}
