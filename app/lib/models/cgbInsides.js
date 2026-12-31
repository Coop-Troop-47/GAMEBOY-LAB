import { BATTERY_CONTACTS, CGB_FRONT_TRACE, CGB_GUIDES, CGB_PADS, consoleInsides, halfway, REAL_CGB_TRACE, settled } from "../consoleBoards";
import { AMBER, bitten, board, boardPosts, casePosts, cells, cone, mat, place } from "./insides";
import { CASE_SCREWS, MM } from "./controls";
import { circle, rect } from "./solid";

const WIDTH = 358, HEIGHT = 612, AT = 33, THICK = 4.6;
const GREEN = "M118 115H1090V330H1035V585H1098V740H1108V984H1108V1420H1114V1560L1060 1880 822 1915H330L300 1880H110Q78 1860 76 1820V150H118Z";
const SHIELD = [48, 114, 252, 138];
const pressing = '<g fill="none" stroke-width="2"><path stroke="#f2f0f5" d="M80 224V136H268"/><path stroke="#8f8b9b" d="M268 136V224H80"/></g><g fill="#6d6a76">'
  + Array.from({ length: 24 }, (_, i) => `<circle cx="${104 + i % 8 * 20}" cy="${160 + (i >> 3) * 20}" r="3"/>`).join("") + "</g>";
const inside = (id, group, colour, shape, more = {}) => ({ id, group, layer: "inside", colour, ...shape, ...more });

