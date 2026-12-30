import { casePath, DMG_FACE } from "../caseShape";
import { wideParts } from "./wide";
import { flush, rim } from "./art";
import { button, DMG_TONES, doorScrews, dpad, lamp, lampGlow, lampLegs, rubber, screw } from "./controls";
import { dmgInsides } from "./dmgInsides";
import { backArt, DOOR, doorArt, frontArt, lensArt, sideArt, slotArt } from "./dmgPrints";
import { blocks, caseBack, caseFront, circle, cross, facing, lensPath, mouth, panel, pill, polygon, rect, slotIn, turned } from "./solid";

// The Game Boy, in shell units: 397 wide is 90 mm. Where each part sits on the face
// matches the drawn console. Depths come from Nintendo's outer sizes and photographs of
// the parts. They are listed, with their sources, in docs/workbench.md.
const WIDTH = 397, HEIGHT = 652;
const SEAM = 66, NICK = [26, 34];
const PROFILE = [[0, 121], [105, 121], [112, 136], [124, 141], [566, 141], [590, 141], [608, 140], [619, 138], [628, 133], [634, 128], [637, 121], [652, 121]];
const SLOT = { from: 72, to: 325, foot: 109, floor: 86 };

const LAYOUTS = {
  real: {
    outline: casePath("dmg"),
    lens: { box: [29, 51, 338, 255], corners: [11, 11, 50, 11] },
    window: [198, 178.5, 217, 196], lamp: [54, 150],
    dpad: [81, 444, 102], tray: [309.5, 435.4, 140, 72, -24.4], b: [277.6, 451.4], a: [342.1, 422.7], cap: 23.4,
    select: [144.5, 541], start: [212.5, 541],
    slots: [[266.4, 609], [286.3, 598.6], [306.3, 588.2], [326.2, 577.8], [346.2, 567.4], [366.1, 557]], slot: [66, -27.5],
  },
  upright: {
    outline: "M15 0H382A15 15 0 0 1 397 15V26L394 26.5V33.5L397 34V566A85 86 0 0 1 312 652H10A10 10 0 0 1 0 642V34L3 33.5V26.5L0 26V15A15 15 0 0 1 15 0Z",
    face: "M15 0H382A15 15 0 0 1 397 15V566A85 86 0 0 1 312 652H10A10 10 0 0 1 0 642V15A15 15 0 0 1 15 0Z",
    lens: { box: [30, 53, 337, 254], corners: [12, 12, 46, 12] },
    window: [198.5, 180, 217, 196], lamp: [58.5, 149],
    dpad: [79.5, 443.5, 99], tray: [309, 440, 140, 72, -25], b: [277.3, 454.8], a: [340.7, 425.2], cap: 21,
    select: [141.5, 539], start: [209.5, 539],
    slots: [[260, 611], [279.6, 601], [299.2, 591], [318.8, 581], [338.4, 571], [358, 561]], slot: [64, -27],
  },
};
const middle = ([x, y, width, height]) => rect(x - width / 2, y - height / 2, width, height);
// The corner over the speaker slopes back from a crease that runs from (224,652) up to
// (397,562). Its face drops this much for every unit past it.
const past = (x, y) => (x - 224) * 90 / 173 + y - 652;
const FALL = .34;

// Sockets and wheels in the sides: how far down, and how far behind the face.
const LINK = [128, -84], VOLUME = [228, -76], CONTRAST = [200, -51], DC = [118, -86], SWITCH = [68, -75.5];
// The headphone socket is on the parting line, half in each half of the case.
const PHONES = { x: 189, z: -SEAM, r: 12.5 };
// The screws all sit at one depth, so the lower two are deeper in the thicker part.
const SCREWS = [[33, 80], [360, 80], [33, 300], [360, 300]], WELL = { r: 11, sink: 10 };

// The battery door and the finger notch over it.
const HATCH = { x: [50, 347], y: [354, 632], notch: { x: [161, 236], y: [299, 354] } };
const PLASTIC = "var(--back-film, var(--back, var(--case)))";
// Where today's drawing has its picture, 3 mm behind the lens.
const LEAN = [0, 2.9];
const PICTURE = [215, 194], GLASS = -13;
const SIDE_BOX = [-130, 0, 130, HEIGHT];

