import { FRAME, KNUCKLE, armPieces, solveArms } from "../robotArms";
import { valuesAt } from "../timeline";
import { paintArt } from "./art";
import { LIP, lensOf, restOf, SHOULDER } from "./camera";
import { tuck } from "./console";
import { move, recede, size, still, times, turnX, turnY, turnZ } from "./matrix";

// How wide the LCD's surround is, as a share of its picture. Element sizes like
// offsetWidth are whole numbers, which is too coarse for something this thin.
export function rimOf(frame) {
  const picture = frame.querySelector(".lcd-output").getBoundingClientRect().width;
  return (frame.getBoundingClientRect().width - picture) / 2 / picture;
}

// The console in pieces, with the arms among them. Everything is one scene, drawn on the
// console's own canvas while it covers the page. The live LCD stays on the page behind
// it, seen through a hole. consoleMoves.js gives each piece its steps and this draws them.
const OVER = new Set(["face", "lens", "dpad", "b", "a", "select", "start"]);
// How far a piece comes towards the player once it is out of its place, so that it
// passes over whatever it was in.
// The buttons fly over the open door.
const RISE = { face: 30, lens: 60, dpad: 380, b: 380, a: 380, select: 380, start: 380, "front-board": 45, "main-board": 45 };
// The rubber mats come off over the boards, one above another.
const MATS = 80;
const MAT = 12;
const LOOSE = 12;
// How near the player things are, in the console's units. The hands are over everything, and
// what they hold with is right behind it. The LCD rises out of the console over the parts.
export const HANDS = 700;
export const UNDER_LCD = 420;
const ALOFT = 560;
const RISING = 90;
// Moved this far, something has left its shadow.
const DESK = 40;
const DOOR = 1300;
const RESTING = { front: HANDS, back: HANDS };
const PLACE = { x: 0, y: 0, r: 0, s: 1, turn: 0, tip: 0 };
// What is inside the console, and its buttons, follow each jolt this many milliseconds
// late, and rattle this far at most: [when, units, degrees].
const RATTLE = { board: [38, 6, 1.2], button: [22, 1.6, .5] };
const rattleOf = (group) => (/^(mat-|ribbon)|-board$/.test(group) ? RATTLE.board : /^(dpad|a|b|select|start)$/.test(group) ? RATTLE.button : null);

// The front goes over its buttons, so it lifts clear of them as soon as it moves.
const SNUG = 2;

