import { casePath } from "../caseShape";
import { cgbParts } from "../models/cgb";
import { dmgParts } from "../models/dmg";
import { lensOf, poseOf, restingAt } from "./camera";
import { colourOf, onOnePalette } from "./art";
import { INK } from "./ink";
import { move, size, times, turnX, turnY, turnZ } from "./matrix";
import { DEPTH, WIDTH, seated } from "../models/cartridge";
import { solidOnce } from "./solids";
import { readySpare, sizeTo, takeStage } from "./stage";
import { showStill } from "./still";
import { cartOn, fitCart, shedCart, wearCart } from "./carts";
import { sharePaint } from "../shellPaint";

const MODELS = { dmg: dmgParts, cgb: cgbParts };

// Built once for each case, and kept. A shell changes colours and prints, not shapes. Each
// part is made solid when something first asks for it, as a closed case hides most of them.
const built = new Map();
export function partsOf(model, form, shell) {
  const key = `${model} ${form} ${shell}`;
  if (!built.has(key)) {
    const parts = MODELS[model]({ form, shell });
    for (const part of parts) {
      // Some editions move a hole.
      solidOnce(part, `${model} ${form} ${part.id} ${JSON.stringify(part.plate?.holes ?? "")}`);
    }
    built.set(key, parts);
  }
  return built.get(key);
}

export const outlineOf = (model, form, shell) => partsOf(model, form, shell).find((part) => part.outline)?.outline ?? casePath(model);

// How deep the front half and the walls behind it are.
const SIDES = { dmg: 121, cgb: 59 }, SIDEWAYS = 88;
// Room round the case for its wheels and ink, and for a turn in the air.
const ROOM = 24;
const AIR = 150;
// How long to spend in one go on getting things ready, in milliseconds.
const CHORE = 3;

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

