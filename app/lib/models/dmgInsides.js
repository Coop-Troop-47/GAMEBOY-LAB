import { consoleInsides, COPPER_SHIELD, DMG_FRONT_TRACE, DMG_JACK_OUTLINE, DMG_LCD_OUTLINE, DMG_LCD_TRACE, flexMarkup, flexOf, REAL_DMG_TRACE } from "../consoleBoards";
import { board, boardPosts, casePosts, cells, cone, mat, place, TAPED } from "./insides";
import { word } from "./art";
import { CASE_SCREWS, MM } from "./controls";
import { blocks, circle, facing, pill, rect } from "./solid";

const WIDTH = 397, HEIGHT = 652;
const MAIN = "M190 80H1765V1245H1735V1330H1765V1595H190V1330H215V1240H190Z";
const LCD = 43, BOARD = 66 + 4, JACK = 51;
// A row of `count` contacts across `width`.
const pins = (count, x, width, y, high, colour, line) => `<path stroke="${colour}" stroke-width="${line}" d="${Array.from({ length: count }, (_, i) => `M${x + (i + .5) * width / count} ${y}v${high}`).join("")}"/>`;
const inside = (id, group, colour, shape, more = {}) => ({ id, group, layer: "inside", colour, ...shape, ...more });

// The power board stands on its edge beside the batteries, with a narrow end that passes the
// main board. Both faces are from photographs of a real one (b13rg.icecdn.tech/Gameboy_DMG):
// solder and small chips on the green side, tall parts on the brown one. Spots are [y, z].
const POWER = {
  x: 40, path: "M356 -54H560V-95H383V-69.5H356Z",
  joints: [[422.5, -70.8], [422.5, -85.1], [440.6, -67.9], [440.6, -86.9], [455.7, -67.5], [455.7, -86.5], [470.6, -70.3], [470.6, -83.3], [487, -67.1], [487, -85], [521.1, -65.6], [515, -69.4], [512.7, -74.9], [514.3, -81.2], [520.6, -84.6], [528.5, -65.8], [533.5, -75.7], [533, -81], [527.4, -85], [552.9, -64.7], [552.9, -82.4]],
  resistors: [[412.4, -77.7], [448.5, -63.1], [463.1, -74.5], [507.1, -66], [507.1, -77.8], [526.3, -75.4]], capacitors: [[478.9, -62.3], [546.1, -78.5]],
  chips: [[449.1, -78.1], [481.4, -77.2], [540.5, -64.7]],
};
function powerBoard() {
  const { x, path } = POWER, top = x + 4.4, box = [-95, 356, 41, 204];
  const across = (markup) => `<g transform="matrix(0 1 1 0 0 0)">${markup}</g>`;
  const dots = (spots, r, colour) => spots.map(([y, z]) => `<circle cx="${y}" cy="${z}" r="${r}" fill="${colour}"/>`).join("");
  const small = (spots, colour) => spots.map(([y, z]) => `<rect x="${y - 2}" y="${z - 5.5}" width="4" height="11" fill="#d9d7de"/><rect x="${y - 2.2}" y="${z - 3.4}" width="4.4" height="6.8" fill="${colour}"/>`).join("");
  const pads = [360.5, 367, 373.5, 380], legs = [[436, -72], [436, -87], [450.5, -72], [450.5, -87], [481, -72], [481, -87], [550, -69], [550, -85], [466, -77]];
  const lying = (id, y, z, r, half, colour, band) => inside(id, "back", colour, { lathe: { axis: "z", profile: [[r * .7, -half], [r, 1 - half], [r, half - 1], [r * .7, half]] } },
    { at: [top + r + .3, y, z], art: [{ face: "right", box: [-half, -r, 2 * half, 2 * r], markup: `<path stroke="${band}" stroke-width="1.8" d="M${half - 3} ${-r}V${r}"/>` }] });
  return [
    inside("power-board", "back", "#e0a04c", { mesh: () => blocks(facing.right(x), [{ path, w: [0, 4.4] }]) }, { sides: "#b57c38", art: [
      { face: "left", box, markup: across(`<path fill="#17865a" d="${path}"/><path fill="none" stroke="#0b5a3c" stroke-width="1.3" d="M385 -57H556V-92H387V-66M390 -75H408L416 -66H432L440 -73M390 -83H412L420 -90H470L482 -79H496M448 -62V-70H476V-62M488 -57V-92M505 -76H520V-62M512 -90L530 -70H545"/>
        ${dots(pads.map((y) => [y, -62]), 2.4, "#e0b35c")}${dots(Array.from({ length: 13 }, (_, i) => [409 + i * 6.4, -60.5]), 1.2, "#d9d7de")}${dots(POWER.joints, 2.5, "#d9d7de")}${small(POWER.resistors, "#2b2937")}${small(POWER.capacitors, "#d99a4e")}
        ${POWER.chips.map(([y, z]) => `<path stroke="#d9d7de" stroke-width="2" d="M${y - 3} ${z - 6}V${z}M${y + 3} ${z - 6}V${z}M${y} ${z}V${z + 6}"/><rect x="${y - 5}" y="${z - 3.2}" width="10" height="6.4" fill="#2b2937"/>`).join("")}`)
        + `<g transform="matrix(0 1 -1 0 0 0)">${word("ALPS", 390, 90.5, "800 7px/1 var(--font-mono)", "#0b3a28")}${word("DC CONV DMG", 498.5, 57.5, "600 5.4px/1 var(--font-mono)", "#d8efe2", { turn: 90 })}</g>` },
      { face: "right", box, markup: across(`${dots(legs, 3.4, "#b57c38")}${dots(legs, 1.5, "#d9d7de")}<path stroke="#d9d7de" stroke-width="1.3" d="M436 -72V-87M450.5 -72V-87M481 -72V-87M550 -69V-85"/><rect x="357" y="-67" width="25" height="7" fill="#d5d0c2"/>`) },
    ] }),
    inside("power-cap", "back", "#2b2937", { lathe: { axis: "x", profile: [[11, 0], [12, 1.5], [12, 18.5], [10.5, 20]] } },
      { at: [top, 413.5, -84], art: [{ face: "right", box: [-12, -12, 24, 24], markup: '<circle r="9.5" fill="#c9c7cf"/><path stroke="#8f8c99" stroke-width="1.4" d="M-6 0H6M0 -6V6"/>' }] }),
    inside("power-coil", "back", "#383544", { lathe: { axis: "x", profile: [[13, 0], [13, 3], [16, 3.5], [16, 14], [15, 15]] } },
      { at: [top, 521, -82], art: [{ face: "right", box: [-16, -16, 32, 32], markup: `<circle r="12.5" fill="#45414f" stroke="#23212d" stroke-width="1.5"/><circle r="2.4" fill="#23212d"/><g transform="matrix(0 -1 -1 0 0 0)">${word("231", 0, -4.5, "700 8px/1 var(--font-mono)", "#b9b6c2", { anchor: "middle" })}</g>` }] }),
    inside("power-bead", "back", "#c92f35", { lathe: { axis: "x", smooth: true, profile: [[2, 0], [4.8, 4], [5, 8], [3, 12], [0, 13]] } }, { at: [top, 466, -84] }),
    lying("power-diode-1", 436, -79.5, 2.5, 5, "#b5402a", "#2b2937"), lying("power-diode-2", 450.5, -79.5, 2.8, 6, "#d0572e", "#2b2937"),
    lying("power-diode-3", 481, -79.5, 2.6, 5, "#d0572e", "#4f9fd0"), lying("power-resistor", 550, -77, 3, 5.5, "#8fbf3a", "#2b2937"),
    // Four wires join it to the main board.
    ...pads.map((y, i) => inside(`power-wire-${i + 1}`, "back", i === 3 ? "#d8386a" : "#1d8f6a",
      { sweep: { points: [[top, y, -62], [top + 5, y - 1, -62], [top + 7 + i * .6, y - 5, -63], [top + 5, 353 + i, -65.5], [top - 1 + i * 3.8, 349, -69]], radius: 1.5 } })),
  ];
}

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
    ...powerBoard(),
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
