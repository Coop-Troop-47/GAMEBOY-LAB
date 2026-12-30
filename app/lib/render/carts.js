import { backArt, flatCartridge, labelBox, saveArt } from "../cartArt";
import { toneOf } from "../cartPlastic";
import { shellPath } from "../cartShell";
import { DEPTH, HEIGHT, WIDTH, backFace, cartridgeModel, classOf } from "../models/cartridge";
import { colourOf, isLoaded, loadPicture, paintArt } from "./art";
import { lensOf } from "./camera";
import { INK } from "./ink";
import { move, recede, size, squareOn, times, turnY } from "./matrix";
import { createStage } from "./stage";

// Solid cartridges away from the console: lying in its slot, in the save ring and being
// put together. A cartridge's line is as heavy as in its flat drawing.
const LINE = 2;
export const PERSPECTIVE = 1200;

// From a cartridge's own units to a box `width` wide about its middle.
export const cartIn = (width) => times(size(width / WIDTH, width / WIDTH, width / WIDTH), move(-WIDTH / 2, -HEIGHT / 2, DEPTH / 2));

// How square on it is, turned this far round and tipped this far over. A quarter of the way
// to its side it has all of its perspective back.
export const facing = (yaw, pitch = 0) => (Math.cos(yaw * Math.PI / 180) * Math.cos(pitch * Math.PI / 180)) ** 40;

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
// to one of its units. `home` is where the colours come from.
export function wearCart(stage, home, look, scale, { sheen = false, ...options } = {}) {
  const at = document.createElement("span");
  at.className = classOf(look.kind);
  at.dataset.plastic = toneOf(look.plastic);
  home.append(at);
  const items = cartridgeModel({ ...look, ...options }).map((part) => stage.dress(part, at, scale, [0, 0]));
  const label = items.find(({ part }) => part.id === "label");
  if (sheen) label.prints.push(Object.assign(stage.print(sheenOn(look.plastic), at, scale), { sheen: true }));
  at.remove();
  return items;
}

// A stage for cartridges, whose canvas goes into `host`. Colours come from there too.
export function openCarts(host, className) {
  const canvas = document.createElement("canvas");
  canvas.className = className;
  canvas.setAttribute("aria-hidden", "true");
  const stage = createStage(canvas);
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
      stage?.remove();
    },
  };
}

// The cartridge in the slot, as the page shows it: a small canvas inside the element that
// moves it, painted again only when the cartridge changes, or turns over. Label to the
// player is 0 and turned away is 180.
const MARGIN = .16;
const worn = new WeakMap();
let bench = null;
const pictureIn = (node) => node.querySelector(".cart-view");

// Device pixels to one of the element's own.
function scaleOf(node) {
  const rig = node.closest(".device-rig, .console-transition-shell") ?? node;
  return rig.getBoundingClientRect().width / (rig.offsetWidth || 1) * (window.devicePixelRatio || 1);
}

function paint(node) {
  const { look, angle } = worn.get(node);
  const scale = scaleOf(node), pixels = scale * node.clientWidth, k = pixels / WIDTH;
  if (!k) return;
  bench ??= openCarts(document.querySelector(".app-shell"), "");
  const tall = k * HEIGHT, room = Math.ceil(pixels * MARGIN);
  const [w, h] = [Math.ceil(pixels) + room * 2, Math.ceil(tall) + room * 2];
  const sheet = pictureIn(node);
  if (sheet.width !== w || sheet.height !== h) Object.assign(sheet, { width: w, height: h });
  Object.assign(sheet.style, { left: `${-room / pixels * 100}%`, top: `${-room / tall * 100}%`, width: `${w / pixels * 100}%`, height: `${h / tall * 100}%` });
  const ink = sheet.getContext("2d");
  ink.clearRect(0, 0, w, h);
  const { stage, canvas, line } = bench;
  if (!stage) return void ink.drawImage(bench.flat(look, angle, k), room, room);
  const key = [look.plastic, look.kind, look.artwork, isLoaded(look.artwork), k.toFixed(4)].join();
  if (bench.key !== key) {
    bench.items?.forEach(stage.strip);
    Object.assign(bench, { key, items: bench.dress(look, k) });
  }
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  // Turned either way, its face lies in the page at the size it is drawn.
  stage.draw([{
    parts: bench.items, ink: bench.ink(pixels), line,
    view: times(lensOf(1, [room, room], w, h), move(pixels / 2, tall / 2), recede(PERSPECTIVE * scale), move(0, 0, -DEPTH / 2 * k),
      squareOn(facing(angle), DEPTH / 2 * k, PERSPECTIVE * scale + DEPTH / 2 * k), turnY(angle), cartIn(pixels)),
  }]);
  ink.drawImage(canvas, 0, 0);
}

export const cartOn = (node) => node && worn.get(node)?.look;

// Shows `look` in `node`, turned to `angle`.
export function showCart(node, look, angle) {
  const view = { look, angle };
  worn.set(node, view);
  paint(node);
  loadPicture(look.artwork)?.then(() => { if (worn.get(node) === view && node.isConnected) paint(node); });
}
export function turnCart(node, angle) {
  if (!worn.has(node)) return;
  worn.get(node).angle = angle;
  paint(node);
}
// Paints it again if it has changed size.
export const fitCart = (node) => { if (worn.has(node)) paint(node); };

// A copy of the element shows the same cartridge.
export function copyCart(from, to) {
  if (!worn.has(from) || !to) return;
  worn.set(to, { ...worn.get(from) });
  const [a, b] = [pictureIn(from), pictureIn(to)];
  if (a.width && a.height) b.getContext("2d").drawImage(a, 0, 0);
}
