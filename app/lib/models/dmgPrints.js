import { badge, box, depths, inset, labPrint, moulded, onSide, pressed, raised, raisedLine, reversed, rim, sheen, streaks, verge, word } from "./art";
import { onRealLayout, SHELL_PRINTS } from "../shellPrints";

// Everything drawn flat on the Game Boy's case and lens: prints, stripes, ribs and the
// names moulded into the sides.
const ARIAL = "Arial, sans-serif";
const PRINT = "var(--print)";
const GROOVE = "var(--groove, #958d97)";
const SHINE = "var(--shine)";
// Clear plastic is cloudy where a name is sunk into it, so the name reads over what is behind.
const FROST = "var(--frost, none)";
export const bar = (x, y, width, height, colour) => `<path fill="${colour}" d="M${x} ${y}h${width}v${height}h${-width}z"/>`;

const PLACES = {
  real: {
    pill: 43, stripes: [[42, 63.5, 90], [313, 63.5, 38]], claim: [140, 70, .96], battery: [41.4, 171.3, .45],
    maker: [27, 338, 18.5, -.0925], name: [121.75, 338], tm: [247.3, 338], stamp: 145,
    letters: { b: [296.7, 497.9], a: [362.8, 468], turn: -24.4 }, under: 21.5,
  },
  upright: {
    pill: 47, stripes: [[44, 65.5, 101], [311, 65.5, 42]], claim: [150.9, 72, .56], battery: [41.2, 166.8, 0],
    maker: [27, 340, 17, -1.02], name: [106.9, 340], tm: [232.5, 340], stamp: 143,
    letters: { b: [291.1, 503], a: [350.6, 475], turn: -25 }, under: 19.5,
  },
  wide: {
    pill: 47, stripes: [[196, 34.5, 100.2], [461.9, 34.5, 42.1]], claim: [302.2, 41, .56], battery: [190.2, 137.8, 0],
    maker: [24, 50, 13, -.78], name: [86, 50, 20], letters: { b: [590.3, 215], a: [666.4, 179.5], turn: -25 }, under: 21,
  },
};

const top = (pill) => [
  bar(0, 29, 397, 3, GROOVE), bar(0, 32, 397, 2, SHINE),
  bar(27.8, 0, 3.2, 29, GROOVE), bar(31, 0, 2, 29, SHINE), bar(361.3, 0, 3.2, 29, GROOVE), bar(364.4, 0, 2, 29, SHINE),
  `<path fill="${FROST}" d="${box(pill, 9, 87, 14, 7)}"/>`,
  `<g transform="translate(1 1)"><path fill="${SHINE}" fill-rule="evenodd" d="${box(pill, 9, 87, 14, 7)}${box(pill - 1, 8, 87, 14, 7)}"/></g>`,
  rim(box(pill, 9, 87, 14, 7), ["var(--groove, #b7b0b4)", 1, 2], ["none", 0]),
  word("◀ OFF • ON ▶", pill + 6, 19.5, "900 10px/1 'Space Grotesk', sans-serif", "var(--stamp, var(--groove, #918992))", { spacing: .96, shadow: [SHINE, 1, 1] }),
].join("");

// The recess over the headphone socket, with its two ribs of plastic.
const phones = (x) => {
  const floor = "var(--recess, #cdc9c5)", wall = "var(--groove, #a39ba0)", ink = "var(--stamp, var(--groove, #a39ba0))", shape = box(x, 620, 65, 16, 8);
  return [
    `<path fill="${SHINE}" fill-rule="evenodd" transform="translate(1 1)" d="${shape}${box(x - 1, 619, 65, 16, 8)}"/><path fill="${floor}" d="${shape}"/>`,
    rim(shape, ["var(--groove, #aaa2a9)", 1], ["none", 0]),
    ...[32, 41.5, 51].map((at) => bar(x + at, 636, 1, 9, wall) + bar(x + at + 1, 636, 3, 9, floor) + bar(x + at + 4, 636, 1, 9, SHINE)),
    `<g transform="translate(${x + 5} 623) scale(.8333)"><path fill="none" stroke="${ink}" stroke-width="1.6" d="M1 9V6a5 5 0 0 1 10 0v3M3 6v5m6-5v5"/></g>`,
    word("PHONES", x + 17.4, 631.2, `800 9px/1 ${ARIAL}`, ink, { spacing: .36, shadow: [SHINE, 0, 1] }),
  ].join("");
};

