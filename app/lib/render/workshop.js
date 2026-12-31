import { FRAME, KNUCKLE, armPieces, solveArms } from "../robotArms";
import { valuesAt } from "../timeline";
import { areaOf, paintArt } from "./art";
import { landingOf, lensOf, restOf, SHOULDER } from "./camera";
import { tuck } from "./console";
import { move, recede, size, still, times, turnX, turnY, turnZ } from "./matrix";
import { endsOf, sizeTo } from "./stage";

// How wide the LCD's surround is, as a share of its picture. Element sizes like
// offsetWidth are whole numbers, which is too coarse for something this thin.
export function rimOf(frame) {
  const picture = frame.querySelector(".lcd-output").getBoundingClientRect().width;
  return (frame.getBoundingClientRect().width - picture) / 2 / picture;
}

// The console in pieces, with the arms among them. Everything is one scene, drawn on the
// console's own canvas while it covers the page. The live LCD stays on the page behind
// it, seen through a hole. consoleMoves.js gives each piece its steps and this draws them.
// It covers all but the two that go in front of it.
const OVER = new Set(["face", "lens"]);
// What goes over what, from the desk up. In its place a piece sits in the others as it does
// in a real console. Once anything has moved, `stack` keeps each whole piece in front of all
// those before it here, however they tumble, so that none can pass through another. The page
// has no perspective of its own, so nothing seems to jump.
const ORDER = ["screw", "back", "jack-board", "main-board", "front-board", "ribbon", "mat", "button", "lcd", "face", "lens"];
const BUTTONS = ["dpad", "b", "a", "select", "start"];
const LCD_LEVEL = ORDER.indexOf("lcd");
const levelOf = (group) => ORDER.indexOf(BUTTONS.includes(group) ? "button" : /^(screw|mat)-/.test(group) ? group.split("-")[0] : group);
// Between one piece and the next, with room for the jaw behind whatever a hand holds.
const GAP = 6;
const LOOSE = 12;
// Half of a shut claw, which has to fit on the edge of what it takes.
const CLAW = 30;
// Moved this far, something has left its shadow.
const DESK = 40;
const DOOR = 1300;
// The boards follow the case's jolts this many milliseconds late, as far as the case leaves
// them room to: about a third of a millimetre. The buttons fill their holes, so they have none,
// and the Color's cartridge socket lies against its shield, so its board can hardly go up.
const SHAKE = { late: 38, room: 1.5, up: { dmg: 1.5, cgb: 0.4 } };
const SHAKEN = /^mat-|^(main|front)-board$/;
const RESTING = { front: "top", back: "top" };
const PLACE = { x: 0, y: 0, r: 0, s: 1, turn: 0, tip: 0 };
// How far along one of the console's axes a part goes, each way.
function reachOf({ shape, seat }, axis) {
  const { points } = shape, ends = endsOf(shape);
  const [a, b, c, d] = [seat[axis], seat[axis + 4], seat[axis + 8], seat[axis + 12]];
  let [low, high] = [Infinity, -Infinity];
  const add = (x, y, z) => {
    const at = a * x + b * y + c * z + d;
    if (at < low) low = at;
    if (at > high) high = at;
  };
  // Unless it is turned, its own box says.
  if ([a, b, c].filter(Boolean).length < 2) for (const end of [0, 1]) add(ends[0][end], ends[1][end], ends[2][end]);
  else for (let i = 0; i < points.length; i += 3) add(points[i], points[i + 1], points[i + 2]);
  return [low, high];
}
function pieceOf(group, items, { width, height, bounds, scale }) {
  const edge = (list, pick) => list.reduce((a, b) => pick(a, b), list[0] ?? 0);
  const [[left, right], [top, bottom], [rear, front]] = [0, 1, 2].map((axis) => {
    const all = items.map((item) => reachOf(item, axis));
    return [edge(all.map(([from]) => from), Math.min), edge(all.map(([, to]) => to), Math.max)];
  });
  const root = items.find(({ part }) => part.root)?.part.root;
  // The big parts turn about the middle of the console, and small ones about their own.
  const whole = /^(face|lens|back|.*-board)$/.test(group);
  const pivot = root ?? (whole || !items.length ? [width / 2, height / 2, 0] : [(left + right) / 2, (top + bottom) / 2, (rear + front) / 2]);
  let steps = [], turns = null;
  const placeAt = (time) => ({ ...PLACE, ...(steps.length ? valuesAt(steps, time) : {}) });
  // How far it is out of its place: not at all, or up to 1.
  // Squashed as it lands, it is still in its place.
  const out = ({ x, y, s, turn }) => Math.min(1, Math.hypot(x, y) / LOOSE + Math.max(0, s - 1) * 8 + Math.abs(turn) / 20);
  const turnedAt = (time) => (turns ? valuesAt(turns, time).turn : 0);
  // Its place among the others, at one moment.
  function matrix(time) {
    const at = placeAt(time);
    const [px, py, pz] = pivot;
    if (root) return times(move(px, py), turnZ(at.r), size(1, Math.max(1e-3, at.s)), move(-px, -py));
    const over = turnedAt(time);
    return times(
      move(px + at.x, py + at.y, pz), turnZ(at.r), size(at.s, at.s, at.s),
      at.turn ? times(recede(DOOR), turnY(at.turn)) : still(), at.tip ? turnX(at.tip) : still(),
      turns ? times(move(0, 0, (rear + front) / 2 - pz), turnY(over), move(0, 0, pz - (rear + front) / 2)) : still(),
      move(-px, -py, -pz),
    );
  }
  // Whether it is in its place, or out of it.
  const isHome = (time) => {
    const { x, y, r, s, turn, tip } = placeAt(time);
    return !(x || y || r || turn || tip || turnedAt(time)) && s === 1;
  };
  return {
    group, items, matrix, isHome, placeAt, rear, front, level: levelOf(group),
    out: (time) => out(placeAt(time)),
    // Folded away, only its outline would be left.
    isGone: (time) => Boolean(root) && placeAt(time).s < .01,
    offsetLeft: left, offsetTop: top, offsetWidth: right - left, offsetHeight: bottom - top,
    getBoundingClientRect: () => {
      const [l, t] = [bounds.left + left * scale, bounds.top + top * scale];
      const [w, h] = [(right - left) * scale, (bottom - top) * scale];
      return { left: l, top: t, width: w, height: h, right: l + w, bottom: t + h };
    },
    // Where a hand takes its upper edge, as near `across` as it goes. The plate alone counts:
    // the switch and the ports that stand out of a board are no place to lift it by.
    rimAt(across) {
      const { shape: { points }, seat } = items.find(({ part }) => part.id === (group === "back" ? "case-back" : group));
      const spots = Array.from({ length: points.length / 3 }, (_, i) => [0, 1].map((axis) => (
        seat[axis] * points[i * 3] + seat[axis + 4] * points[i * 3 + 1] + seat[axis + 8] * points[i * 3 + 2] + seat[axis + 12])));
      const along = spots.map(([x]) => x);
      const x = Math.max(edge(along, Math.min) + CLAW, Math.min(edge(along, Math.max) - CLAW, across));
      let y = Infinity;
      for (let i = 0; i < spots.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
        const [[ax, ay], [bx, by]] = [spots[i + a], spots[i + b]];
        if (ax !== bx && Math.min(ax, bx) <= x && x <= Math.max(ax, bx)) y = Math.min(y, ay + (by - ay) * (x - ax) / (bx - ax));
      }
      return [x, y];
    },
    track(next) { steps = next; },
    flip(next) { turns = next; },
    // The box it takes up on the page, seen with `view`.
    room(view) {
      const ends = [[Infinity, -Infinity], [Infinity, -Infinity], [Infinity, -Infinity]];
      for (const x of [left, right]) for (const y of [top, bottom]) for (const z of [rear, front]) {
        const w = view[3] * x + view[7] * y + view[11] * z + view[15];
        ends.forEach((end, i) => {
          const at = (view[i] * x + view[i + 4] * y + view[i + 8] * z + view[i + 12]) / w;
          end[0] = Math.min(end[0], at);
          end[1] = Math.max(end[1], at);
        });
      }
      return ends;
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
  const room = { width, height, bounds, scale };
  const groups = Map.groupBy(items.filter(({ part }) => !part.live && part.id !== "screen-surround"), ({ part }) => part.group);
  const pieces = new Map([...groups].map(([group, list]) => [group, pieceOf(group, list, room)]));
  function shakenBy(time) {
    const now = stand.placeAt(time), then = stand.placeAt(Math.max(0, time - SHAKE.late));
    const [x, y] = [then.x - now.x, then.y - now.y], by = Math.min(1, SHAKE.room / (Math.hypot(x, y) || 1));
    // Across the case, however far it is turned.
    const angle = -now.r * Math.PI / 180, [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return move((x * cos - y * sin) * by, Math.max(-SHAKE.up[model], (x * sin + y * cos) * by));
  }
  const piece = (group) => {
    if (!pieces.has(group)) pieces.set(group, pieceOf(group, [], room));
    return pieces.get(group);
  };
  const all = (start) => [...pieces.keys()].filter((name) => name.startsWith(start)).sort().map(piece);
  const board = (group) => ({ node: piece(group), turn: { track: piece(group).flip } });
  const stand = pieceOf("stand", [], room);

  const roundness = parseFloat(window.getComputedStyle(frame).borderTopLeftRadius) / frame.offsetWidth || 0;
  const isClear = items.some(({ part, colour }) => part.id === "case-front" && colour[3] < 1);
  // Loose, the glass slides right behind the lens, over the posts. Lying still, its surround laps over the edge.
  const glass = piece("lens").rear - .5, flush = piece("lens").front + 1;
  const shell = items.find(({ part }) => part.outline).part.outline;
  let arms = [], textures = [], cloakroom = null, shadow = null, clock = null, frameId = 0, start = bounds;

  function paintArms() {
    cloakroom = document.createElement("span");
    home.append(cloakroom);
    // An arm is painted as it comes into view, or before that a piece at a time.
    textures = arms.map(({ side: hand, length, size: k }) => {
      const from = document.createElement("span");
      from.className = hand < 0 ? "arm-left" : "arm-right";
      cloakroom.append(from);
      return Object.fromEntries(Object.entries(armPieces(length, k)).map(([name, { box, markup }]) => {
        const make = () => {
          const { canvas: sheet, area } = paintArt(from, markup, box, k * density, [0, 0], "arm-part");
          return { texture: stage.picture(sheet), area, sheet };
        };
        const piece = { name, hand, area: areaOf(box, k * density), make };
        return [name, Object.assign(piece, { of: piece })];
      }));
    });
    const { canvas: sheet, area } = paintArt(cloakroom, `<path d="${shell}" fill="var(--desk-shadow)"/>`, [0, 0, width, height], scale * density);
    shadow = { texture: stage.picture(sheet), area };
  }

  // In the console the buttons have the finest line. Out of it, they have the same as any part.
  const inkOf = (each, time) => (BUTTONS.includes(each.group) ? 1 + each.out(time) : 1);
  const frameAt = ({ tracks }, time) => Math.min(tracks.length - 1, Math.round(time / FRAME));

  // How far towards the player each piece has to come so that it is in front of whatever is
  // under it, and how near the LCD, the hands and the desk are then.
  function stack(time, places, lcdBox, isLoose) {
    const lifts = new Map(), below = [];
    let screen = null;
    const lay = (box, loose, over = false) => {
      let by = 0;
      for (const other of below) {
        const isApart = [0, 1].some((i) => box[i][0] >= other.box[i][1] || other.box[i][0] >= box[i][1]);
        if ((over || !isApart) && (loose || other.loose)) by = Math.max(by, other.top + GAP - box[2][0]);
      }
      below.push({ box, loose: loose || by > 0, top: box[2][1] + by });
      return by;
    };
    const rows = [...pieces.values()].filter((each) => each.items.length && !each.isGone(time)).sort((a, b) => a.level - b.level);
    // The screws come out of the back, so they are behind everything.
    const boxes = new Map(rows.map((each) => [each, each.room(places.get(each))]));
    // A hand gets room behind what it is about to hold, over whatever that lies on.
    const held = new Set(arms.map((arm) => arm.poses[frameAt(arm, time)].layers?.back));
    const floor = Math.min(...rows.filter(({ level }) => level).map((each) => boxes.get(each)[2][0]));
    let desk = floor - GAP;
    for (const each of rows) {
      const box = boxes.get(each);
      if (!each.level) {
        const by = each.isHome(time) ? 0 : Math.min(0, floor - GAP - box[2][1]);
        lifts.set(each, by);
        desk = Math.min(desk, box[2][0] + by - GAP);
        continue;
      }
      if (each.level > LCD_LEVEL && screen === null) screen = lay(lcdBox, isLoose, isLoose);
      // The ribbon comes out over its board once the LCD is off it.
      lifts.set(each, lay(box, each.group === "ribbon" ? isLoose : held.has(each) || !each.isHome(time)));
    }
    screen ??= lay(lcdBox, isLoose, isLoose);
    const lcdAt = lcdBox[2][0] + screen, top = Math.max(...below.map((each) => each.top)) + GAP;
    // Where a hand's `front` or `back` is: over everything, right under the LCD, or right
    // behind a piece.
    const nearness = (name) => name === "top" ? top : name === "lcd" ? lcdAt - GAP / 3 : name === "deep" ? floor - GAP / 2
      : boxes.has(name) ? boxes.get(name)[2][0] + lifts.get(name) - GAP / 2 : top;
    return { lifts, screen, nearness, desk };
  }

  // The pieces of both arms at one moment, what they hold with first.
  function handsAt(time, page, nearness) {
    const both = arms.map(({ side: hand, centre, size: k, poses, tracks }, i) => {
      const n = frameAt(arms[i], time);
      const { upper, forearm, hand: palm, open } = tracks[n];
      const { front, back } = Object.fromEntries(Object.entries(poses[n].layers ?? RESTING).map(([key, name]) => [key, nearness(name)]));
      const art = textures[i], z = front;
      const at = ({ x, y, angle }, z) => times(page, move(centre, 0, z), size(-hand, 1), move(x, y), turnZ(angle * 180 / Math.PI), size(k));
      const jaw = (way) => times(move(KNUCKLE.x, way * KNUCKLE.y), turnZ(way * open));
      const { layers } = poses[n], holds = !layers || layers.back === layers.front ? null : layers.back.group ?? layers.back;
      return [{ ...art.rear, holds, view: times(at(palm, back), jaw(1)) }, [
        { ...art.upper, view: at(upper, z) }, { ...art.forearm, view: at(forearm, z) }, { ...art.palm, view: at(palm, z) },
        { ...art.jaw, view: times(at(palm, z), jaw(-1)) }, { ...art.knuckles, view: at(palm, z) },
      ]];
    });
    return [...both.map(([rear]) => rear), ...both.flatMap(([, front]) => front)];
  }

  // On the desk under the back of the case, until that is lifted off.
  function shadowAt(time, desk, deep) {
    const all = [stand, piece("back")].map((each) => each.placeAt(time));
    const [x, y, r] = ["x", "y", "r"].map((name) => all.reduce((sum, at) => sum + at[name], 0));
    const fade = Math.max(0, 1 - Math.max(0, Math.hypot(x, y) - LOOSE) / DESK);
    return fade ? [{ ...shadow, fade, view: times(desk, move(x + 10 + width / 2, y + 16 + height / 2, deep), turnZ(r), move(-width / 2, -height / 2)) }] : [];
  }

  function draw(time, path, [seated, freed]) {
    const [w, h] = [Math.round(window.innerWidth * density), Math.round(window.innerHeight * density)];
    sizeTo(canvas, w, h);
    // Follow the console if the window changes size.
    const now = rig.getBoundingClientRect();
    const zoom = now.width / start.width || 1;
    const sight = lensOf(density, [0, 0], w, h);
    const page = times(move(now.left - start.left * zoom, now.top - start.top * zoom), size(zoom));
    const seen = (view, by = 0) => times(sight, move(0, 0, by), view);
    const desk = times(page, move(bounds.left, bounds.top), size(scale, scale));
    const base = times(desk, stand.matrix(time), restOf(side));
    const shaken = times(base, shakenBy(time));
    const places = new Map([...pieces.values()].map((each) => [each, times(SHAKEN.test(each.group) && each.isHome(time) ? shaken : base, each.matrix(time))]));
    // The ribbon is joined to the first board.
    const joined = piece("ribbon"), board = pieces.get("front-board") ?? piece("main-board");
    places.set(joined, times(places.get(board), joined.matrix(time)));
    const screen = valuesAt(path, time);
    // Nothing inside shows through a solid case until it is opened, or shaken so that the
    // LCD leaves a gap. It follows each jolt a little late.
    const isShut = !isClear && [stand, piece("face"), piece("lens")].every((each) => each.isHome(time))
      && stand.isHome(Math.max(0, time - 100));
    const apart = piece("face").out(time);
    for (const item of items) {
      // The screws under the battery door may still be on their way.
      item.hidden = isShut && item.part.layer === "inside" && pieces.get(item.part.group).isHome(time);
      // Open, each half of the case has an edge of its own, and the back is as deep as what
      // lies in it.
      if (item.part.layer === "case") Object.assign(item, { lip: (1 - apart) ** 6, level: [SHOULDER - side, 1 - apart, item.part.ledge ?? 0] });
    }
    // Wheels and ports come out to where they really are as their board leaves.
    for (const each of pieces.values()) for (const item of each.items) tuck(item, 1 - each.out(time));
    const isSeated = [stand, piece("lens")].every((each) => each.isHome(time))
      && ["left", "top", "width"].every((name) => Math.abs(screen[name] - lcd[name]) < .01) && Math.abs(Math.sin(screen.roll * Math.PI / 180)) < 1e-4;
    const low = isSeated ? flush : glass, isLoose = time < seated || time >= freed;
    const lcdAt = times(page, move(screen.left + screen.width / 2, screen.top + screen.height / 2, low), turnZ(screen.roll));
    // A hair inside its edge, so nothing shows between them.
    const across = [screen.width, screen.height].map((n) => n - 1 / density);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => landingOf(lcdAt, [x * across[0] / 2, y * across[1] / 2, 0]));
    const lcdBox = [...[0, 1].map((i) => [Math.min(...corners.map((at) => at[i])), Math.max(...corners.map((at) => at[i]))]), [low, low]];
    const { lifts, screen: up, nearness, desk: deep } = stack(time, places, lcdBox, isLoose);
    stage.draw(
      [...pieces.values()].filter((each) => !each.isGone(time))
        .map((each) => ({ parts: each.items, view: seen(places.get(each), lifts.get(each)), ink: scale * zoom * density * inkOf(each, time), loose: each.out(time), line, over: OVER.has(each.group) })),
      [...shadowAt(time, desk, deep), ...handsAt(time, page, nearness)].map((card) => ({ ...card, view: seen(card.view) })),
      {
        view: seen(lcdAt, up),
        size: across, round: roundness * across[0],
      },
    );
  }

  // The Color has one board.
  const both = pieces.has("front-board");
  return {
    stages: [stand], face: piece("face"), lens: piece("lens"), shell: piece("back"),
    ribbon: piece("ribbon"), mats: ["mat-dpad", "mat-ab", "mat-meta"].map(piece), screws: all("screw-"),
    boards: { front: board(both ? "front-board" : "main-board"), main: both ? board("main-board") : null, jack: pieces.has("jack-board") ? board("jack-board") : null },
    buttons: BUTTONS.map(piece),
    pull: model === "cgb" ? 1 : -1, scale, width, height, bounds,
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
        textures.some((art) => Object.values(art).some(stage.ready));
      };
      tick();
      return clock;
    },
    remove() {
      window.cancelAnimationFrame(frameId);
      for (const art of textures) for (const { texture } of Object.values(art)) if (texture) stage.discard(texture);
      cloakroom?.remove();
      if (shadow) stage.discard(shadow.texture);
      giveBack();
    },
  };
}
