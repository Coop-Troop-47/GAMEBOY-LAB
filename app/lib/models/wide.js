import { consoleInsides } from "../consoleBoards";
import { flush, moulded, onSide, reversed, rim, word } from "./art";
import { collar as cgbCollar, frontArt as cgbFront, LAMP_ON_BALL, lensArt as cgbLens } from "./cgbPrints";
import { collar as dmgCollar, bar, DOOR, frontArt as dmgFront, lensArt as dmgLens, scoop, seam, well } from "./dmgPrints";
import { button, CASE_SCREWS, CGB_PAD, CGB_TONES, DMG_TONES, doorScrews, dpad, lamp, lampGlow, lampLegs, MM, rubber, screw, wellsOf } from "./controls";
import { board, boardPosts, casePosts, cells, mat } from "./insides";
import { blocks, caseBack, caseFront, circle, cross, facing, lensPath, mouth, panel, pill, rect, slotIn } from "./solid";

// Both consoles in the sideways case of a phone held flat. No real console has this
// shape, so its depths are our own: half as deep as a Game Boy, with the seam half way.
const WIDTH = 700, HEIGHT = 300, SIDE = 78, SEAM = 39, GLASS = -13, DEEP = 17;
const HATCH = { x: [220, 480], y: [156, 268], notch: { x: [332, 368], y: [144, 156] } };
const SLOT = { from: 223, to: 477, foot: 109, floor: 48 };
// The front board, the Game Boy's second one behind it, and the batteries.
const FRONT = 28, REAR = 36, THICK = 3, CELLS = 57;
const FRONT_BOARD = "M54 22H646V54H678V240H636V280H64V240H22V54H54Z";
const REAR_BOARD = "M206 24H494V190H206Z";
const POSTS = [[198, 40], [502, 40], [198, 264], [502, 264]];

const MODELS = {
  dmg: {
    corners: [15, 15, 70, 12], lens: { box: [182, 24, 336, 262], corners: [12, 12, 40, 12] }, window: [350, 155, 238, 214.4], picture: [236, 212.4], lamp: [207.5, 120],
    lean: [0, 3.2], b: [574.6, 160], a: [643.4, 128], cap: 26.9, tilt: -25, lift: [.9, -2], tray: [609, 144, 158, 80, -25], tones: DMG_TONES, rubber: "#898592", trim: "#efeab8",
    sockets: { link: [58, 38, 25, 5], volume: 112, contrast: 98, dc: 48 },
  },
  cgb: {
    corners: [26, 26, 64, 64], lens: { box: [182, 22, 336, 264], corners: [10, 10, 40, 40] }, window: [350, 142.7, 236, 213.4], picture: [226, 203.4], lamp: [197, 113],
    lean: [0, 2.8], b: [576.8, 153.4], a: [647.2, 130.6], cap: 29, tilt: 0, lift: [0, -2], tones: CGB_TONES, pad: CGB_PAD, letter: 42, rubber: "#484259", trim: "#c9c7cf",
    sockets: { link: [82, 31, 21, 4], volume: 138, power: 82 },
  },
};
const PAD = [96, 142, 148], SELECT = [96, 253], START = [604, 253], RUBBER = [68, 22];
const middle = ([x, y, width, height], r = 0) => rect(x - width / 2, y - height / 2, width, height, r);
const inside = (id, group, colour, shape, more = {}) => ({ id, group, layer: "inside", colour, ...shape, ...more });