// `under` says how far whatever a piece lies on has come up, and it comes up as far.
function pieceOf(group, items, { width, height, bounds, scale, side }, { place = 0, under = () => 0, jolted = () => still() } = {}) {
  const x = [], y = [], z = [];
  for (const { shape, seat } of items) for (let i = 0; i < shape.points.length; i += 3) {
    const [px, py, pz] = [shape.points[i], shape.points[i + 1], shape.points[i + 2]];
    x.push(seat[0] * px + seat[4] * py + seat[8] * pz + seat[12]);
    y.push(seat[1] * px + seat[5] * py + seat[9] * pz + seat[13]);
    z.push(seat[2] * px + seat[6] * py + seat[10] * pz + seat[14]);
  }
  const edge = (list, pick) => list.reduce((a, b) => pick(a, b), list[0] ?? 0);
  const [left, right, top, bottom] = [edge(x, Math.min), edge(x, Math.max), edge(y, Math.min), edge(y, Math.max)];
  const [rear, front] = [edge(z, Math.min), edge(z, Math.max)];
  const root = items.find(({ part }) => part.root)?.part.root;
  // The big parts turn about the middle of the console, and small ones about their own.
  const rise = RISE[group] ?? (group.startsWith("mat-") ? MATS + MAT * place : 0);
  const whole = /^(face|lens|back|.*-board)$/.test(group);
  const pivot = root ?? (whole || !items.length ? [width / 2, height / 2, 0] : [(left + right) / 2, (top + bottom) / 2, (rear + front) / 2]);
  let steps = [], turns = null;
  const placeAt = (time) => ({ ...PLACE, ...(steps.length ? valuesAt(steps, time) : {}) });
  // How far it is out of its place: not at all, or up to 1.
  // Squashed as it lands, it is still in its place.
  const slack = group === "face" ? SNUG : LOOSE;
  const out = ({ x, y, s, turn }) => Math.min(1, Math.hypot(x, y) / slack + Math.max(0, s - 1) * 8 + Math.abs(turn) / 20);
  const turnedAt = (time) => (turns ? valuesAt(turns, time).turn : 0);
  // Whatever tumbles swings one side back, like an open door or a board turning over, so it
  // stands that much further forward.
  const half = whole ? [width / 2, height / 2] : [(right - left) / 2, (bottom - top) / 2];
  const swung = (angle, reach) => Math.abs(Math.sin(angle * Math.PI / 180)) * reach;
  const liftAt = (time) => {
    const at = placeAt(time);
    return out(at) * rise + under(time) + swung(at.turn, half[0]) + swung(turnedAt(time), half[0]) + swung(at.tip, half[1]);
  };
  // Its place among the others, at one moment.
  function matrix(time) {
    const at = placeAt(time);
    const [px, py, pz] = pivot;
    if (root) return times(move(px, py), turnZ(at.r), size(1, Math.max(1e-3, at.s)), move(-px, -py));
    const over = turnedAt(time), lift = liftAt(time);
    return times(
      jolted(time, 1 - out(at)), move(px + at.x, py + at.y + lift * LIP / side, pz + lift), turnZ(at.r), size(at.s, at.s, at.s),
      at.turn ? times(recede(DOOR), turnY(at.turn)) : still(), at.tip ? turnX(at.tip) : still(),
      turns ? times(move(0, 0, (rear + front) / 2 - pz), turnY(over), move(0, 0, pz - (rear + front) / 2)) : still(),
      move(-px, -py, -pz),
    );
  }
  // Whether it is in its place, or out of it.
  const isHome = (time) => {
    const { x, y, r, s, turn, tip } = placeAt(time);
    return !(x || y || r || turn || tip) && s === 1;
  };
  return {
    group, items, matrix, isHome, placeAt, liftAt, front,
    out: (time) => out(placeAt(time)),
    // Folded away, only its outline would be left.
    isGone: (time) => Boolean(root) && placeAt(time).s < .01,
    offsetLeft: left, offsetTop: top, offsetWidth: right - left, offsetHeight: bottom - top,
    getBoundingClientRect: () => {
      const [l, t] = [bounds.left + left * scale, bounds.top + top * scale];
      const [w, h] = [(right - left) * scale, (bottom - top) * scale];
      return { left: l, top: t, width: w, height: h, right: l + w, bottom: t + h };
    },
    track(next) { steps = next; },
    flip(next) { turns = next; },
    // How far back it reaches at a point measured from the middle of the console.
    behind([ax, ay], time) {
      const [cx, cy] = [width / 2 + ax, height / 2 + ay];
      const m = matrix(time);
      const w = m[3] * cx + m[7] * cy + m[11] * rear + m[15];
      return (m[2] * cx + m[6] * cy + m[10] * rear + m[14]) / w - 2;
    },
  };
}