function outside(form, shell) {
  const at = LAYOUTS[form] ?? LAYOUTS.real;
  const lens = lensPath(at.lens), [dx, dy, size] = at.dpad;
  const scale = size / 100;
  const tray = pill(...at.tray);
  const plain = (path) => ({ path, plain: true });
  const pad = cross(dx, dy, 98 * scale, 32 * scale, 3 * scale, 3 * scale), pills = [at.select, at.start].map(([x, y]) => pill(x, y, 53, 16, -25));
  const edges = flush(pad) + pills.map((path) => flush(path)).join("");
  const back = caseBack({
    path: at.outline, nick: NICK, profile: PROFILE, seam: SEAM, round: 10, slot: SLOT, door: HATCH, wells: SCREWS.map(([x, y]) => ({ x, y, ...WELL })), width: WIDTH, height: HEIGHT,
    sideHoles: [
      { wall: "right", path: mouth(LINK, 60, 31, 7) },
      { wall: "right", path: rect(VOLUME[0] - 27, -87.5, 54, 21, 2) },
      { wall: "left", path: circle(...DC, 10) },
      { wall: "top", path: slotIn(SWITCH, 52, 18, 3) },
    ],
    sockets: [PHONES],
  });
  const cloth = polygon([[-62, -36], [62, -36], [62, 36], [-62, 36]].map((p) => turned((at.slots[0][0] + at.slots[5][0]) / 2, (at.slots[0][1] + at.slots[5][1]) / 2, at.slot[1])(...p)));
  const sides = ["left", "right"].map((face) => ({ face, box: SIDE_BOX, markup: sideArt[face]({ link: LINK, volume: VOLUME, contrast: CONTRAST, dc: DC }) }));
  return [
    {
      id: "case-front", layer: "case", colour: "var(--film, var(--case))", clear: true, outline: at.outline,
      mesh: caseFront({
        path: at.outline, nick: NICK, seam: SEAM, round: 3, past, fall: FALL, width: WIDTH, height: HEIGHT,
        holes: [plain(lens), plain(pad), plain(tray), ...pills.map(plain),
          ...at.slots.map(([x, y]) => plain(pill(x, y, at.slot[0], 8, 90 + at.slot[1])))],
        sideHoles: [
          { wall: "left", path: slotIn(CONTRAST, 54, 19) },
        ],
        sockets: [PHONES],
      }),
      art: [
        { face: "front", box: [0, 0, WIDTH, HEIGHT], markup: frontArt({ ...at, face: at.face ?? DMG_FACE, edges, form, shell, lens, cuts: [lens, pad, tray, ...pills] }) },
        ...sides,
      ],
    },
    {
      id: "case-back", layer: "case", colour: PLASTIC, clear: true, mesh: back.mesh,
      art: [{ face: "back", box: [0, 0, WIDTH, HEIGHT], markup: backArt(SCREWS) }, ...sides],
    },
    // The door drops into its opening with a gap all round, on a lip that rests inside.
    { id: "battery-door", layer: "case", colour: DOOR, clear: true, mesh: panel(back.depth, { x: [52, 345], y: [356, 630], inner: -6, outer: 0 }), art: [{ face: "back", box: [50, 354, 297, 278], markup: doorArt() }] },
    { id: "door-lip", layer: "case", colour: "var(--door-film, color-mix(in srgb, var(--back, var(--case)) 62%, var(--plastic-shadow)))", clear: true, ink: false, mesh: panel(back.depth, { x: [47, 350], y: [296, 634], inner: -12, outer: -9 }) },
    { id: "door-latch", layer: "case", colour: DOOR, clear: true, mesh: panel(back.depth, { x: [184, 213], y: [326, 356], inner: -7, outer: -2 }) },
    {
      id: "button-tray", layer: "case", colour: "var(--recess, #c9c2c5)", clear: true, ink: false,
      plate: { path: tray, z: [-10, -3], holes: [at.b, at.a].map(([x, y]) => circle(x + LEAN[0] / 2, y + LEAN[1] / 2, at.cap)) },
      art: [{ face: "front", box: [230, 360, 167, 160], markup: `<g transform="translate(${at.tray[0]} ${at.tray[1]}) rotate(${at.tray[4]})">${rim(pill(0, 0, at.tray[2], at.tray[3]), ["var(--groove, #a59da6)", 2, 4], ["none", 0])}</g>${[at.b, at.a].map(([x, y]) => flush(circle(x + LEAN[0] / 2, y + LEAN[1] / 2, at.cap))).join("")}` }],
    },
    {
      id: "lens", layer: "outside", colour: "var(--lens, #6a6679)", plate: { path: lens, z: [-5, .4], holes: [middle(at.window), { path: circle(...at.lamp, 3.9), plain: true }] },
      art: [{ face: "front", box: at.lens.box, markup: lensArt({ form, path: lens, box: at.lens.box, lamp: at.lamp, window: at.window }) }, lampGlow(at.lamp)],
    },
    // The running game goes on the front of this, and the glass round it is black.
    { id: "screen", layer: "outside", live: true, colour: "#121719", plate: { path: middle([at.window[0], at.window[1], ...PICTURE]), z: [GLASS - .4, GLASS] } },
    // It runs on behind the lens, so nothing inside the case shows past the picture as the console turns.
    { id: "screen-surround", layer: "outside", colour: "#121719", plate: { path: rect(at.lens.box[0] + 5, at.window[1] - 111, at.lens.box[2] - 10, 222), z: [GLASS - 3, GLASS - .4], holes: [circle(...at.lamp, 7)] } },
    // The battery light, right behind its hole and standing on the board by two legs.
    lamp(at.lamp),
    ...lampLegs(at.lamp, -43), ...dmgInsides(form === "upright" ? form : "real", at),
    // Dark cloth over the front of the speaker.
    { id: "speaker-cloth", layer: "outside", colour: "var(--cloth, var(--hole, #3b3347))", clear: true, ink: false, plate: { path: cloth, z: [-17, -16] }, art: [{ face: "front", box: [230, 530, 167, 122], markup: slotArt(at) }] },
    dpad(at.dpad),
    button("b", at.b, at.cap, LEAN, DMG_TONES), button("a", at.a, at.cap, LEAN, DMG_TONES),
    rubber("select", at.select, [53, 16, -25], [.9, -2], "#898592"), rubber("start", at.start, [53, 16, -25], [.9, -2], "#898592"),
    // A thumb wheel is one piece: its rim comes out through the slot in the side.
    { id: "volume", layer: "outside", at: [367, VOLUME[0], 0], colour: "#34313f", sides: "#23212d", lathe: { axis: "z", notches: 60, profile: [[36, -85.5], [36, -67.5]] } },
    { id: "contrast", layer: "outside", at: [30, CONTRAST[0], 0], colour: "#34313f", sides: "#23212d", lathe: { axis: "z", notches: 60, profile: [[36, -59.5], [36, -41.5]] } },
    {
      id: "power-switch", layer: "outside", colour: "#36354a", sides: "#23212d",
      mesh: blocks(facing.top, [{ path: rect(43, -83, 50, 16, 2), w: [-14, -8] },
        ...[0, 1, 2, 3, 4].map((i) => ({ path: rect(45 + i * 5, -81, 4.95, 12), w: [-8, i % 2 ? 1 : 3] }))]),
    },
    {
      id: "link-port", layer: "outside", colour: "#a4a2a8", sides: "#1a1921",
      mesh: blocks(facing.right(WIDTH), [
        { path: mouth(LINK, 60, 31, 7), holes: [mouth(LINK, 54, 25, 6)], w: [-26, -1] },
        { path: mouth(LINK, 60, 31, 7), w: [-30, -26.05] },
      ]),
    },
    { id: "link-tongue", layer: "outside", colour: "#3a3844", mesh: blocks(facing.right(WIDTH), [{ path: slotIn(LINK, 37, 6, 1), w: [-26, -4] }]) },
    {
      id: "dc-port", layer: "outside", colour: "var(--shade)", sides: "#23212d",
      mesh: blocks(facing.left, [{ path: circle(...DC, 13), holes: [circle(...DC, 8)], w: [-24, -8] }, { path: circle(...DC, 13), w: [-28, -24.05] }]),
    },
    { id: "dc-pin", layer: "outside", colour: "#b2a082", mesh: blocks(facing.left, [{ path: circle(...DC, 2.5), w: [-24, -6] }]) },
    // The headphone socket is on the far side of its little board, and its barrel fills the opening.
    {
      id: "phones-port", layer: "outside", colour: "#34313f", sides: "#23212d",
      mesh: blocks(facing.bottom(HEIGHT), [
        { path: circle(PHONES.x, PHONES.z, 11.6), holes: [circle(PHONES.x, PHONES.z, 6.6)], w: [-18, .3] },
        { path: circle(PHONES.x, PHONES.z, 11.6), w: [-18.4, -18.05] },
        { path: rect(PHONES.x - 25, -80, 50, 24.8, 1.5), w: [-44, -18.45] },
      ]),
    },
    ...SCREWS.map(([x, y], i) => screw(i + 1, x, y, back.depth(y) - WELL.sink, 34)), ...doorScrews([[44, 612], [292, 612]], 118, 60),
  ];
}

// What each part leaves with when the console is taken apart.
const GROUPS = {
  "case-front": "face", "button-tray": "face", "speaker-cloth": "face", "screen-surround": "front-board", lamp: "front-board", "lamp-leg-1": "front-board", "lamp-leg-2": "front-board",
  contrast: "front-board", volume: "main-board", "power-switch": "main-board", "link-port": "main-board", "link-tongue": "main-board",
  "dc-port": "main-board", "dc-pin": "main-board", "phones-port": "jack-board", "case-back": "back", "battery-door": "back", "door-lip": "back", "door-latch": "back",
};
export const dmgParts = ({ form = "real", shell = "grey" } = {}) => (form === "wide" ? wideParts("dmg", shell) : outside(form, shell)).map((part) => ({ group: GROUPS[part.id] ?? part.id, ...part }));