function insides(model, at) {
  const [x, y] = at.window, [width, height] = at.picture;
  const { boards, batteries } = consoleInsides(model, "wide", { x: x - width / 2, y: y - height / 2, width, height }, { dpad: PAD, a: at.a, b: at.b, select: SELECT, start: START });
  const front = boards.at(-1), rear = boards.length > 1 ? boards[0] : null;
  // What stands up behind stops short of the cartridge and the batteries.
  const over = (box, area) => box.x < area[2] && box.x + box.width > area[0] && box.y < area[3] && box.y + box.height > area[1];
  const lower = (side, back) => ({ ...side, parts: side.parts.map((part) => ({
    ...part, rise: Math.min(part.rise, over(part.box, [SLOT.from, 0, SLOT.to, SLOT.foot + 4]) ? SLOT.floor - back - 3 : over(part.box, [220, 156, 480, 268]) ? CELLS - 18 - back : SIDE - 14 - back),
  })) });
  const whole = { width: WIDTH, height: HEIGHT, thick: THICK };
  const between = Math.hypot(at.a[0] - at.b[0], at.a[1] - at.b[1]), slant = Math.atan2(at.a[1] - at.b[1], at.a[0] - at.b[0]) * 180 / Math.PI;
  const colours = model === "dmg" ? [["#a9cfc3", "#7aa99b"], ["#e6dfcd", "#bbb29c"], ["#c9c6cf", "#8f8a98"]] : Array(3).fill(["#b5e2d2", "#7dbda9"]);
  const depths = [FRONT, FRONT - 4, DEEP], [px, py] = PAD;
  const back = rear ? "front-board" : "main-board";
  return [
    ...board({ ...whole, id: back, group: back, path: FRONT_BOARD, at: FRONT, front: { base: front.front.base, parts: [] }, back: rear ? front.back : lower(front.back, FRONT + THICK), sides: model === "dmg" ? "#0b4a34" : "#7fb39b" }),
    ...(rear ? board({ ...whole, id: "main-board", group: "main-board", path: REAR_BOARD, at: REAR, front: { base: rear.front.base, parts: [] }, back: lower(rear.back, REAR + THICK) }) : []),
    inside("lcd-frame", back, at.trim, { plate: { path: middle([x, y, width + 26, height + 22], 3), z: [-FRONT, GLASS - 3.1] } }),
    // The Game Boy's ribbon joins its boards. The Color's folds over the top of its one.
    ...(rear ? [
      inside("ribbon", "ribbon", "#f4f1e8", { sweep: { points: [[350, 200, -31.8], [350, 208, -32.4], [350, 211, -34.5], [350, 208, -37.5], [350, 198, -40]], width: 132, thick: 1 } }, { sides: "#d5d0c2", root: [350, 200, -31.8] }),
      inside("ribbon-socket", "main-board", "#efe6d3", { plate: { path: rect(278, 176, 144, 12, 2), z: [-42, -REAR - THICK] } }),
    ] : [
      inside("ribbon", "ribbon", "#e8923a", { sweep: { points: [[350, 34, -22], [350, 22, -23], [350, 17, -26], [350, 17, -30], [350, 22, -33], [350, 36, -33]], width: 128, thick: 1.2 } }, { sides: "#b9621f", root: [350, 34, -22] }),
      inside("ribbon-socket", back, "#efe9d6", { plate: { path: rect(281, 32, 138, 16, 2), z: [-39, -31] } }),
    ]),
    ...mat("mat-dpad", [circle(px, py, 72)], [[px, py - 41, 15], [px + 41, py, 15], [px, py + 41, 15], [px - 41, py, 15], [px, py, 8]], depths, colours[0]),
    ...mat("mat-ab", [pill((at.a[0] + at.b[0]) / 2, (at.a[1] + at.b[1]) / 2, between + 66, 66, slant)], [[...at.a, 20], [...at.b, 20]], depths, colours[1]),
    ...mat("mat-meta", [SELECT, START].map((spot) => pill(...spot, 62, 34, at.tilt)), [[...SELECT, 11], [...START, 11]], depths, colours[2]),
    ...cells(batteries.map((cell) => ({ ...cell, at: CELLS }))),
    ...boardPosts(POSTS, back, -6, FRONT, THICK), ...casePosts(CASE_SCREWS.wide, SEAM, MM.dmg),
  ];
}