// `view` is the solid console on the page, which lends its drawing until the pieces are
// where they belong, or gone.
export function openConsole(view, frame) {
  const { handheld, side, model } = view;
  const rig = handheld.closest(".device-rig");
  const bounds = handheld.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = handheld;
  if (!bounds.width || !width) return null;
  const scale = bounds.width / width;
  const lcd = frame.getBoundingClientRect();
  const density = window.devicePixelRatio || 1;
  const { stage, canvas, items, home, line, giveBack } = view.lend(scale * density, [bounds.left * density, bounds.top * density]);
  const room = { width, height, bounds, scale, side };
  const groups = Map.groupBy(items.filter(({ part }) => !part.live && part.id !== "screen-surround"), ({ part }) => part.group);
  // The boards leave from under the rubber mats, so nothing of them may come up through one.
  const boardsAt = (time) => Math.max(0, ...[...pieces.values()].filter(({ group }) => /^(front|main)-board$/.test(group)).map((each) => each.liftAt(time)));
  // How far something loose in the console is behind it, for as long as it is in its place.
  const joltOf = (rattle) => (time, share) => {
    const [late, most, turned] = rattle;
    const [now, then] = [time, Math.max(0, time - late)].map((moment) => stand.placeAt(moment));
    const [x, y] = [then.x - now.x, then.y - now.y], far = Math.hypot(x, y);
    const angle = -now.r * Math.PI / 180, by = share * Math.min(1, most / (far || 1));
    const roll = share * Math.max(-turned, Math.min(turned, then.r - now.r));
    if (!share || !(far || roll)) return still();
    return times(move(width / 2 + (x * Math.cos(angle) - y * Math.sin(angle)) * by, height / 2 + (x * Math.sin(angle) + y * Math.cos(angle)) * by), turnZ(roll), move(-width / 2, -height / 2));
  };
  const pieces = new Map([...groups].map(([group, list], place) => [group, pieceOf(group, list, room, {
    place, under: group.startsWith("mat-") ? boardsAt : undefined, jolted: rattleOf(group) ? joltOf(rattleOf(group)) : undefined,
  })]));
  const piece = (group) => {
    if (!pieces.has(group)) pieces.set(group, pieceOf(group, [], room));
    return pieces.get(group);
  };
  const all = (start) => [...pieces.keys()].filter((name) => name.startsWith(start)).sort().map(piece);
  const board = (group) => ({ node: piece(group), turn: { track: piece(group).flip } });
  const stand = pieceOf("stand", [], room);

  const roundness = parseFloat(window.getComputedStyle(frame).borderTopLeftRadius) / frame.offsetWidth || 0;
  const isClear = items.some(({ part, colour }) => part.id === "case-front" && colour[3] < 1);
  // The glass is right behind the lens. Lying still, its surround laps over the edge.
  const glass = piece("lens").behind([0, 0], 0) + 1.5, flush = piece("lens").front + 1;
  const shell = items.find(({ part }) => part.outline).part.outline;
  let arms = [], textures = [], shadow = null, clock = null, frameId = 0, start = bounds;

  function paintArms() {
    const from = document.createElement("span");
    home.append(from);
    textures = arms.map(({ side: hand, length, size: k }) => {
      from.className = hand < 0 ? "arm-left" : "arm-right";
      return Object.fromEntries(Object.entries(armPieces(length, k)).map(([name, { box, markup }]) => {
        const { canvas: sheet, area } = paintArt(from, markup, box, k * density, [0, 0], "arm-part");
        return [name, { name, hand, texture: stage.picture(sheet), area }];
      }));
    });
    from.className = "";
    const { canvas: sheet, area } = paintArt(from, `<path d="${shell}" fill="var(--desk-shadow)"/>`, [0, 0, width, height], scale * density);
    shadow = { texture: stage.picture(sheet), area };
    from.remove();
  }

  // The pieces of both arms at one moment, what they hold with first.
  function handsAt(time, page) {
    const both = arms.map(({ side: hand, centre, size: k, poses, tracks }, i) => {
      const n = Math.min(tracks.length - 1, Math.round(time / FRAME));
      const { upper, forearm, hand: palm, open } = tracks[n];
      const { front, back } = poses[n].layers ?? RESTING;
      const art = textures[i], z = front;
      const at = ({ x, y, angle }, z) => times(page, move(centre, 0, z), size(-hand, 1), move(x, y), turnZ(angle * 180 / Math.PI), size(k));
      const jaw = (way) => times(move(KNUCKLE.x, way * KNUCKLE.y), turnZ(way * open));
      return [{ ...art.rear, view: times(at(palm, back), jaw(1)) }, [
        { ...art.upper, view: at(upper, z) }, { ...art.forearm, view: at(forearm, z) }, { ...art.palm, view: at(palm, z) },
        { ...art.jaw, view: times(at(palm, z), jaw(-1)) }, { ...art.knuckles, view: at(palm, z) },
      ]];
    });
    return [...both.map(([rear]) => rear), ...both.flatMap(([, front]) => front)];
  }

  // On the desk under the back of the case, until that is lifted off.
  function shadowAt(time, desk) {
    const all = [stand, piece("back")].map((each) => each.placeAt(time));
    const [x, y, r] = ["x", "y", "r"].map((name) => all.reduce((sum, at) => sum + at[name], 0));
    const fade = Math.max(0, 1 - Math.max(0, Math.hypot(x, y) - LOOSE) / DESK);
    return fade ? [{ ...shadow, fade, view: times(desk, move(x + 10 + width / 2, y + 16 + height / 2, deep), turnZ(r), move(-width / 2, -height / 2)) }] : [];
  }

  function draw(time, path, [seated, freed]) {
    const [w, h] = [Math.round(window.innerWidth * density), Math.round(window.innerHeight * density)];
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    // Follow the console if the window changes size.
    const now = rig.getBoundingClientRect();
    const zoom = now.width / start.width || 1;
    const page = times(lensOf(density, [0, 0], w, h), move(now.left - start.left * zoom, now.top - start.top * zoom), size(zoom));
    const desk = times(page, move(bounds.left, bounds.top), size(scale, scale));
    const base = times(desk, stand.matrix(time), restOf(side));
    const places = new Map([...pieces.values()].map((each) => [each, times(base, each.matrix(time))]));
    const screen = valuesAt(path, time);
    // Nothing inside shows through a solid case until it is opened, or shaken so that the
    // LCD leaves a gap. It follows each jolt a little late.
    const isShut = !isClear && [stand, piece("face"), piece("lens")].every((each) => each.isHome(time))
      && stand.isHome(Math.max(0, time - 100));
    const apart = piece("face").out(time);
    for (const item of items) {
      item.hidden = isShut && item.part.layer === "inside";
      // Open, each half of the case has an edge of its own, and the back is as deep as what
      // lies in it.
      if (item.part.layer === "case") Object.assign(item, { lip: (1 - apart) ** 6, level: [SHOULDER - side, 1 - apart] });
    }
    // Wheels and ports come out to where they really are as their board leaves.
    for (const each of pieces.values()) for (const item of each.items) tuck(item, 1 - each.out(time));
    const isSeated = [stand, piece("lens")].every((each) => each.isHome(time))
      && ["left", "top", "width"].every((name) => Math.abs(screen[name] - lcd[name]) < .01) && Math.abs(Math.sin(screen.roll * Math.PI / 180)) < 1e-4;
    const low = isSeated ? flush : glass;
    const rise = Math.max(0, Math.min(1, Math.max(seated - time, time - freed) / RISING + 1));
    // A hair inside its edge, so nothing shows between them.
    const across = [screen.width, screen.height].map((n) => n - 1 / density);
    stage.draw(
      [...pieces.values()].filter((each) => !each.isGone(time))
        .map((each) => ({ parts: each.items, view: places.get(each), ink: scale * zoom * density, line, over: OVER.has(each.group) })),
      [...shadowAt(time, desk), ...handsAt(time, page)],
      {
        view: times(page, move(screen.left + screen.width / 2, screen.top + screen.height / 2, low + (ALOFT - low) * rise), turnZ(screen.roll)),
        size: across, round: roundness * across[0],
      },
    );
  }

  // The Color has one board.
  const both = pieces.has("front-board");
  const deep = Math.min(...[...pieces.values()].map((each) => each.behind([0, 0], 0))) - 4;
  return {
    stages: [stand], face: piece("face"), lens: piece("lens"), shell: piece("back"),
    ribbon: piece("ribbon"), mats: all("mat-"), screws: all("screw-"),
    boards: { front: board(both ? "front-board" : "main-board"), main: both ? board("main-board") : null, jack: pieces.has("jack-board") ? board("jack-board") : null },
    buttons: ["dpad", "b", "a", "select", "start"].map(piece),
    pull: model === "cgb" ? 1 : -1, scale, width, height, bounds, deep,
    lcd: { left: lcd.left, top: lcd.top, width: lcd.width, height: lcd.height, rim: rimOf(frame) },
    reach(hands, options) { arms = solveArms(hands, options); },
    // Draws every frame of a move this long, with the LCD on its `path`, and in the console
    // from `seated` until `freed`. Returns the animation that times it.
    play(duration, path, { seated = -Infinity, freed = Infinity }) {
      paintArms();
      start = rig.getBoundingClientRect();
      clock = canvas.animate(null, { duration, fill: "forwards" });
      const tick = () => {
        draw(Math.min(duration, Number(clock.currentTime) || 0), path, [seated, freed]);
        frameId = window.requestAnimationFrame(tick);
      };
      tick();
      return clock;
    },
    remove() {
      window.cancelAnimationFrame(frameId);
      for (const art of textures) for (const { texture } of Object.values(art)) stage.gl.deleteTexture(texture);
      if (shadow) stage.gl.deleteTexture(shadow.texture);
      giveBack();
    },
  };
}
