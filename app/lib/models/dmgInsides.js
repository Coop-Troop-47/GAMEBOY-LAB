import { consoleInsides, COPPER_SHIELD, DMG_FRONT_TRACE, DMG_JACK_OUTLINE, DMG_LCD_OUTLINE, DMG_LCD_TRACE, flexMarkup, flexOf, REAL_DMG_TRACE } from "../consoleBoards";
import { board, boardPosts, casePosts, cells, cone, mat, place, TAPED } from "./insides";
import { word } from "./art";
import { CASE_SCREWS, MM } from "./controls";
import { circle, pill, rect } from "./solid";

const WIDTH = 397, HEIGHT = 652;
const MAIN = "M190 80H1765V1245H1735V1330H1765V1595H190V1330H215V1240H190Z";
const LCD = 43, BOARD = 66 + 4, JACK = 51;
// A row of `count` contacts across `width`.
const pins = (count, x, width, y, high, colour, line) => `<path stroke="${colour}" stroke-width="${line}" d="${Array.from({ length: count }, (_, i) => `M${x + (i + .5) * width / count} ${y}v${high}`).join("")}"/>`;
const inside = (id, group, colour, shape, more = {}) => ({ id, group, layer: "inside", colour, ...shape, ...more });

export function dmgInsides(form, { window: [sx, sy], dpad: [px, py], a, b, select, start }) {
  const screen = { x: sx - 108.5, y: sy - 98, width: 217, height: 196 };
  const { boards: [jack, main, lcd], batteries, posts } = consoleInsides("dmg", form, screen, { dpad: [px, py], a, b, select, start });
  const flex = flexOf(screen);
  const nudge = form === "real" ? [REAL_DMG_TRACE] : [];
  // The main board is drawn as seen from behind.
  const mainPath = place(MAIN, { x: -26, y: 3.2, sx: 0.2287, sy: 0.2347 }, { x: WIDTH, y: 0, sx: -1, sy: 1 });
  const slant = Math.atan2(a[1] - b[1], a[0] - b[0]) * 180 / Math.PI, between = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const flexTop = screen.y + screen.height + 19;
  return [
    ...board({ id: "front-board", group: "front-board", path: place(DMG_LCD_OUTLINE, DMG_LCD_TRACE, ...nudge), at: LCD, thick: 5.3, width: WIDTH, height: HEIGHT, front: lcd.front, back: lcd.back }),
    ...board({ id: "main-board", group: "main-board", path: mainPath, at: BOARD, thick: 4.4, width: WIDTH, height: HEIGHT, front: main.front, back: main.back,
      // The power switch stops short of the cartridge bay.
      limits: { "main-board-back-2": [14, 70] } }),
    ...board({ id: "jack-board", group: "jack-board", path: DMG_JACK_OUTLINE, at: JACK, thick: 4, width: WIDTH, height: HEIGHT, front: jack.front, back: jack.back }),
    // The screen's cream frame, screwed to its board by four ears.
    inside("lcd-frame", "front-board", "#efeab8", { plate: { path: rect(screen.x - 13, screen.y - 13, screen.width + 32, screen.height + 32, 3), z: [-LCD, -16.1] } }, { sides: "#d8d199" }),
    ...[[screen.x + 52, screen.y - 21], [screen.x + 183, screen.y - 19], [screen.x - 26, screen.y + 170], [screen.x + 237, screen.y + 190]].map(([x, y], i) =>
      inside(`lcd-ear-${i + 1}`, "front-board", "#efeab8", { plate: { path: circle(x, y, 14), holes: [circle(x, y, 5.5)], z: [-LCD, -LCD + 5] } })),
    // Its dark flex, with one chip on it, runs down to the board.
    inside("lcd-flex", "front-board", "#4a3a35", { plate: { path: rect(flex.x, flexTop, flex.width, 397 - flexTop), z: [-LCD, -LCD + 1.6] } },
      { art: [{ face: "front", box: [flex.x, flexTop, flex.width, 397 - flexTop], className: "part-board", markup: `<g transform="translate(${flex.x} ${flex.y})">${flexMarkup(flex)}</g>` }] }),
    inside("lcd-chip", "front-board", "#2b2937", { plate: { path: rect(sx - 21, 350, 42, 26, 2), z: [-LCD + 1.6, -LCD + 6] } },
      { art: [{ face: "front", box: [sx - 21, 350, 42, 26], markup: `<path fill="none" stroke="#5c5867" stroke-width="1.4" d="${rect(sx - 17.5, 353.5, 35, 19, 2)}"/><path fill="none" stroke="#8f8a9c" stroke-width="1.4" d="M${sx - 19} 374V352H${sx + 19}"/>${word("902", sx, 366.5, "600 10px/1 'IBM Plex Mono'", "#b9b6c2", { anchor: "middle" })}` }] }),
    // The speaker, with its magnet behind, and two yellow wires to the board.
    inside("speaker", "front-board", "#383544", { lathe: { axis: "z", profile: [[27, -55], [30, -52], [30, -34], [50, -34], [60, -28], [60, -18]] } }, {
      at: [317, 584, 0], art: [cone(60), { face: "back", box: [-60, -60, 120, 120], markup: '<circle r="30" fill="#cdb48c"/><circle r="25" fill="none" stroke="#a88d63" stroke-width="2"/><circle r="4" fill="#5c4a34"/><path d="M-13 -9H13M-9 11H9" stroke="#8a6f48" stroke-width="3"/><circle r="46" fill="none" stroke="#5c5867" stroke-width="2.4"/><circle r="55" fill="none" stroke="#5c5867" stroke-width="1.6"/>' }],
    }),
    ...[[0, "#f2c230"], [9, "#dba51d"]].map(([by, colour], i) => inside(`speaker-wire-${i + 1}`, "front-board", colour, { sweep: { points: [[338 - by * 1.7, 514, -41], [345 - by, 517, -36], [366 - by, 528, -33], [370 - by, 545, -33], [362 - by, 560, -36]], radius: 1.5 } })),
    // The copper shield stands off the front of the main board.
    inside("copper-shield", "main-board", "#d98558", { plate: { path: place(COPPER_SHIELD, DMG_FRONT_TRACE), z: [-BOARD, -BOARD + 4] } },
      { sides: "#a85f3b", art: [{ face: "front", box: [0, 0, WIDTH, HEIGHT], markup: main.front.base, className: "part-board" }] }),
    // The white ribbon between the boards: soldered to one, pushed into a socket on the other.
    inside("ribbon", "ribbon", "#f4f1e8", { sweep: { points: [[224, 62, -49.4], [224, 100, -50], [224, 132, -52], [224, 143, -55.5], [224, 147, -59.5], [224, 143, -63.5], [224, 132, -66.5], [224, 103, -69]], width: 132, thick: 1.4 } }, { sides: "#d5d0c2", art: TAPED([224, 60, 149, -70]), root: [224, 62, -49.4] }),
    // Its free end is stiffened with blue plastic, with a bare contact on every wire.
    inside("ribbon-tip", "ribbon", "#3b82c4", { plate: { path: rect(158, 93, 132, 12), z: [-69.9, -68.4] } }, { ink: false, sides: "#2f679c", art: ["front", "back"].map((face) => ({ face, box: [158, 93, 132, 12], markup: pins(21, 158, 132, 93, 9, "#d9d7de", 2.6) })) }),
    inside("ribbon-socket", "main-board", "#efe6d3", { plate: { path: rect(152, 92, 144, 14, 2), z: [-BOARD, -61] } },
      { sides: "#cfc5ae", art: [{ face: "front", box: [152, 92, 144, 14], markup: `<path fill="#d9cfb8" d="M156 94H292V98H156Z"/>${pins(21, 158, 132, 94, 4, "#4a4238", 2.4)}<path stroke="#fbf6e8" stroke-width="1.4" d="M155 101H293"/>` }] }),
    // The power board stands on its edge beside the batteries, and plugs into the main one.
    inside("power-board", "back", "#c98f45", { plate: { path: rect(40, 356, 4.4, 204), z: [-84, -56] } }, { sides: "#c98f45" }),
    inside("power-chip", "back", "#2b2937", { plate: { path: rect(44.4, 420, 8, 34), z: [-79, -61] } }),
    inside("power-cap", "back", "#383544", { lathe: { axis: "x", profile: [[8, 0], [8, 14], [7, 15]] } }, { at: [44.4, 534, -70] }),
    inside("power-coil", "back", "#d9793f", { lathe: { axis: "x", profile: [[6, 0], [6, 8]] } }, { at: [44.4, 487, -70] }),
    // Four wires from the main board down to the headphones, and two capacitors beside them.
    ...[["#23202c", 0], ["#23202c", 5], ["#23202c", 10], ["#f4f1e8", 15]].map(([colour, by], i) => inside(`jack-wire-${i + 1}`, "main-board", colour,
      { sweep: { points: [[60 + by, 340, -69], [58 + by, 352, -63], [57 + by, 390, -58], [58 + by, 470, -57], [65 + by, 510, -56], [98 + by * 1.8, 542, -55], [124 + by * 2.3, 566, -52], [124 + by * 2.3, 582, -50]], radius: 1.6 } })),
    ...[[598, 11.5], [624, 10]].map(([y, r], i) => inside(`jack-cap-${i + 1}`, "jack-board", "#2b2937", { lathe: { axis: "x", profile: [[r - 1.5, 24], [r, 26], [r, 61], [r - 1.5, 63]] } }, {
      at: [0, y, -JACK - 4 - r], art: [...["front", "back"].map((face) => ({ face, box: [24, -r, 39, 2 * r], markup: '<path fill="#a3a0aa" d="M26 -3H61V3H26Z"/><path stroke="#2b2937" stroke-width="1.6" d="M31 0H36M43 0H48M55 0H60"/><path stroke="#5c5867" stroke-width="1.4" d="M28 -7V7M59.5 -7V7"/>' })),
        { face: "left", box: [-r, -r, 2 * r, 2 * r], markup: `<circle r="${r - 2.5}" fill="#b9b6c2"/><path d="M-4 0H4M0 -4V4" stroke="#5c5867" stroke-width="1.4"/>` }],
    })),
    ...mat("mat-dpad", [circle(px, py, 57)], [[px, py - 41, 12], [px + 44, py, 12], [px, py + 41, 12], [px - 44, py, 12], [px, py, 7]], [LCD, 39, 30], ["#a9cfc3", "#7aa99b"]),
    ...mat("mat-ab", [pill((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, between + 72, 72, slant)], [[...a, 18], [...b, 18]], [LCD, 39, 30], ["#e6dfcd", "#bbb29c"]),
    ...mat("mat-meta", [select, start].map(([x, y]) => pill(x, y, 65, 32, -25)), [[...select, 10], [...start, 10]], [LCD, 39, 30], ["#c9c6cf", "#8f8a98"]),
    ...cells(batteries.map((cell) => ({ ...cell, at: 101 }))),
    ...boardPosts(posts.filter(([x, y]) => Math.hypot(x - 317, y - 584) > 70), "front-board", -6, LCD, 5.3), ...casePosts(CASE_SCREWS.dmg, 66, MM.dmg),
  ];
}