const MONO = "var(--font-mono)";
function backArt(model) {
  const dmg = model === "dmg", size = dmg ? 1 : .7;
  const ink = dmg ? "var(--moulded-ink, var(--back-edge, var(--edge)))" : "var(--lettering)";
  const line = (text, x, y) => word(text, x, y, `600 9px/1 ${MONO}`, ink, dmg ? { shadow: ["#fff6", 0, 1] } : {});
  const plate = dmg ? `<rect x="-97" width="194" height="86" rx="2" fill="none" stroke="var(--edge)" stroke-width="2"/>
      ${["MODEL NO. DMG-01", "© 1989 Nintendo", "RATING : DC6V  0.7W", "BATTERY : SUM-3 (AA,R6) ×4", "PAT. PEND.   MADE IN JAPAN"].map((text, i) => line(text, -90, 14 + i * 13)).join("")}
      <path d="M-90 73H88M-90 78H84M61 36H89V58H61Z" fill="none" stroke="var(--edge)" stroke-width="2"/>`
    : `<rect x="-139" width="278" height="121" rx="5" fill="#33313d" stroke="var(--pen)" stroke-width="2"/>
      ${word("GAME BOY", -128, 21, "16px/1 'Lab Color'", ink)}${word("COLOR", -55, 21, "16px/1 'Lab Playful'", ink)}
      ${line("MODEL NO. CGB-001", 40, 21)}${line("RATING : DC3V 0.6W", -128, 40)}${line("© 1998 Nintendo", 40, 40)}${line("BATTERY : LR6 (AA) ×2", -128, 51)}${line("MADE IN JAPAN   CGB-JPN", -128, 110)}
      <path fill="none" stroke="#a9a6b8" d="M-128 26H128M-128 60H126M-128 67H121M-128 74H128M-128 81H124M-128 88H127M-128 95H62"/>`;
  return reversed(WIDTH, `<g transform="translate(108 92) scale(${size})">${plate}</g>${seam("M216 14V116M484 14V116")}${CASE_SCREWS.wide.map(well).join("")}`);
}

