import { consoleInsides, COPPER_SHIELD, DMG_FRONT_TRACE, DMG_LCD_OUTLINE, DMG_LCD_TRACE, flexMarkup, flexOf } from "../consoleBoards";
import { board, boardPosts, casePosts, cells, cone, mat, place } from "./insides";
import { circle, pill, rect } from "./solid";

const WIDTH = 397, HEIGHT = 652;
const MAIN = "M190 80H1765V1245H1735V1330H1765V1595H190V1330H215V1240H190Z";
const LCD = 43, BOARD = 66 + 4, JACK = 52;
const inside = (id, group, colour, shape, more = {}) => ({ id, group, layer: "inside", colour, ...shape, ...more });

export function dmgInsides(form, { window: [sx, sy], dpad: [px, py], a, b, select, start }) {
  const screen = { x: sx - 108.5, y: sy - 98, width: 217, height: 196 };
  const { boards: [jack, main, lcd], batteries, posts } = consoleInsides("dmg", form, screen);
  const flex = flexOf(screen);
  const nudge = form === "real" ? [{ x: 1.5, y: -2.2, sx: 1.0073 }] : [];
  // The main board is drawn as seen from behind.
  const mainPath = place(MAIN, { x: -26, y: 3.2, sx: 0.2287, sy: 0.2347 }, { x: WIDTH, y: 0, sx: -1, sy: 1 });
  const slant = Math.atan2(a[1] - b[1], a[0] - b[0]) * 180 / Math.PI, between = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const flexTop = screen.y + screen.height + 19;
  return [
    ...board({ id: "front-board", group: "front-board", path: place(DMG_LCD_OUTLINE, DMG_LCD_TRACE, ...nudge), at: LCD, thick: 5.3, width: WIDTH, height: HEIGHT, front: lcd.front, back: lcd.back }),
    ...board({ id: "main-board", group: "main-board", path: mainPath, at: BOARD, thick: 4.4, width: WIDTH, height: HEIGHT, front: main.front, back: main.back,
      // The power switch stops short of the cartridge bay.
      limits: { "main-board-back-2": [14, 70] } }),
    ...board({ id: "jack-board", group: "jack-board", path: rect(62, 566, 174, 52), at: JACK, thick: 4, width: WIDTH, height: HEIGHT, front: jack.front, back: jack.back }),
    // The screen's cream frame, screwed to its board by four ears.
    inside("lcd-frame", "front-board", "#efeab8", { plate: { path: rect(screen.x - 13, screen.y - 13, screen.width + 32, screen.height + 32, 3), z: [-LCD, -16.1] } }, { sides: "#d8d199" }),
    ...[[screen.x + 52, screen.y - 21], [screen.x + 183, screen.y - 19], [screen.x - 26, screen.y + 170], [screen.x + 237, screen.y + 190]].map(([x, y], i) =>
      inside(`lcd-ear-${i + 1}`, "front-board", "#efeab8", { plate: { path: circle(x, y, 14), holes: [circle(x, y, 5.5)], z: [-LCD, -LCD + 5] } })),
    // Its dark flex, with one chip on it, runs down to the board.
    inside("lcd-flex", "front-board", "#4a3a35", { plate: { path: rect(flex.x, flexTop, flex.width, 397 - flexTop), z: [-LCD, -LCD + 1.6] } },
      { art: [{ face: "front", box: [flex.x, flexTop, flex.width, 397 - flexTop], className: "part-board", markup: `<g transform="translate(${flex.x} ${flex.y})">${flexMarkup(flex)}</g>` }] }),
    // The flex ends in a connector at its right.
    inside("lcd-connector", "front-board", "#e4dccb", { plate: { path: rect(flex.x + flex.width + 3, 350, 13, 42, 1.5), z: [-LCD, -LCD + 6] } }, {
      art: [{ face: "front", box: [flex.x + flex.width + 3, 350, 13, 42], markup: Array.from({ length: 13 }, (_, i) => `<path fill="#3a3844" d="M${flex.x + flex.width + 5} ${352.6 + i * 3}h9v1.4h-9Z"/>`).join("") }],
    }),
    inside("lcd-chip", "front-board", "#2b2937", { plate: { path: rect(sx - 21, 350, 42, 26, 2), z: [-LCD + 1.6, -LCD + 6] } }),
    // The speaker, with its magnet behind, and two yellow wires to the board.
    inside("speaker", "front-board", "#383544", { lathe: { axis: "z", profile: [[27, -55], [30, -52], [30, -34], [50, -34], [60, -28], [60, -18]] } }, {
      at: [317, 584, 0], art: [cone(60), { face: "back", box: [-60, -60, 120, 120], markup: '<circle r="30" fill="#c9c7cf"/><circle r="26" fill="none" stroke="#8f8a9c" stroke-width="2"/><circle r="47" fill="none" stroke="#5c5867" stroke-width="3"/>' }],
    }),
    ...[[0, "#f2c230"], [9, "#dba51d"]].map(([by, colour], i) => inside(`speaker-wire-${i + 1}`, "front-board", colour, { sweep: { points: [[338 - by * 1.7, 514, -41], [345 - by, 517, -36], [366 - by, 528, -33], [370 - by, 545, -33], [362 - by, 560, -36]], radius: 1.5 } })),
    // The copper shield stands off the front of the main board.
    inside("copper-shield", "main-board", "#d98558", { plate: { path: place(COPPER_SHIELD, DMG_FRONT_TRACE), z: [-BOARD, -BOARD + 4] } },
      { sides: "#a85f3b", art: [{ face: "front", box: [0, 0, WIDTH, HEIGHT], markup: main.front.base, className: "part-board" }] }),
    // The white ribbon between the boards: soldered to one, pushed into a socket on the other.
    inside("ribbon", "ribbon", "#f4f1e8", { sweep: { points: [[224, 62, -49.4], [224, 100, -50], [224, 132, -52], [224, 143, -55.5], [224, 147, -59.5], [224, 143, -63.5], [224, 132, -66.5], [224, 103, -69]], width: 132, thick: 1.4 } }, { sides: "#d5d0c2", root: [224, 62, -49.4] }),
    inside("ribbon-socket", "ribbon-latch", "#efe6d3", { plate: { path: rect(152, 92, 144, 14, 2), z: [-BOARD, -61] } }),
    // The power board stands on its edge beside the batteries, and plugs into the main one.
    inside("power-board", "back", "#c98f45", { plate: { path: rect(40, 356, 4.4, 204), z: [-84, -56] } }, { sides: "#c98f45" }),
    inside("power-chip", "back", "#2b2937", { plate: { path: rect(44.4, 420, 8, 34), z: [-79, -61] } }),
    inside("power-cap", "back", "#383544", { lathe: { axis: "x", profile: [[8, 0], [8, 14], [7, 15]] } }, { at: [44.4, 534, -70] }),
    inside("power-coil", "back", "#d9793f", { lathe: { axis: "x", profile: [[6, 0], [6, 8]] } }, { at: [44.4, 487, -70] }),
    // Four wires from the main board down to the headphones.
    ...[["#23202c", 0], ["#23202c", 5], ["#23202c", 10], ["#f4f1e8", 15]].map(([colour, by], i) => inside(`jack-wire-${i + 1}`, "main-board", colour,
      { sweep: { points: [[60 + by, 340, -69], [58 + by, 352, -63], [57 + by, 390, -58], [60 + by, 470, -57], [64 + by, 550, -57], [70 + by * 1.5, 574, -53], [72 + by * 1.5, 578, -51]], radius: 1.6 } })),
    ...mat("mat-dpad", [circle(px, py, 57)], [[px, py - 28, 12], [px + 28, py, 12], [px, py + 28, 12], [px - 28, py, 12], [px, py, 7]], [LCD, 39, 30], ["#a9cfc3", "#7aa99b"]),
    ...mat("mat-ab", [pill((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, between + 72, 72, slant)], [[...a, 18], [...b, 18]], [LCD, 39, 30], ["#e6dfcd", "#bbb29c"]),
    ...mat("mat-meta", [select, start].map(([x, y]) => pill(x, y, 65, 32, -25)), [[...select, 10], [...start, 10]], [LCD, 39, 30], ["#c9c6cf", "#8f8a98"]),
    ...cells(batteries.map((cell) => ({ ...cell, at: 101 }))),
    ...boardPosts(posts.filter(([x, y]) => Math.hypot(x - 317, y - 584) > 70), "front-board", -6, LCD, 5.3), ...casePosts([[24, 61], [373, 61], [24, 282], [373, 282]], 66, 104),
  ];
}
