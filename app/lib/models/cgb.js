import { flush, rim } from "./art";
import { backArt, doorArt, frontArt, LAMP_ON_BALL, lensArt, sideArt } from "./cgbPrints";
import { cgbInsides } from "./cgbInsides";
import { DOOR } from "./dmgPrints";
import { button, CGB_PAD, CGB_TONES, doorScrews, dpad, lamp, lampGlow, lampLegs, rubber, screw } from "./controls";
import { blocks, caseBack, caseFront, circle, cross, facing, mouth, panel, pill, rect, slotIn } from "./solid";
import { wideParts } from "./wide";
import { casePath, CGB_LENS } from "../caseShape";

// The Game Boy Color, in shell units: 358 wide is 78 mm. See dmg.js.
const WIDTH = 358, HEIGHT = 612, SEAM = 30;
const PROFILE = [[0, 59], [99, 59], [107, 83], [114, 90], [124, 92], [280, 92], [304, 94], [360, 108], [406, 120], [442, 125], [469, 126], [496, 124],
  [525, 118], [552, 109], [565, 103], [578, 94], [584, 85], [589, 75], [592.5, 67], [594, 59], [612, 59]];
const LINK = [155, -45], VOLUME = [222, -42], POWER = [168, -40.5], EYES = [78, -11.5];
const GLASS = -11, LEAN = [0, 2.4];
// In the underside, behind the parting line: headphones, then the 3 volt supply.
const SOCKETS = [{ x: 199, z: -45, r: 9 }, { x: 146, z: -45, r: 6.5 }];
// How far down the screws sit is an estimate: deep enough to shade them, and still seen at an angle.
const SCREWS = [[26, 66], [332, 66], [26, 267], [332, 267]], WELL = { r: 11, sink: 10 };
const HATCH = { x: [27, 331], y: [334, 524], notch: { x: [146, 212], y: [524, 537] } };
// The buttons reach back this far, to the rubber mats.
const DEEP = 20;

// The path of the real lens, moved from its own corner to its place on the case.
const LENS = CGB_LENS.replace(/([MLHVA])([^A-Z]*)/g, (_, kind, rest) => {
  const n = rest.trim().split(/[ ,]+/).map(Number);
  if (kind === "H") return `H${n[0] + 20}`;
  if (kind === "V") return `V${n[0] + 27}`;
  const [x, y] = n.splice(-2);
  return `${kind}${[...n, x + 20, y + 27].join(" ")}`;
});
// Upright columns of holes whose rows climb to the right. The corners are left out.
const holes = (place, columns = 8) => Array.from({ length: columns * 8 }, (_, i) => [i % columns, Math.floor(i / columns)])
  .filter(([c, r]) => !((c === 0 || c === columns - 1) && (r === 0 || r === 7)))
  .map(([c, r]) => ({ at: place(c, r).map((v) => +v.toFixed(2)), blind: columns === 8 && (c + r) % 2 === 0 }));

const LAYOUTS = {
  real: {
    outline: casePath("cgb"), lens: LENS, lensBox: [20, 27, 318, 282], window: [179, 152.9, 208, 188], picture: [202, 182], lamp: [34, 111], ball: [34.5, 116],
    dpad: [72.5, 409, 92], b: [240.5, 420], a: [305.5, 399.4], cap: 21.4, select: [153, 513], start: [207, 513], size: [34, 14],
    // On the real one every other hole is blind.
    holes: holes((c, r) => [264.7 + c * 10.08, 517.2 + r * 10.1 - c * 1.87]), speaker: [300, 546],
  },
  upright: {
    outline: "M14 0H344A14 14 0 0 1 358 14V576A175.4 36 0 0 1 182.6 612H175.4A175.4 36 0 0 1 0 576V14A14 14 0 0 1 14 0Z",
    lens: "M30 25H328A10 10 0 0 1 338 35V293A146.3 14 0 0 1 191.7 307H166.3A146.3 14 0 0 1 20 293V35A10 10 0 0 1 30 25Z", lensBox: [20, 25, 318, 282],
    window: [179, 146.2, 206, 186.4], picture: [196, 176.4], lamp: [39, 116], ball: [34.5, 114],
    dpad: [74, 408, 86], b: [240, 418.9], a: [304, 398.2], cap: 21, select: [152.5, 511], start: [205.5, 511], size: [35, 14],
    holes: holes((c, r) => [273.05 + c * 10.28 - r * 3.94, 496.25 + c * 3.95 + r * 10.26], 7), speaker: [290, 544],
  },
};