export function wideParts(model, shell) {
  const at = MODELS[model], dmg = model === "dmg", { lean, sockets } = at;
  const outline = lensPath({ box: [0, 0, WIDTH, HEIGHT], corners: at.corners }), lens = lensPath(at.lens);
  const light = LAMP_ON_BALL.includes(shell) ? [195.6, 105.3] : at.lamp;
  const [dx, dy, size] = PAD, k = size / 100;
  const pad = cross(dx, dy, 98 * k, 32 * k, 3 * k, 3 * k), pills = [SELECT, START].map((spot) => pill(...spot, ...RUBBER, at.tilt));
  const caps = [at.b, at.a].map(([x, y]) => circle(x + lean[0] / 2, y + lean[1] / 2, at.cap)), tray = at.tray && pill(...at.tray);
  const capLines = caps.map((path) => flush(path)).join("");
  const edges = flush(pad) + pills.map((path) => flush(path)).join("") + (tray ? "" : capLines);
  const [linkY, long, high, cut] = sockets.link, link = [linkY, -54], volume = [sockets.volume, -48], contrast = [sockets.contrast, -48], dc = [sockets.dc, -53], power = [sockets.power, -50];
  const linkSide = dmg ? "right" : "left", linkView = dmg ? facing.right(WIDTH) : facing.left, volumeView = linkSide;
  const back = caseBack({
    path: outline, profile: [[0, SIDE], [HEIGHT, SIDE]], seam: SEAM, round: 9, slot: SLOT, door: HATCH, wells: wellsOf(CASE_SCREWS.wide), width: WIDTH, height: HEIGHT,
    sideHoles: [
      { wall: linkSide, path: mouth(link, long, high, cut) }, { wall: volumeView, path: slotIn(volume, 36, 15) },
      ...(dmg ? [{ wall: "left", path: slotIn(contrast, 36, 15) }, { wall: "left", path: circle(...dc, 8) }] : [{ wall: "right", path: slotIn(power, 46, 16, 3) }]),
    ],
  });
  // The names lie in a row along the front half.
  const named = (side, spot, art, name, tab, wedge) => onSide(side, ...spot, art + moulded(name, tab, -20 - spot[1], wedge));
  const grips = [27, 35, 43, 51].map((y) => bar(-68, y - 2, 58, 4, "var(--edge)") + bar(-68, y + .5, 58, 2, "var(--shine)")).join("");
  const walls = dmg ? {
    right: named("right", link, dmgCollar(long, high), "EXT.", 44) + named("right", volume, scoop(36, 15), "VOL", 50, true),
    left: named("left", contrast, scoop(36, 15), "CONTRAST", 62) + named("left", dc, '<circle r="11" fill="var(--shade)" stroke="var(--edge)" stroke-width="2"/>', "DC 6V", 0),
  } : {
    left: named("left", link, cgbCollar(long, high), "EXT.", 44) + named("left", volume, "", "VOL.", 50, true) + grips,
    right: grips + named("right", power, "", "OFF • ON", 0),
  };
  const sides = Object.entries(walls).map(([face, markup]) => ({ face, box: [-SIDE, 0, SIDE, HEIGHT], markup }));
  const face = { ...at, form: "wide", outline, edges, shell, lens, cuts: [lens, pad, ...(tray ? [tray] : caps), ...pills], select: SELECT, start: START };
  const plain = (path) => ({ path, plain: true });
  const lensMarkup = { form: "wide", path: lens, box: at.lens.box, shell, lamp: light, window: at.window };
  const wheel = (id, [y, z], right) => ({
    id, group: dmg ? "front-board" : "main-board", layer: "outside", at: [right ? WIDTH - 21 : 21, y, 0], colour: "#34313f", sides: "#23212d", lathe: { axis: "z", notches: 44, profile: [[24, z - 5.5], [24, z + 5.5]] },
  });
  const main = "main-board", near = dmg ? "front-board" : main;
  return [
    {
      id: "case-front", group: "face", layer: "case", colour: "var(--film, var(--case))", clear: true, outline,
      mesh: () => caseFront({
        path: outline, seam: SEAM, round: 3, width: WIDTH, height: HEIGHT, holes: [lens, pad, ...(tray ? [tray] : caps), ...pills].map(plain),
        sideHoles: [{ wall: "top", path: dmg ? slotIn([82, -20], 50, 22, 3) : slotIn([70, -12], 66, 16, 4) }],
      }),
      art: [{ face: "front", box: [0, 0, WIDTH, HEIGHT], markup: dmg ? dmgFront({ ...face, rubber: RUBBER }) : cgbFront({ ...face, size: RUBBER, holes: [], blind: [] }) }, ...sides],
    },
    {
      id: "case-back", group: "back", layer: "case", colour: "var(--back-film, var(--back, var(--case)))", clear: true, mesh: back.mesh,
      art: [{ face: "back", box: [0, 0, WIDTH, HEIGHT], markup: backArt(model) }, ...sides],
    },
    { id: "battery-door", group: "back", layer: "case", colour: DOOR, clear: true, mesh: () => panel(back.depth, { x: [222, 478], y: [158, 266], inner: -3, outer: 0 }) },
    { id: "door-lip", group: "back", layer: "case", colour: "var(--door-film, color-mix(in srgb, var(--back, var(--case)) 62%, var(--plastic-shadow)))", clear: true, ink: false, mesh: () => panel(back.depth, { x: [326, 374], y: [139, 164], inner: -6, outer: -4.5 }) },
    { id: "door-latch", group: "back", layer: "case", colour: DOOR, clear: true, mesh: () => panel(back.depth, { x: [338, 362], y: [146, 159], inner: -4, outer: -1.5 }) },
    ...(tray ? [{
      id: "button-tray", group: "face", layer: "case", colour: "var(--recess, #c9c2c5)", clear: true, ink: false, plate: { path: tray, z: [-10, -3], holes: caps },
      art: [{ face: "front", box: [525, 60, 170, 170], markup: `<g transform="translate(${at.tray[0]} ${at.tray[1]}) rotate(${at.tray[4]})">${rim(pill(0, 0, at.tray[2], at.tray[3]), ["var(--groove, #a59da6)", 2, 4], ["none", 0])}</g>${capLines}` }],
    }] : []),
    {
      id: "lens", layer: "outside", colour: dmg ? "var(--lens, #6a6679)" : "var(--lens, #302d40)", plate: { path: lens, z: [-5, .4], holes: [middle(at.window, dmg ? 0 : 2), { path: circle(...light, 3.9), plain: true }] },
      art: [{ face: "front", box: at.lens.box, markup: dmg ? dmgLens(lensMarkup) : cgbLens(lensMarkup) }, lampGlow(light)],
    },
    { id: "screen", layer: "outside", live: true, colour: "#0d0f13", plate: { path: middle([at.window[0], at.window[1], ...at.picture]), z: [GLASS - .4, GLASS] } },
    { id: "screen-surround", group: near, layer: "outside", colour: dmg ? "#121719" : "#0d0f13", plate: { path: middle([at.window[0], at.window[1], at.picture[0] + 60, at.picture[1] + 50]), z: [GLASS - 3, GLASS - .4] } },
    ...[lamp(light), ...lampLegs(light, -FRONT)].map((part) => ({ ...part, group: near })), ...insides(model, at),
    dpad(PAD, at.pad, DEEP, !dmg),
    button("b", at.b, at.cap, lean, at.tones, DEEP, at.letter), button("a", at.a, at.cap, lean, at.tones, DEEP, at.letter),
    rubber("select", SELECT, [...RUBBER, at.tilt], at.lift, at.rubber, DEEP), rubber("start", START, [...RUBBER, at.tilt], at.lift, at.rubber, DEEP),
    wheel("volume", volume, dmg), ...(dmg ? [wheel("contrast", contrast, false)] : []),
    {
      id: "power-switch", group: main, layer: "outside", colour: "#36354a", sides: "#23212d",
      mesh: () => dmg ? blocks(facing.top, [{ path: slotIn([82, -20], 54, 21, 2), w: [-14, -8] }, ...[0, 1, 2, 3, 4].map((i) => ({ path: rect(59 + i * 5, -29, 4.95, 18), w: [-8, i % 2 ? 1 : 3] }))])
        : blocks(facing.right(WIDTH), [{ path: slotIn(power, 48, 18, 3), w: [-13, -8] }, ...Array.from({ length: 6 }, (_, i) => ({ path: rect(power[0] - 21 + i * 4, power[1] - 6, 3.95, 12), w: [-7.95, i % 2 ? 1 : 3] }))]),
    },
    {
      id: "link-port", group: main, layer: "outside", colour: "#a4a2a8", sides: "#1a1921",
      mesh: () => blocks(linkView, [{ path: mouth(link, long, high, cut), holes: [mouth(link, long - 5, high - 5, cut - 1)], w: [-18, -1] }, { path: mouth(link, long, high, cut), w: [-20, -18.05] }]),
    },
    { id: "link-tongue", group: main, layer: "outside", colour: "#3a3844", mesh: () => blocks(linkView, [{ path: slotIn(link, long * .62, 5, 1), w: [-18, -4] }]) },
    ...(dmg ? [
      { id: "dc-port", group: main, layer: "outside", colour: "var(--shade)", sides: "#23212d", mesh: () => blocks(facing.left, [{ path: circle(...dc, 10), holes: [circle(...dc, 6)], w: [-20, -4] }, { path: circle(...dc, 10), w: [-22, -20.05] }]) },
      { id: "dc-pin", group: main, layer: "outside", colour: "#b2a082", mesh: () => blocks(facing.left, [{ path: circle(...dc, 2), w: [-20, -5] }]) },
    ] : [{ id: "infrared", group: "face", layer: "outside", colour: "#4f2238", mesh: () => blocks(facing.top, [{ path: slotIn([70, -12], 70, 17, 4), w: [-6, -3] }]) }]),
    ...CASE_SCREWS.wide.map(([x, y, floor], i) => screw(i + 1, x, y, floor, MM.dmg)), ...doorScrews([[234, 258], [466, 258]], SIDE - 16, MM.dmg),
  ].map((part) => ({ group: part.id, ...part }));
}
