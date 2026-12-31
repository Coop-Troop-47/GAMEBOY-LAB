import { backArt, flatCartridge, labelBox, saveArt } from "../cartArt";
import { toneOf } from "../cartPlastic";
import { shellPath } from "../cartShell";
import { DEPTH, HEIGHT, WIDTH, backFace, cartridgeModel, classOf, seated } from "../models/cartridge";
import { colourOf, isLoaded, loadPicture, onOnePalette, paintArt } from "./art";
import { DISTANCE, EYE, lensOf, restingAt } from "./camera";
import { INK } from "./ink";
import { move, recede, size, times, turnY } from "./matrix";
import { solidOnce } from "./solids";
import { returnStage, sizeTo, takeStage } from "./stage";

// Solid cartridges away from the console: lying in its slot, in the save ring and being
// put together. A cartridge's line is as heavy as in its flat drawing.
const LINE = 2;
export const PERSPECTIVE = 1200;

// From a cartridge's own units to a box `width` wide about its middle.
export const cartIn = (width) => times(size(width / WIDTH, width / WIDTH, width / WIDTH), move(-WIDTH / 2, -HEIGHT / 2, DEPTH / 2));

const SHEEN = `<linearGradient id="sheen" gradientUnits="userSpaceOnUse" x1="28" y1="292" x2="544" y2="532">
  <stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".45" stop-color="#fff" stop-opacity=".2"/>
  <stop offset=".46" stop-color="#fff" stop-opacity="0"/><stop offset=".51" stop-color="#fff" stop-opacity="0"/>
  <stop offset=".511" stop-color="#fff" stop-opacity=".067"/><stop offset=".57" stop-color="#fff" stop-opacity=".067"/>
  <stop offset=".571" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
function sheenOn(plastic) {
  const { x, y, width, height, round } = labelBox(plastic);
  return { face: "front", box: [x, y, width, height], markup: `${SHEEN}<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${round}" fill="url(#sheen)"/>` };
}

// A cartridge's parts, dressed for `stage` in the page's colours. `scale` is device pixels
// to one of its units. `home` is where the colours come from. Its art waits until it shows.
export function wearCart(stage, home, look, scale, { sheen = false, ...options } = {}) {
  const at = document.createElement("span");
  at.className = classOf(look.kind);
  at.dataset.plastic = toneOf(look.plastic);
  home.append(at);
  const model = cartridgeModel({ ...look, ...options }).map((part) => solidOnce(part, `cartridge ${JSON.stringify([part.plate, part.lathe, part.mesh, part.ink])}`));
  const items = onOnePalette(() => model.map((part) => stage.dress(part, at, scale, [0, 0], true)));
  const label = items.find(({ part }) => part.id === "label");
  if (sheen) label.prints.push(Object.assign(stage.later(sheenOn(look.plastic), at, scale), { sheen: true }));
  items.home = at;
  return items;
}
export function shedCart(stage, items) {
  items.forEach(stage.strip);
  items.home.remove();
}

// A stage for cartridges, whose canvas goes into `host`. Colours come from there too.
export function openCarts(host, className) {
  const { canvas, stage } = takeStage();
  canvas.className = className;
  const home = document.createElement("span");
  home.className = "solid-home";
  home.setAttribute("aria-hidden", "true");
  host.append(home);
  const wearing = (look) => {
    home.className = `solid-home ${classOf(look.kind)}`;
    home.dataset.plastic = toneOf(look.plastic);
    return home;
  };
  return {
    canvas, stage,
    // Waits only for a picture that hasn't been seen before.
    load: loadPicture,
    // Something flat, on its own.
    card: ({ box, markup }, scale) => {
      const { canvas: sheet, area } = paintArt(home, markup, box, scale);
      return { texture: stage.picture(sheet), area };
    },
    dress: (look, scale, options) => wearCart(stage, home, look, scale, options),
    // What a save shows on its back, painted again on the last one if there is one.
    saveOn: (look, save, scale, before) => stage.print(backFace(saveArt(look.plastic, save)), wearing(look), scale, [0, 0], before),
    // Without WebGL 2 it is only ever drawn flat, on one side or the other.
    flat: (look, angle, scale) => paintArt(wearing(look), Math.cos(angle * Math.PI / 180) > 0 ? flatCartridge(look)
      : `<path class="cart-shell" d="${shellPath(look.plastic, "back")}"/>${backArt(look.plastic)}`, [0, 0, WIDTH, HEIGHT], scale).canvas,
    colour: (value) => colourOf(home, value),
    line: colourOf(home, INK),
    ink: (pixels) => LINE * pixels / WIDTH,
    remove() {
      home.remove();
      canvas.remove();
      returnStage({ canvas, stage });
    },
  };
}

// The cartridge in the slot, as the page shows it: a small canvas inside the element that
// moves it, painted again only when the cartridge changes, or turns over. Label to the
// player is 0 and turned away is 180.
const MARGIN = .16;
const SETS = 3;
const worn = new WeakMap();
let bench = null;
const pictureIn = (node) => node.querySelector(".cart-view");