// The dark inside of a speaker slot, lit along its right edge.
export const slotArt = ({ slots, slot: [long, tilt] }) => slots.map(([x, y]) => {
  const shape = box(-4, -long / 2, 8, long, 4);
  return `<g transform="translate(${x} ${y}) rotate(${tilt})"><path fill="var(--groove, #817785)" d="${shape}"/>${rim(shape, ["var(--hole, #3b3347)", 3, 4], ["none", 0])}</g>`;
}).join("");

// The sideways case has a shallower strip along its top.
const strip = [
  bar(0, 15, 700, 2, GROOVE), bar(0, 17, 700, 1.6, SHINE),
  ...[50.6, 636].flatMap((x) => [bar(x, 0, 5.4, 15, GROOVE), bar(x + 5.4, 0, 3, 15, SHINE)]),
  `<path fill="${FROST}" d="${box(47, 1.6, 80.6, 12.8, 6.4)}"/>`,
  `<g transform="translate(.8 .8)"><path fill="${SHINE}" fill-rule="evenodd" d="${box(47, 1.6, 80.6, 12.8, 6.4)}${box(46.2, .8, 80.6, 12.8, 6.4)}"/></g>`,
  rim(box(47, 1.6, 80.6, 12.8, 6.4), ["var(--groove, #b7b0b4)", 1, 2], ["none", 0]),
  word("◀ OFF • ON ▶", 53, 11.2, "900 9px/1 'Space Grotesk', sans-serif", "var(--stamp, var(--groove, #918992))", { spacing: .86, shadow: [SHINE, 1, 1] }),
].join("");

export function frontArt({ form, rubber: [long, high] = [53, 16], outline, cuts, face = outline, shell, select, start, lens, tray, slots = [], slot }) {
  const at = PLACES[form], wide = form === "wide", plain = shell === "heart";
  const print = SHELL_PRINTS[shell]?.case;
  const letter = (name, [x, y]) => word(name, x, y, "12.3px/1 'Lab Squared'", PRINT, { turn: at.letters.turn });
  const under = (name, [x, y]) => `<g transform="translate(${x} ${y}) rotate(-25)">${word(name, 0, at.under + 3.4, "9px/1 'Lab Squared'", PRINT, { anchor: "middle" })}</g>`;
  // Everything set into the case has a line of light below it.
  const set = (x, y, turn, shape, dx, dy, colour = SHINE) => `<path fill="${colour}" transform="translate(${x} ${y}) rotate(${turn}) translate(${dx} ${dy})" d="${shape}"/>`;
  return [
    shell !== "lab" ? "" : wide ? labPrint("settled", [700, 300]) : labPrint("settled", [397, 652], [40, 594]),
    set(0, 0, 0, lens, 0, 2.6), set(tray[0], tray[1], tray[4], box(-tray[2] / 2, -tray[3] / 2, tray[2], tray[3], tray[3] / 2), .25, 1.9),
    ...[select, start].flatMap(([x, y]) => [set(x, y, -25, box(-long / 2 - 3, -high / 2 - 3, long + 6, high + 6, high / 2 + 3), 0, 1, "#ffffff77"), set(x, y, -25, box(-long / 2 - 2, -high / 2 - 2, long + 4, high + 4, high / 2 + 2), 0, 0, "#34243333")]),
    // Light along the crease where the corner over the speaker slopes back. The corner itself is in shade.
    verge(outline, face, wide ? "" : `<path fill="color-mix(in srgb, var(--plastic-shadow) 7%, transparent)" d="M224 652.6L397 562.6V653H224Z"/>${slots.map(([x, y]) => set(x, y, slot[1], box(-4, -slot[0] / 2, 8, slot[0], 4), 1, 2)).join("")}<path fill="none" stroke="${SHINE}" stroke-width="2.4" opacity=".68" d="M224 652.6L397 562.6"/>`),
    depths(outline, cuts), sheen(outline, wide ? [700, 300] : [397, 652]),
    !print ? "" : wide ? badge(print, [530, 24, 158, 66], SHELL_PRINTS[shell].badge, ' preserveAspectRatio="xMinYMin"') : form === "real" ? onRealLayout("dmg", print) : print,
    wide ? strip : top(at.pill),
    ...(plain ? [] : [
      word("Nintendo", at.maker[0], at.maker[1], `900 ${at.maker[2]}px/1 'Archivo Black', sans-serif`, PRINT, { spacing: at.maker[3] }),
      word("GAME BOY", at.name[0], at.name[1], `${at.name[2] ?? 29.6}px/1 'Lab Original'`, PRINT),
      wide ? "" : word("TM", ...at.tm, `800 8px/1 ${ARIAL}`, PRINT),
      letter("B", at.letters.b), letter("A", at.letters.a),
      under("SELECT", select), under("START", start),
    ]),
    wide ? "" : phones(at.stamp),
  ].join("");
}