export function cgbInsides(form, { window: [sx, sy], picture: [across, down], dpad: [px, py], a, b, select, start, speaker: [cx, cy] }) {
  const controls = { dpad: [px, py], a, b, select, start };
  const real = form !== "upright", screen = { x: sx - across / 2, y: sy - down / 2, width: across, height: down }, speaker = [cx - 1, cy];
  const { boards: [main], batteries, posts } = consoleInsides("cgb", real ? "real" : form, screen, controls);
  const traces = real ? [CGB_FRONT_TRACE, REAL_CGB_TRACE] : [CGB_FRONT_TRACE];
  const spot = ([x, y]) => traces.reduce(([u, v], { x: dx, y: dy, sx, sy = sx }) => [u * sx + dx, v * sy + dy], [x, y]);
  const pads = [[px, py], b, a, select, start];
  const cross = [[0, -37], [37, 0], [0, 37], [-37, 0]].map(([x, y]) => [pads[0][0] + x, pads[0][1] + y, 11]);
  // Each mat lies where the board has its outline printed, and moves with its pads.
  const move = settled(CGB_PADS, traces, controls), by = [move.dpad, halfway(move.b, move.a), halfway(move.select, move.start)];
  const pegs = [[434, 1444], [100, 1124], [834, 1192], [918, 1386], [438, 1568], [758, 1568]].map((at, i) => spot(at.map((n, axis) => n + by[i >> 1][axis])));
  const guide = (i) => place(`${CGB_GUIDES[i]}Z`, { x: by[i][0], y: by[i][1], sx: 1 }, ...traces);
  // SELECT and START are one piece of black rubber with theirs.
  const colours = ["#b5e2d2", "#7dbda9"], black = ["#45414f", "#2b2937"], depths = [AT, 29, 20];
  // Its back is drawn without the speaker, which sits in a bite out of the board.
  const [soundX, soundY, soundW, soundH] = [...spot([112, 1572]), 252 * .316, 304 * .3067];
  return [
    ...board({
      id: "main-board", group: "main-board", path: bitten(place(GREEN, ...traces), ...speaker, 47), at: AT, thick: THICK, width: WIDTH, height: HEIGHT,
      front: main.front,
      back: { ...main.back, base: main.back.base.replace(BATTERY_CONTACTS, ""), parts: main.back.parts.filter((part) => !(part.kind === "rubber" && part.round && part.box.width > 80)) }, sides: "#7fb39b",
    }),
    // The sound board is a small one of its own on the front.
    inside("sound-board", "main-board", "#17865a", { plate: { path: rect(soundX, soundY, soundW, soundH, 3), z: [-AT, -AT + 6] } }, {
      sides: "#0b4a34", art: [{ face: "front", box: [soundX, soundY, soundW, soundH], markup: main.front.base, className: "part-board" }],
    }),
    inside("lcd-module", "main-board", "#c9c7cf", { plate: { path: rect(screen.x - 14, screen.y - 14, screen.width + 28, screen.height + 28, 3), z: [-AT, -14.1] } }, { sides: "#aeacb8" }),
    // Its orange ribbon folds over the top edge of the board into a socket on the back.
    inside("ribbon", "ribbon", "#e8923a", { sweep: { points: [[179, 58, -24], [179, 47, -25], [179, 42, -29], [179, 41, -35], [179, 43, -40.5], [179, 49, -43], [179, 66, -43]], width: 128, thick: 1.4 } }, { sides: "#b9621f", art: AMBER([179, 39, 68, -45]), root: [179, 58, -24] }),
    inside("ribbon-socket", "main-board", "#efe9d6", { plate: { path: rect(110, 62, 138, 20, 2), z: [-AT - THICK - 9, -AT - THICK] } }, {
      art: [{ face: "back", box: [110, 62, 138, 20], markup: '<path fill="#35323d" d="M110 62H248V66H110ZM110 62H118V71H110ZM240 62H248V71H240Z"/><path stroke="#fffaf0" stroke-width="1.4" d="M119 69H239"/><path stroke="#c8bfa6" stroke-width="1.6" d="M114 78H244M121 71V78M237 71V78"/>' }],
    }),
    inside("speaker", "main-board", "#383544", { lathe: { axis: "z", profile: [[22, -46], [25, -44], [25, -30], [42, -30], [50, -26], [50, -12.2]] } }, {
      at: [...speaker, 0], art: [cone(50), { face: "back", box: [-50, -50, 100, 100], markup: '<circle r="38" fill="#a8864c"/><circle r="38" fill="none" stroke="#6b5430" stroke-width="2"/><circle r="25" fill="#c2a262"/><circle r="22.5" fill="none" stroke="#8a6c3a" stroke-width="2"/><circle r="12" fill="#97763f"/><circle cx="2" cy="-4" r="5.5" fill="#4a3a22"/><path d="M-32 -12A34 34 0 0 1 -14 -31" fill="none" stroke="#e0c78c" stroke-width="2.4"/>' }],
    }),
    ...[0, 8].map((by, i) => inside(`speaker-wire-${i + 1}`, "main-board", "#e8923a", { sweep: { points: [[284, 566 - by, -40], [268, 574 - by, -43], [250, 566 - by, -45], [240, 548 - by, -43], [234, 540 - by, -38]], radius: 1.6 } })),
    // The metal plate between the board and the cartridge, pressed into shape and full of small holes.
    inside("shield", "back", "#c9c7cf", { plate: { path: rect(...SHIELD, 3), holes: [[60, 128], [288, 128], [60, 240], [288, 240]].map(([x, y]) => circle(x, y, 4)), z: [-51, -49.4] } }, {
      sides: "#aeacb8", art: ["front", "back"].map((face) => ({ face, box: SHIELD, markup: pressing })),
    }),
    ...mat("mat-dpad", [guide(0)], [...cross, [...pads[0], 7]], depths, colours), ...mat("mat-ab", [guide(1)], [[...pads[1], 16], [...pads[2], 16]], depths, colours),
    ...mat("mat-meta", [guide(2)], [[...pads[3], 9], [...pads[4], 9]], depths, black),
    ...pegs.map(([x, y], i) => inside(`mat-peg-${i + 1}`, ["mat-dpad", "mat-ab", "mat-meta"][i >> 1], (i >> 1 === 2 ? black : colours)[1], { lathe: { axis: "z", profile: [[4, -AT - .5], [4, -29]] } }, { at: [x, y, 0] })),
    ...cells(batteries.map((cell, i) => ({ ...cell, at: [77, 86][i] })), (start) => (start ? "back" : "main-board")),
    ...boardPosts(posts.filter(([x, y]) => Math.hypot(x - speaker[0], y - speaker[1]) > 60), "main-board", -6, AT, THICK), ...casePosts(CASE_SCREWS.cgb, 30, MM.cgb),
  ];
}