// Device pixels to one of the element's own.
function scaleOf(node) {
  const rig = node.closest(".device-rig, .console-transition-shell") ?? node;
  return rig.getBoundingClientRect().width / (rig.offsetWidth || 1) * (window.devicePixelRatio || 1);
}

// Where a console's cartridge shows on the page, in the console's units, and where it is seen
// from: how far below its top edge and how far off, against its own width there.
export function slotOf(model, { width, height }) {
  const { width: across, rise, deep } = seated(model, width > height), { scale, to } = restingAt(deep, { width, height });
  return { width: across * scale, top: to([0, -rise])[1], eye: (height * EYE + rise) / across, away: (DISTANCE + deep) / across };
}
function sightOf(node) {
  const size = node.closest(".console-wrap");
  if (!size) return null;
  const style = window.getComputedStyle(size), [width, height] = ["width", "height"].map((name) => parseFloat(style.getPropertyValue(`--shell-base-${name}`)));
  return slotOf(size.classList.contains("model-cgb") ? "cgb" : "dmg", { width, height });
}

function paint(node) {
  const seen = worn.get(node), { look, angle } = seen;
  const scale = scaleOf(node), pixels = scale * node.clientWidth, k = pixels / WIDTH;
  if (!k) return;
  bench ??= openCarts(document.querySelector(".app-shell"), "");
  const tall = k * HEIGHT, room = Math.ceil(pixels * MARGIN);
  const [w, h] = [Math.ceil(pixels) + room * 2, Math.ceil(tall) + room * 2];
  const sheet = pictureIn(node);
  const key = [look.plastic, look.kind, look.artwork, isLoaded(look.artwork), k.toFixed(4)].join();
  const shown = [key, angle, pixels, w, h].join();
  // It is asked for again whenever the console settles, and mostly nothing has changed.
  if (seen.sheet === sheet && seen.shown === shown) return;
  Object.assign(seen, { sheet, shown });
  sizeTo(sheet, w, h);
  Object.assign(sheet.style, { left: `${-room / pixels * 100}%`, top: `${-room / tall * 100}%`, width: `${w / pixels * 100}%`, height: `${h / tall * 100}%` });
  const ink = sheet.getContext("2d");
  ink.clearRect(0, 0, w, h);
  const { stage, canvas, line } = bench;
  if (!stage) return void ink.drawImage(bench.flat(look, angle, k), room, room);
  // The console and the big screen each show it at a size of their own.
  bench.sets ??= new Map();
  const items = bench.sets.get(key) ?? bench.dress(look, k);
  bench.sets.delete(key);
  bench.sets.set(key, items);
  if (bench.sets.size > SETS) {
    const [oldest] = bench.sets.keys();
    shedCart(stage, bench.sets.get(oldest));
    bench.sets.delete(oldest);
  }
  sizeTo(canvas, w, h);
  // Turned either way, its near face lies in the page at the size it is drawn, seen from
  // where the console is, so that it looks just as it does in the console's own drawing.
  const { eye, away } = seen.sight = sightOf(node) ?? seen.sight ?? { eye: HEIGHT / WIDTH / 2, away: PERSPECTIVE * scale / pixels };
  stage.draw([{
    parts: items, ink: bench.ink(pixels), line,
    view: times(lensOf(1, [room, room], w, h), move(pixels / 2, eye * pixels), recede(away * pixels), move(0, tall / 2 - eye * pixels, -DEPTH / 2 * k),
      turnY(angle), cartIn(pixels)),
  }]);
  ink.drawImage(canvas, 0, 0);
  if (stage.gl.isContextLost()) seen.shown = null;
}

export const cartOn = (node) => node && worn.get(node)?.look;

const due = new Set();
function settle(node) {
  if (due.delete(node)) paint(node);
}

// Shows `look` in `node`, turned to `angle`.
export function showCart(node, look, angle) {
  const { sheet, shown } = worn.get(node) ?? {}, view = { look, angle, sheet, shown };
  worn.set(node, view);
  node.dataset.yaw = angle;
  // It may be turned at once, so it is painted when whoever asked has finished.
  if (!due.has(node)) window.queueMicrotask(() => settle(node));
  due.add(node);
  loadPicture(look.artwork)?.then(() => { if (worn.get(node) === view && node.isConnected) paint(node); });
}
export function turnCart(node, angle) {
  if (!worn.has(node)) return;
  worn.get(node).angle = angle;
  node.dataset.yaw = angle;
  if (!due.has(node)) paint(node);
}
// Paints it again if it has changed size.
export const fitCart = (node) => { if (worn.has(node) && !due.has(node)) paint(node); };

// A copy of the element shows the same cartridge.
export function copyCart(from, to) {
  if (!worn.has(from) || !to) return;
  settle(from);
  worn.set(to, { ...worn.get(from) });
  const [a, b] = [pictureIn(from), pictureIn(to)];
  Object.assign(worn.get(to), { sheet: b });
  if (a.width && a.height) b.getContext("2d").drawImage(a, 0, 0);
}