export function lensArt({ form, path, box: area, lamp: [lx, ly], window: [wx, wy, ww, wh] }) {
  const at = PLACES[form], cream = "var(--bezel-ink, #fff5ee)";
  return [
    streaks(path, area, [["#ffffff16", 0, .2], ["#ffffff0d", .23, .28]]),
    rim(path, ["#ffffff30", 5], ["#201c3750", 6]),
    ...at.stripes.map(([x, y, long]) => bar(x, y, long, 2, "var(--stripe, #cb3063)") + bar(x, y + 5, long, 2, "var(--stripe, #2a2663)")),
    word("DOT MATRIX WITH STEREO SOUND", at.claim[0], at.claim[1], `700 8px/1 ${ARIAL}`, cream, { spacing: at.claim[2] }),
    word("BATTERY", at.battery[0], at.battery[1], `800 7.5px/1 ${ARIAL}`, "var(--lettering)", { spacing: at.battery[2] }),
    `<circle cx="${lx}" cy="${ly + 1}" r="6" fill="#ffffff75"/><circle cx="${lx}" cy="${ly}" r="6" fill="#37253c"/>`,
    `<rect x="${wx - ww / 2 - 1}" y="${wy - wh / 2 - 1}" width="${ww + 2}" height="${wh + 2}" rx="1.2" fill="none" stroke="#292c32" stroke-width="2"/>`,
  ].join("");
}

// The grip ribs run right round the back half: along both sides, round the corners and
// across the battery cover.
const RIBS = Array.from({ length: 13 }, (_, i) => 305 + i * 15);
const ribs = (lines) => `<path fill="none" stroke="color-mix(in srgb, var(--back, var(--case)), var(--shine) 60%)" stroke-width="4" d="${lines}"/>
  <path fill="none" stroke="var(--back-edge, var(--edge))" stroke-width="3" transform="translate(0 4)" d="${lines}"/>`;
// The well of a screw is the case's own plastic, darker towards the bottom.
export const well = ([x, y]) => `<circle cx="${x}" cy="${y}" r="12" fill="color-mix(in srgb, var(--back, var(--case)) 72%, var(--plastic-shadow))"/><circle cx="${x}" cy="${y}" r="10" fill="color-mix(in srgb, var(--back, var(--case)) 60%, var(--plastic-shadow))"/>`;

export const seam = (d) => `<path fill="none" stroke="var(--back-edge, var(--edge))" stroke-width="3" d="${d}"/>`;
export const outlined = (shape, fill, stroke = "var(--pen)") => shape.replace("/>", ` fill="${fill}" stroke="${stroke}" stroke-width="2"/>`);
const MONO = "var(--font-mono)";
const RATING = ["MODEL NO. DMG-01", "© 1989 Nintendo", "RATING : DC6V  0.7W", "BATTERY : SUM-3 (AA,R6) ×4", "PAT. PEND.   MADE IN JAPAN"];

