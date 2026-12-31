import { PERSPECTIVE, cartIn, facing, openCarts, shedCart } from "./carts";
import { lensOf } from "./camera";
import { move, recede, size, squareOn, times, turnX, turnY, turnZ } from "./matrix";
import { DEPTH, WIDTH } from "../models/cartridge";
import { sizeTo } from "./stage";

// The save ring's cartridges, on one canvas over the whole ring. saveRing.js says where
// each one is. They all share the same solid parts, and only their backs differ.
// The new one is easier to see from far away.
const NEW_HAZE = .4;
const FAR = .2;
// How long a save takes to be stamped on.
const STAMPING = 430;
// Its shade, flat on the desk and seen from the same height as the ring.
const SHADE = { box: [-460, -38, 920, 76], markup: '<path fill="#15172230" d="M-460 -13H-331V-38H331V-13H460V13H331V38H-331V13H-460Z"/>' };

export function createRingView(host, look) {
  const carts = openCarts(host, "ring-view");
  const { stage, canvas } = carts;
  const backs = new Map();
  let layout = null, dressed = null, shade = null, density = 1, paper = [], warming = 0;
  const last = { list: [], isGone: false };
  if (stage) host.prepend(canvas);

  const paint = (back) => {
    const since = window.performance.now() - back.stampedAt;
    back.print = carts.saveOn(look, { ...back.save, since }, dressed.scale, back.print);
    if (since > STAMPING) back.stampedAt = -Infinity;
    back.isDue = false;
  };
  // What isn't in view yet is painted a piece at a time while the ring moves.
  function warm() {
    warming ||= window.requestAnimationFrame(() => {
      warming = 0;
      const due = [...backs.values()].find((back) => back.isDue);
      if (stage.warm(dressed.parts)) warm();
      else if (due) {
        paint(due);
        warm();
      } else if (stage.warm(dressed.blank)) warm();
    });
  }
  function dress(scale) {
    strip();
    const [parts, blank] = [false, true].map((isBlank) => carts.dress(look, scale, { sheen: true, blank: isBlank }));
    dressed = { scale, parts, blank };
    shade = carts.card(SHADE, scale);
    paper = carts.colour("var(--paper)");
    for (const back of backs.values()) back.isDue = true;
    warm();
  }
  function strip() {
    if (!dressed) return;
    for (const items of [dressed.parts, dressed.blank]) shedCart(stage, items);
    stage.discard(shade.texture);
  }

  function draw(list) {
    last.list = list;
    if (!stage || !layout) return;
    const { width, middle, size: across } = layout;
    const [w, h] = [canvas.clientWidth, canvas.clientHeight].map((n) => Math.round(n * density));
    sizeTo(canvas, w, h);
    const eye = times(lensOf(density, [0, 0], w, h), move(width / 2, middle), recede(PERSPECTIVE));
    const inward = cartIn(across), line = carts.line;
    const near = [...list].sort((a, b) => a.pose.z - b.pose.z);
    const models = near.filter(({ hidden }) => !hidden).map(({ id, pose, plain, haze }) => {
      const back = backs.get(id), isNew = !back.save.model;
      if ((back.isDue && !plain) || back.stampedAt > 0) paint(back);
      const { x, y, z, yaw, pitch, roll, scale } = pose;
      // Too far off for the parts on its board to stand up, or for the board's own lines.
      const isFar = haze > FAR;
      const own = (item) => {
        if (isFar && item.part.layer === "inside") return { ...item, ink: 0, hidden: item.part.id !== "board" };
        if (item.part.id !== "shell") return item;
        const others = item.prints.filter(({ way }) => way[2] >= 0);
        return { ...item, prints: plain ? dressed.parts.find(({ part }) => part.id === "shell").prints : [...others, back.print] };
      };
      return {
        parts: (isNew ? dressed.blank : dressed.parts).map(own), line,
        view: times(eye, move(x, y, z), squareOn(facing(yaw, pitch), across * scale / WIDTH * DEPTH / 2, PERSPECTIVE - z, [x, y]), turnZ(roll), turnX(pitch), turnY(yaw), size(scale, scale, scale), inward),
        ink: carts.ink(across * density) * scale * PERSPECTIVE / (PERSPECTIVE - z),
        air: [...paper.slice(0, 3), haze * (isNew ? NEW_HAZE : 1)],
      };
    });
    const shades = near.filter(({ hidden, ground }) => !hidden && ground.scale > .02).map(({ pose, ground }) => {
      // Behind its own cartridge, and where it would be if it were flat.
      const z = pose.z - across * .6, back = (PERSPECTIVE - z) / PERSPECTIVE;
      return { ...shade, view: times(eye, move(ground.x * back, ground.y * back, z), size(ground.scale * back * across / 1000)) };
    });
    stage.draw(models, shades);
  }

  return {
    draw,
    fit(next) {
      layout = next;
      density = window.devicePixelRatio || 1;
      const scale = layout.size * density / WIDTH;
      if (stage && dressed?.scale !== scale) dress(scale);
      if (last.list.length) draw(last.list);
    },
    // What a cartridge's back says. One that is saved while it is out gets stamped.
    set(id, save) {
      const back = backs.get(id) ?? { stampedAt: -Infinity };
      const isSaved = backs.has(id) && save.stamp !== back.save.stamp;
      if (backs.has(id) && !isSaved && save.picture === back.save.picture) return;
      Object.assign(back, { save, stampedAt: isSaved ? window.performance.now() : -Infinity });
      backs.set(id, back);
      back.isDue = true;
      if (dressed) warm();
      const seen = () => { if (backs.get(id)?.save === save && dressed && !last.isGone) { paint(back); draw(last.list); } };
      const waiting = carts.load(save.picture);
      if (waiting) waiting.then(seen);
    },
    drop(id) {
      const back = backs.get(id);
      if (back?.print) stage.discard(back.print.texture);
      backs.delete(id);
    },
    remove() {
      last.isGone = true;
      window.cancelAnimationFrame(warming);
      carts.remove();
    },
  };
}