// The LCD lies this much in front of the screen that is there without it.
const OVER_GLASS = .3;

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
export function showConsole(handheld, { model, form, lit }) {
  const { canvas, stage } = takeStage();
  canvas.className = "solid-console";
  const side = form === "wide" ? SIDEWAYS : SIDES[model];
  const rig = handheld.parentElement;
  let home = document.createElement("span");
  home.className = "solid-home";
  home.setAttribute("aria-hidden", "true");
  handheld.append(canvas, home);
  if (!stage) return showStill(handheld, home, canvas, partsOf(model, form, handheld.dataset.shell));

  let cart = null, parts = [], place = null, dressedFor = "", pose = {}, turning = false, frame = 0, until = 0, lent = false, shine = null, warming = 0, heir = null, next = null, isUnderway = false;
  const held = new Set(), glow = { from: +lit, to: +lit, at: +lit, start: 0, duration: 1 };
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
    return {
      width, height, px, across, down, lcd: turning ? place?.lcd : lcdIn(box, scale), origin: [x - left, y - top],
      // Its pixels are laid out as whole ones and then scaled, or the browser rounds its
      // box and blurs them.
      css: `translate(${(left - x) / px}px, ${(top - y) / px}px) scale(${1 / px})`,
    };
  }

  // Where the LCD lies on the page, in the console's units, and how deep its glass is.
  function lcdIn(box, scale) {
    const frame = handheld.querySelector(".screen-frame"), at = frame?.getBoundingClientRect();
    if (!at?.width) return null;
    const { part } = parts.find((item) => item.part.live) ?? { part: partsOf(model, form, handheld.dataset.shell).find(({ live }) => live) };
    return {
      left: (at.left - box.left) / scale, top: (at.top - box.top) / scale, width: at.width / scale, height: at.height / scale,
      round: parseFloat(window.getComputedStyle(frame).borderTopLeftRadius) || 0, z: part.plate.z[1] + OVER_GLASS,
    };
  }

  const fitFor = (px, origin) => `${px} ${origin.map((n) => (n % 1).toFixed(2))}`;
  // Boards look the same in any shell, so their art goes from one to the next.
  const ofAnyShell = ({ art }) => art.className === "part-board";
  function outfit(shell, at, { px, origin }) {
    const items = onOnePalette(() => partsOf(model, form, shell).map((part) => stage.dress(part, at, px, origin, true)));
    if (fitFor(px, origin) !== dressedFor) return items;
    const worn = new Map(parts.map((item) => [item.part.id, item.prints]));
    for (const item of items) item.prints = item.prints.map((print) => {
      const same = ofAnyShell(print) && worn.get(item.part.id)?.find(({ art }) => art.face === print.art.face && art.markup === print.art.markup && `${art.box}` === `${print.art.box}`);
      if (same?.make) same.make = print.make;
      return same || print;
    });
    return items;
  }
  // All but what `others` go on wearing.
  function shed(items, others) {
    const kept = new Set(others.flatMap(({ prints }) => prints));
    for (const item of items) stage.strip({ prints: item.prints.filter((print) => !kept.has(print)) });
  }
  function dress({ px, origin } = place) {
    const last = parts;
    if (next?.parts && next.shell === handheld.dataset.shell && next.fit === fitFor(px, origin)) {
      home.replaceWith(next.home);
      ({ home, parts } = next);
      next.parts = null;
    } else parts = outfit(handheld.dataset.shell, home, { px, origin });
    dressedFor = fitFor(px, origin);
    shed(last, parts);
    forget();
    const poured = handheld.querySelector(":scope > .shell-paint canvas");
    if (poured) stage.paint(poured, ...measured, side);
    for (const item of parts) item.painted = Boolean(poured) && PAINTED.test(item.part.id);
    for (const item of parts) item.pose = spins.get(item.part.id) ?? null;
    pressed(window.performance.now());
  }

  // The shell it is turning to is dressed on a stand-in for the console, a little in each
  // frame, so that the swap takes no longer than any other.
  function forget() {
    if (next?.parts) shed(next.parts, parts);
    next?.stand.remove();
    next = null;
  }
  function chores() {
    const now = window.performance.now();
    // Each frame has its share, however slow they come, so that it is done in time.
    const share = next?.parts ? (now - next.last) / Math.max(1, next.due - now) : 0;
    let least = Math.ceil(share * (next?.parts ? stage.waitingIn(next.parts) : 0));
    if (next) next.last = now;
    const until = now + CHORE;
    const step = () => {
      if (cart && stage.warm(cart.items)) return true;
      if (!next) return false;
      if (next.parts) return stage.warm(next.parts);
      rig.append(next.stand);
      Object.assign(next, { fit: fitFor(place.px, place.origin), parts: outfit(next.shell, next.home, place) });
      return true;
    };
    while (step() && (least -= 1, least > 0 || window.performance.now() < until));
  }

  // Fit the canvas to the pixels it covers. Art is only painted again once the size
  // has settled, and is stretched until then.
  function fit(settled = true) {
    if (lent) return;
    const seen = measure();
    if (!seen) return;
    place = seen;
    sizeTo(canvas, place.across, place.down);
    Object.assign(canvas.style, { width: `${place.across}px`, height: `${place.down}px`, transform: place.css });
    if (!parts.length || (settled && fitFor(place.px, place.origin) !== dressedFor)) dress();
    draw();
    if (!settled || turning) return;
    fitCart(rig.querySelector(".game-cartridge"));
    warmUp();
  }

  // The sides, the back and the insides are made while nothing else is going on, and then
  // whatever the next moves need.
  function warmUp() {
    window.clearTimeout(warming);
    warming = window.setTimeout(() => {
      if (turning || lent) return;
      const until = window.performance.now() + CHORE;
      let isBusy = true;
      while (isBusy && window.performance.now() < until) isBusy = stage.warm(parts) || stage.prove() || readySpare();
      if (isBusy) warmUp();
    }, 60);
  }

  // The cartridge in the slot turns with the console, its label out of the back, as one
  // more solid in the scene. At rest it is exactly over its picture on the page.
  function seat(on) {
    if (cart) shedCart(stage, cart.items);
    cart = null;
    const node = rig.querySelector(".game-cartridge"), look = cartOn(node);
    if (!on || !look || !place) return;
    // Measured, because offsetTop and the others are rounded.
    const [box, desk] = [node, handheld].map((el) => el.getBoundingClientRect()), scale = desk.width / handheld.offsetWidth;
    const [x, y, wide] = [box.left - desk.left, box.top - desk.top, box.width].map((n) => n / scale);
    const { deep } = seated(model, form === "wide"), { scale: far, from } = restingAt(deep, place);
    const k = wide / far / WIDTH, [middle, top] = from([x + wide / 2, y]);
    cart = {
      items: wearCart(stage, home, look, place.px * k), ink: place.px * k * 2,
      at: times(move(middle, top, -deep - DEPTH * k / 2), size(k, k, k), turnY(180), move(-WIDTH / 2, 0, DEPTH / 2)),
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
        stage.discard(shine.texture);
        shine = null;
      }
    }
    return busy;
  }

  // The page's own LCD lies behind the canvas and shows through a hole, at rest as in any
  // other pose, so its pixels are never copied or drawn again. This puts it where the
  // console's glass is. At rest that is where it lies already.
  function showLcd() {
    if (!place.lcd) return null;
    const { left, top, width, height, round } = place.lcd, { scale, from } = restingAt(-place.lcd.z, place);
    const posed = poseOf(pose, { ...place, side });
    const frame = handheld.querySelector(".screen-frame");
    const [x, y] = from([0, 0]);
    const seen = times(posed, move(x, y, place.lcd.z), size(1 / scale));
    frame.style.transform = turning ? `matrix3d(${times(move(-left, -top), seen, move(left, top)).map((n) => n.toFixed(9)).join()})` : "";
    return { view: times(seen, move(left + width / 2, top + height / 2)), size: [width, height], round };
  }

  function draw() {
    if (lent || !place || !parts.length) return;
    // Nothing inside shows through a solid case.
    const clear = parts.some(({ part, colour }) => part.id === "case-front" && colour[3] < 1);
    for (const item of parts) item.hidden = !clear && item.part.layer === "inside";
    const lens = lensOf(place.px, place.origin, place.across, place.down), view = times(lens, poseOf(pose, { ...place, side }));
    const line = colourOf(home, INK), lcd = showLcd();
    const models = [{ parts, ink: place.px, line, view }];
    if (cart) models.unshift({ parts: cart.items, ink: cart.ink, line, view: times(view, cart.at) });
    stage.draw(models, [], lcd && { ...lcd, view: times(lens, lcd.view), isInside: true });
  }

  function tick(now) {
    frame = 0;
    const busy = pressed(now);
    if (now < until) {
      const seen = measure();
      if (seen && (seen.px !== place?.px || seen.origin.some((n, i) => Math.abs(n - place.origin[i]) > 0.01))) fit(false);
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
    stage.paint(target.querySelector(":scope > .shell-paint canvas"), ...measured, side);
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
    // `turning` gives the canvas room for the whole move, and the cartridge a place in it.
    turn(on) {
      if (turning === on) return;
      turning = on;
      isUnderway = false;
      if (!on) {
        pose = {};
        handheld.querySelector(".screen-frame").style.transform = "";
        forget();
      }
      seat(on);
      fit(false);
    },
    pose(at) {
      pose = at;
      draw();
      // The first frame of a turn has enough to do.
      if (isUnderway) chores();
      isUnderway = true;
    },
    // Says which shell it will wear, and in how many milliseconds.
    expect(shell, isClear, time) {
      forget();
      const stand = handheld.cloneNode(false), hanger = document.createElement("span");
      stand.dataset.shell = shell;
      stand.toggleAttribute("data-clear", isClear);
      stand.setAttribute("aria-hidden", "true");
      Object.assign(stand.style, { position: "absolute", visibility: "hidden", pointerEvents: "none" });
      hanger.className = "solid-home";
      stand.append(hanger);
      next = { shell, stand, home: hanger, parts: null, due: window.performance.now() + time };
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
      forget();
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