const middle = ([x, y, width, height], r = 0) => rect(x - width / 2, y - height / 2, width, height, r);

function outside(form, shell) {
  const at = LAYOUTS[form] ?? LAYOUTS.real, { outline, window: glass, size } = at, [dx, dy, wide] = at.dpad;
  const light = LAMP_ON_BALL.includes(shell) ? at.ball : at.lamp, side = wide / 92;
  const open = at.holes.filter((hole) => !hole.blind).map((hole) => hole.at), blind = at.holes.filter((hole) => hole.blind).map((hole) => hole.at);
  const pad = cross(dx, dy, 90.2 * side, 29.4 * side, 2.8 * side, 2.8 * side), caps = [at.a, at.b].map(([x, y]) => circle(x + LEAN[0] / 2, y + LEAN[1] / 2, at.cap)), pills = [at.select, at.start].map((spot) => pill(...spot, ...size));
  const edges = flush(pad) + [...caps, ...pills].map((path) => flush(path)).join("");
  const back = caseBack({
    path: outline, profile: PROFILE, seam: SEAM, round: 9, slot: { from: 52, to: 306, foot: 104, floor: 48 }, door: HATCH, wells: SCREWS.map(([x, y]) => ({ x, y, ...WELL })), width: WIDTH, height: HEIGHT,
    sideHoles: [{ wall: "left", path: mouth(LINK, 48, 27, 6) }, { wall: "left", path: slotIn(VOLUME, 43, 13) }, { wall: "right", path: slotIn(POWER, 70, 18, 3) }],
    sockets: SOCKETS, foot: 594.4,
  });
  const sides = ["left", "right"].map((face) => ({ face, box: [-130, 0, 130, HEIGHT], markup: sideArt[face]({ link: LINK, volume: VOLUME, power: POWER }) }));
  return [
    {
      id: "case-front", layer: "case", colour: "var(--film, var(--case))", clear: true, outline,
      mesh: caseFront({
        path: outline, seam: SEAM, round: 3, width: WIDTH, height: HEIGHT,
        // Each button fills its hole, and its own line is the only one round it.
        holes: [...[at.lens, pad, ...caps, ...pills].map((path) => ({ path, plain: true })), ...open.map((spot) => ({ path: circle(...spot, 2.5), plain: true }))],
        sideHoles: [{ wall: "top", path: slotIn(EYES, 68, 16, 4) }],
      }),
      art: [{ face: "front", box: [0, 0, WIDTH, HEIGHT], markup: frontArt({ ...at, form, edges, shell, cuts: [at.lens, pad, ...caps, ...pills], holes: open, blind }) }, ...sides],
    },
    { id: "case-back", layer: "case", colour: "var(--back-film, var(--back, var(--case)))", clear: true, mesh: back.mesh, art: [{ face: "back", box: [0, 0, WIDTH, HEIGHT], markup: backArt(SCREWS) }, ...sides] },
    // The battery door, with a finger notch in its lower edge and the latch in the notch.
    {
      id: "battery-door", layer: "case", colour: DOOR, clear: true, mesh: panel(back.depth, { x: [29, 329], y: [336, 522], inner: -6, outer: 0, cut: { x: [146, 212], y: [509, 522] } }),
      art: [{ face: "back", box: [27, 334, 304, 190], markup: doorArt() }],
    },
    { id: "door-lip", layer: "case", colour: "var(--door-film, color-mix(in srgb, var(--back, var(--case)) 62%, var(--plastic-shadow)))", clear: true, ink: false, mesh: panel(back.depth, { x: [24, 334], y: [331, 540], inner: -12, outer: -9 }) },
    { id: "door-latch", layer: "case", colour: DOOR, clear: true, mesh: panel(back.depth, { x: [158, 200], y: [506, 532], inner: -7, outer: -1.5 }) },
    // The cartridge lies closer to the face than the parting line, so its floor belongs to the front half.
    {
      id: "lens", layer: "outside", colour: "var(--lens, #302d40)", plate: { path: at.lens, z: [-5, .4], holes: [middle(glass, 2), { path: circle(...light, 3.9), plain: true }] },
      art: [{ face: "front", box: at.lensBox, markup: lensArt({ form, box: at.lensBox, path: at.lens, shell, lamp: light, window: glass }) }, lampGlow(light)],
    },
    { id: "screen", layer: "outside", live: true, colour: "#0d0f13", plate: { path: middle([glass[0], glass[1], ...at.picture]), z: [GLASS - .4, GLASS] } },
    // It runs on behind the lens, so nothing inside the case shows past the picture as the console turns.
    { id: "screen-surround", layer: "outside", colour: "#0d0f13", plate: { path: rect(at.lensBox[0] + 7, glass[1] - 105, at.lensBox[2] - 14, 210), z: [GLASS - 3, GLASS - .4], holes: [circle(...light, 7)] } },
    lamp(light), ...lampLegs(light, -33), ...cgbInsides(form, at),
    {
      id: "speaker-cloth", layer: "outside", colour: "var(--cloth, var(--hole, #24194f))", clear: true, ink: false, plate: { path: circle(...at.speaker, 50), z: [-12, -11] },
      art: [{ face: "front", box: [at.speaker[0] - 50, at.speaker[1] - 50, 100, 100], markup: open.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.5" fill="var(--hole, #3d2273)"/>${rim(circle(x, y, 2.5), ["var(--hole, #24194f)", 1, 2], ["none", 0])}`).join("") }],
    },
    dpad(at.dpad, CGB_PAD, DEEP, true),
    button("b", at.b, at.cap, LEAN, CGB_TONES, DEEP, 32), button("a", at.a, at.cap, LEAN, CGB_TONES, DEEP, 32),
    rubber("select", at.select, [...size, 0], [0, -2], "#484259", DEEP), rubber("start", at.start, [...size, 0], [0, -2], "#484259", DEEP),
    { id: "volume", layer: "outside", at: [26, VOLUME[0], 0], colour: "#34313f", sides: "#23212d", lathe: { axis: "z", notches: 60, profile: [[31, VOLUME[1] - 5], [31, VOLUME[1] + 5]] } },
    {
      id: "power-switch", layer: "outside", colour: "#36354a", sides: "#23212d",
      mesh: blocks(facing.right(WIDTH), [{ path: slotIn(POWER, 74, 20, 3), w: [-13, -8] },
        ...Array.from({ length: 8 }, (_, i) => ({ path: rect(POWER[0] - 31 + i * 5, POWER[1] - 7, 4.95, 14), w: [-7.95, i % 2 ? 1 : 3] }))]),
    },
    {
      id: "link-port", layer: "outside", colour: "#a4a2a8", sides: "#1a1921",
      mesh: blocks(facing.left, [{ path: mouth(LINK, 48, 27, 6), holes: [mouth(LINK, 43, 22, 5)], w: [-24, -1] }, { path: mouth(LINK, 48, 27, 6), w: [-28, -24.05] }]),
    },
    { id: "link-tongue", layer: "outside", colour: "#3a3844", mesh: blocks(facing.left, [{ path: slotIn(LINK, 30, 5.4, 1), w: [-24, -4] }]) },
    // What shows inside the two holes in the underside.
    ...SOCKETS.map(({ x, z, r }, i) => ({
      id: ["phones-port", "dc-port"][i], layer: "outside", colour: "#34313f", sides: "#23212d",
      mesh: blocks(facing.bottom(HEIGHT), [{ path: circle(x, z, r - .8), holes: [circle(x, z, r - 3.2)], w: [-18, -1.4] }, { path: circle(x, z, r - .8), w: [-18.4, -18.05] }, { path: rect(x - 12, z - 9.5, 24, 19, 2), w: [-44, -18.45] }]),
    })),
    { id: "infrared", layer: "outside", colour: "#4f2238", mesh: blocks(facing.top, [{ path: slotIn(EYES, 72, 17, 4), w: [-6, -3] }]) },
    ...SCREWS.map(([x, y], i) => screw(i + 1, x, y, back.depth(y) - WELL.sink, 14)), ...doorScrews([[42, 508], [316, 508]], 98, 45),
  ];
}

const GROUPS = {
  "case-front": "face", "speaker-cloth": "face", infrared: "face", "case-back": "back", "battery-door": "back", "door-lip": "back", "door-latch": "back",
  "screen-surround": "main-board", lamp: "main-board", "lamp-leg-1": "main-board", "lamp-leg-2": "main-board", volume: "main-board",
  // Its cap slides in the case.
  "power-switch": "back", "phones-port": "main-board", "dc-port": "main-board", "link-port": "main-board", "link-tongue": "main-board",
};
export const cgbParts = ({ form = "real", shell = "grape" } = {}) => (form === "wide" ? wideParts("cgb", shell) : outside(form, shell)).map((part) => ({ group: GROUPS[part.id] ?? part.id, ...part }));
