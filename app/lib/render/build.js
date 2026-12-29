import { PERSPECTIVE, cartIn, openCarts } from "./carts";
import { lensOf } from "./camera";
import { inverse, move, recede, squareOn, times, turnY } from "./matrix";
import { DEPTH, WIDTH } from "../models/cartridge";

// A cartridge being put together, labelled and shelved, drawn over the page. The scene's
// own elements hold the moves, as the arms and the label press follow them too, and this
// reads where each one is.
const FACING = turnY(180);
const matrixOf = (style) => [...new window.DOMMatrix(style.transform).toFloat64Array()];

export function createBuildView(scrim, look, { hasBattery } = {}) {
  const stageNode = scrim.querySelector(".catalogue-stage"), machine = scrim.querySelector(".catalogue-machine");
  const [mount, tilt, board, lid, screw] = [".catalogue-mount", ".inspection-tilt", ".cart-board", ".cart-lid", ".loose-screw"]
    .map((name) => scrim.querySelector(name));
  const plates = scrim.querySelector(".label-plates");
  const carts = openCarts(scrim, "catalogue-view");
  const { stage, canvas } = carts;
  if (!stage) {
    carts.remove();
    return null;
  }
  scrim.insertBefore(canvas, stageNode);
  const width = machine.clientWidth, density = window.devicePixelRatio || 1;
  const pixels = width * density / WIDTH;
  const inward = cartIn(width);
  let worn = look, whole = [], pieces = [], frame = 0, timer = 0, isGone = false, change = null, gone = 0;

  function wear() {
    whole.forEach(stage.strip);
    whole = carts.dress(worn, pixels, { sheen: true });
  }
  wear();
  if (board) pieces = carts.dress({ ...look, artwork: "" }, pixels, { open: true, cell: hasBattery });

  // Each loose part's place, from its own at rest.
  const about = (y) => (matrix) => times(move(0, y), matrix, inverse(FACING), move(0, -y));
  const poses = new Map();
  if (board) {
    poses.set("board", [board, about(0)]);
    poses.set("shell-back", [lid, about(0)]);
    const post = screw.offsetTop + screw.offsetHeight / 2 - machine.clientHeight / 2, seat = DEPTH / 2 * width / WIDTH + 1;
    poses.set("screw", [screw, (matrix) => times(move(0, post), matrix, move(0, 0, -seat), inverse(FACING), move(0, -post))]);
  }

  function draw(now) {
    const [w, h] = [Math.round(canvas.clientWidth * density), Math.round(canvas.clientHeight * density)];
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    const style = window.getComputedStyle(mount);
    if (style.visibility === "hidden") return stage.draw([]);
    const box = machine.getBoundingClientRect(), own = matrixOf(style);
    const isOpen = "open" in tilt.dataset, isLoose = "unscrewed" in tilt.dataset;
    // It is moved, seen in perspective, then turned.
    const eye = times(move(own[12], own[13]), recede(PERSPECTIVE));
    const page = times(lensOf(density, [0, 0], w, h), move(box.left + box.width / 2, box.top + box.height / 2), eye);
    const turned = times(inverse(eye), own, matrixOf(window.getComputedStyle(tilt)));
    const grown = Math.hypot(...turned.slice(8, 11)) || 1, way = turned[10] / grown, face = DEPTH / 2 * width / WIDTH;
    if (change) {
      const t = Math.min(1, (now - change.start) / change.duration);
      const shade = whole.find(({ part }) => part.id === "label-shade");
      shade.colour = change.from.map((n, i) => n + (change.to[i] - n) * t);
      gone = t;
    }
    // Over the press's own plates, the page draws the glint.
    whole.find(({ part }) => part.id === "label").prints.at(-1).fade = plates.hidden ? 1 - gone : 0;
    const ink = carts.ink(width * density) * Math.hypot(own[0], own[1], own[2]);
    const model = (parts, group) => {
      const [node, seat] = poses.get(group) ?? [];
      const at = node && window.getComputedStyle(node);
      if (at?.visibility === "hidden") return null;
      const place = at ? seat(matrixOf(at)) : move();
      return { parts, ink, line: carts.line, view: times(page, squareOn(way ** 2, (face + place[14] * way) * grown, PERSPECTIVE), turned, place, inward) };
    };
    const loose = (group) => model(pieces.filter(({ part }) => part.group === group), group);
    const isScrew = ({ part }) => part.group === "screw";
    stage.draw((isOpen ? ["shell-front", "board", "shell-back", "screw"].map(loose)
      : [model(isLoose ? whole.filter((item) => !isScrew(item)) : whole), isLoose && loose("screw")]).filter(Boolean));
  }

  // Last in every frame, once everything it reads has moved.
  const next = () => { frame = window.requestAnimationFrame(tick); };
  function tick(now) {
    draw(now);
    timer = window.setTimeout(next, 0);
  }
  draw(window.performance.now());
  next();

  return {
    // The label under the press, once there is a picture to print on it.
    label(artwork) {
      const print = () => {
        if (isGone || worn.artwork === artwork) return;
        worn = { ...worn, artwork };
        wear();
      };
      const waiting = carts.load(artwork);
      if (waiting) waiting.then(print);
      else print();
    },
    // It takes on the colours it has in the tray, where it has no glint.
    dull(colour, duration) {
      const shade = whole.find(({ part }) => part.id === "label-shade");
      change = { from: shade.colour, to: carts.colour(colour), start: window.performance.now(), duration };
    },
    remove() {
      isGone = true;
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
      carts.remove();
    },
  };
}