export const DOOR = "var(--back-film, var(--door, color-mix(in srgb, var(--back, var(--case)) 92%, #ffffff)))";
export function backArt(wells) {
  const cut = RIBS.map((y, i) => (i < 4 ? `M0 ${y}H157M240 ${y}H397` : `M0 ${y}H50M347 ${y}H397`)).join("");
  return reversed(397, [
    seam("M131.5 16V91M265.5 16V91M46 296V118Q46 109 55 109H342Q351 109 351 118V296"),
    outlined('<rect x="139.5" y="157" width="118" height="23" rx="2"/>', "#f3efe1", "var(--edge)"),
    word("G00000000", 198.5, 174, `600 16px/1 ${MONO}`, "#393642", { spacing: 2, anchor: "middle" }),
    `<g transform="translate(198.5 194)"><rect x="-97" width="194" height="86" rx="2" fill="none" stroke="var(--edge)" stroke-width="2"/>
      ${RATING.map((line, i) => word(line, -90, 14 + i * 13, `600 9px/1 ${MONO}`, "var(--moulded-ink, var(--back-edge, var(--edge)))", { shadow: ["#fff6", 0, 1] })).join("")}
      <path d="M-90 73H88M-90 78H84M61 36H89V58H61Z" fill="none" stroke="var(--edge)" stroke-width="2"/></g>`,
    ribs(cut), ...wells.map(well),
  ].join(""));
}

export const doorArt = () => reversed(397, ribs(RIBS.slice(4).map((y) => `M58 ${y}H339`).join("")));

// Side art runs across both halves, so each half is given the whole of it. Shapes, sizes and
// words are from straight photographs of both sides, scaled to the case: b13rg.icecdn.tech
// /Gameboy_DMG, and "Геймбой (левая боковина)" on Wikimedia Commons. The parting line is 66 back.
const LINE = 66;
const groove = bar(-66, 28.5, 70, 3, GROOVE) + bar(-66, 31.5, 70, 1, SHINE);
const sideRibs = ribs(RIBS.map((y) => `M-69 ${y}h-60`).join(""));
export const sideArt = {
  left: ({ contrast: [cy], dc: [dy, dz] }) => groove + sideRibs
    + onSide("left", cy, 0, inset(`M-42 ${LINE}V30Q-42 25 -37 25H37Q42 25 42 30V${LINE}`) + raised("CONTRAST", 0, 37, 10, .8) + supply)
    + onSide("left", dy, dz, `<path d="${ARCH}Z" fill="var(--edge)" opacity=".18"/>${pressed(ARCH)}`),
  right: ({ link: [ly, lz], volume: [vy] }) => groove + sideRibs
    + onSide("right", ly, lz, moulded("EXT. CONNECTOR", 90, lz + LINE - 9.5))
    + onSide("right", vy, 0, inset(`M-38 ${LINE}V109Q-38 114 -33 114H33Q38 114 38 109V${LINE}`) + moulded("VOL", 50, LINE - 9.5, true)),
};
// The recess of the power socket is an arch, open towards the back.
const ARCH = "M-18.5 14V0A18.5 18.5 0 0 1 18.5 0V14";
// The panel behind the contrast wheel: which supplies fit, an arrow to their socket, and
// which way round its plug is wired.
const supply = inset(`M-54.5 ${LINE}V79Q-54.5 87.5 -46 87.5H46Q54.5 87.5 54.5 79V${LINE}`)
  + raised("USE ONLY DMG-03.-05", 0, 76.6, 7.4, 1)
  + raisedLine("M-51 81.5L-46 79V84ZM-43.5 79V84M-41 79V84M-38.5 79V84M-36 79V84M-33.5 79V84", 1) + raised("DC6V", -19, 84.3, 7.4, 1)
  + raisedLine("M1 81.5A3.5 3.5 0 1 0 8 81.5A3.5 3.5 0 1 0 1 81.5M2.5 81.5H6.5M4.5 79.5V83.5M8 81.5H12M18.5 79.300A3.300 3.300 0 1 0 18.5 83.700M15.5 81.5H23M23 81.5A3.5 3.5 0 1 0 30 81.5A3.5 3.5 0 1 0 23 81.5M24.5 81.5H28.5", 1);
// The dished moulding behind a wheel, where the thumb rides, and the collar of the socket.
export function scoop(long, deep) {
  const x = long / 2, y = deep / 2;
  const d = `M${-x - 3} ${y}Q${-x - 2} ${y + 13} ${9 - x} ${y + 13}H${x - 9}Q${x + 2} ${y + 13} ${x + 3} ${y}`;
  return `<path d="${d}Z" fill="var(--shine)" opacity=".3"/>${pressed(d)}`;
}
export function collar(long, deep) {
  const x = long / 2, y = deep / 2;
  return pressed(`M${-x - 4} ${-y}V${y - 5}L${5 - x} ${y + 3}H${x - 5}L${x + 4} ${y - 5}V${-y}`);
}
