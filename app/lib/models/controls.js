import { rim, word } from "./art";
import { blocks, carried, circle, cross, facing, mouth, pill, slotIn, turned } from "./solid";

// Buttons, lights and screws, which both consoles have.

export const DMG_TONES = ["#b41d57", "#731538", "#e95082"], CGB_TONES = ["#494557", "#242030", "#746e86"], CGB_PAD = ["#484657", "#343145", "#706c84"];

// See THIN in render/stage.js.
const RIM = 110;

// Buttons lean a little: facing you, a line of each one's own side shows below its cap,
// and pressing it slides the cap down over that. A wider rim under the face keeps it in, with
// no line of its own. The lean goes half each way from the spot a control is given, so the
// middle of it, its rim, its hole and its contact are all in one line.
export const button = (id, [x, y], r, lean, [cap, lip, gleam], deep = 30, letter = 0) => ({
  id, layer: "outside", at: [x - lean[0] / 2, y - lean[1] / 2, 0], press: [...lean, -9], thin: RIM, colour: `var(--cap-${id}, var(--cap, ${cap}))`, sides: `var(--lip-${id}, var(--cap-lip, ${lip}))`,
  crease: true,
  mesh: () => carried([{ path: circle(...lean.map((n) => n / 2), r + 6), steps: [[-deep], [-10.05]], plain: true }, { path: circle(0, 0, r), steps: [[-10, ...lean], [-1, ...lean], [12, 0, 0]] }]),
  art: [{
    face: "front", box: [-r, -r, 2 * r, 2 * r],
    markup: rim(circle(0, 0, r - .8), [`var(--gleam-${id}, var(--cap-gleam, ${gleam}))`, 1, 2], ["#28162b38", 1])
      + (letter ? word(id.toUpperCase(), 0, letter * .344, `${letter}px/1 'Lab Tall'`, `color-mix(in srgb, var(--cap-${id}, ${cap}) 62%, #0d0a14)`,
        { anchor: "middle", shadow: [`color-mix(in srgb, var(--cap-${id}, ${cap}) 60%, #fff)`, .6, .8] }) : ""),
  }],
});

// A rubber button leans by `lift`, measured along its slant.
export function rubber(id, [x, y], [long, high, tilt], lift, colour, deep = 30) {
  const [u, v] = turned(0, 0, tilt)(...lift);
  return {
    id, layer: "outside", at: [x + u / 2, y + v / 2, 0], press: [-u, -v, -5], thin: RIM, colour: `var(--cap-rubber, ${colour})`, sides: "#413949",
    mesh: () => carried([{ path: pill(-u / 2, -v / 2, long + 8, high + 8, tilt), steps: [[-deep], [-10.05]], plain: true }, { path: pill(0, 0, long, high, tilt), steps: [[-10, -u, -v], [-1, -u, -v], [6, 0, 0]] }]),
    art: [{ face: "front", box: [-long / 2 - 4, -long / 2 - 4, long + 8, long + 8], markup: `<g transform="rotate(${tilt})">${rim(pill(0, 0, long - 1.5, high - 1.5), ["#ffffff38", 0, 2], ["none", 0])}</g>` }],
  };
}

export function dpad([dx, middle, size], [face, dim, light] = ["#413f4f", "#302d3d", "#666477"], deep = 30, arrows = false) {
  const k = size / 100, dy = middle - 1.5 * k;
  const [pad, shade, lit] = [`var(--pad, ${face})`, `var(--pad-dim, ${dim})`, `var(--pad-lit, ${light})`];
  return {
    id: "dpad", layer: "outside", thin: RIM, colour: pad, sides: "var(--pad-ink, #1d1b26)",
    mesh: () => carried([{ path: circle(dx, middle, size / 2 + 4), steps: [[-deep], [-10.05]], plain: true }, { path: cross(dx, dy, 98 * k, 32 * k, 3 * k), steps: [[-10, 0, 3 * k], [-1, 0, 3 * k], [12, 0, 0]] }]),
    art: [{
      face: "front", box: [dx - size / 2, dy - size / 2, size, size],
      markup: `<g transform="translate(${dx - size / 2} ${dy - size / 2}) scale(${k})">
        <path fill="none" stroke="var(--pad-ink, #1d1b26)" stroke-width="3" d="${cross(50, 50, 98, 32, 3)}"/>
        <path d="M35 33V4Q35 2 38 2H63L61 5H38V32L35 35ZM2 62V37Q2 35 5 35H33L31 38H5V60ZM67 35H96L94 38H69ZM35 67L38 69V94L35 96Z" fill="${lit}"/>
        <path d="M65 4V32L62 30V6ZM96 36L98 38V63Q98 65 96 65H67L70 62H95ZM65 67V96Q65 98 62 98H37L39 95H62V70ZM3 63H31L34 65H5Z" fill="${shade}"/>
        <circle cx="50" cy="51" r="11.8" fill="${lit}"/><circle cx="50" cy="49.6" r="11.4" fill="var(--button-well)"/>
        <circle cx="50" cy="50" r="9.6" fill="${shade}"/><path d="M41 53Q50 43 59 48A9.3 9.3 0 0 1 41 53Z" fill="${pad}"/>
        ${arrows ? [0, 90, 180, 270].map((turn) => `<g transform="rotate(${turn} 50 50)"><path d="M44 21L50 13L56 21Z" fill="var(--button-well)"/><path d="M44 19.5L50 11.5L56 19.5Z" fill="#8e8c9e"/></g>`).join("") : ""}</g>`,
    }],
  };
}

// The power light, right behind its hole and standing on the board by two legs.
export const lamp = ([x, y]) => ({
  id: "lamp", layer: "outside", at: [x, y, 0], colour: "#8a4a5c", lit: "var(--power-red)", ink: false,
  lathe: { axis: "z", smooth: true, profile: [[7, -18], [7, -16], [5.8, -15.9], [5.8, -2], [4.9, -.9], [0, -.6]] },
  art: [
    { light: "off", face: "front", box: [-6, -6, 12, 12], markup: '<circle r="6" fill="#d8f0f030"/><circle cx="1.3" cy="1.3" r="3.7" fill="#30001485"/>' },
    { light: "on", face: "front", box: [-6, -6, 12, 12], markup: '<circle r="6" fill="#ffb8a6"/><circle cx="1.3" cy="1.3" r="3.7" fill="var(--power-red)"/>' },
  ],
});
// Its glow on the lens round it.
const HAZE = 15;
export const lampGlow = ([x, y]) => ({
  light: "on", face: "front", box: [x - HAZE, y - HAZE, 2 * HAZE, 2 * HAZE],
  markup: `<radialGradient id="lamp-haze"><stop offset=".36" stop-color="#ff304c" stop-opacity=".85"/><stop offset=".55" stop-color="#ff304c" stop-opacity=".36"/><stop offset=".78" stop-color="#ff304c" stop-opacity=".08"/><stop offset="1" stop-color="#ff304c" stop-opacity="0"/></radialGradient><circle cx="${x}" cy="${y}" r="${HAZE}" fill="url(#lamp-haze)"/><circle cx="${x}" cy="${y}" r="5" fill="none" stroke="#37253c" stroke-width="2"/>`,
});
export const lampLegs = ([x, y], back) => [-2, 2].map((by, i) => ({
  id: `lamp-leg-${i + 1}`, layer: "inside", colour: "#b9b6b2", sweep: { points: [[x + by, y, -17], [x + by, y, back]], radius: .8 },
}));

// A thumb wheel is one piece: its rim comes out through the slot in the side. A step runs
// round its face inside the teeth, and it turns on a hollow rivet. The Color's has the slot
// and the small hole its maker's tools went into, and the Game Boy's a ring of dimples.
const HUBS = {
  dmg: Array.from({ length: 6 }, (_, i) => `<circle cx="${.36 * Math.cos(i * Math.PI / 3)}" cy="${.36 * Math.sin(i * Math.PI / 3)}" r=".055"/>`).join(""),
  cgb: '<path d="M-.11 -.46H.11V.46H-.11Z"/><circle cx=".4" cy="-.08" r=".12"/>',
};
export const wheel = (id, at, r, z, model, notches = 60) => ({
  id, layer: "outside", at, colour: "#34313f", sides: "#45414f", crease: true, lathe: { axis: "z", notches, profile: [[r, z[0]], [r, z[1]]] },
  art: ["front", "back"].map((face) => ({
    face, box: [-r, -r, 2 * r, 2 * r],
    markup: `<g transform="scale(${r})"><circle r=".84" fill="#3e3a4b"/><circle r=".84" fill="none" stroke="#1d1b26" stroke-width=".045"/><path d="M-.7 -.2A.73 .73 0 0 1 -.2 -.7" fill="none" stroke="#6b667a" stroke-width=".05"/>
      <g fill="#23212d">${HUBS[model]}</g><circle r=".12" fill="#b9b6c2"/><circle r=".055" fill="#1d1b26"/></g>`,
  })),
});

// The link socket: a pressed metal shell set just behind the wall of the case, so the two
// never share a surface, with a black tongue that carries three contacts on each side.
const LINING = 8;
export function linkSocket(face, width, spot, [long, high, cut], [length, thick], floor = -24) {
  const view = face === "left" ? facing.left : facing.right(width), [y, z] = spot, front = -LINING - .2;
  const shell = mouth(spot, long + 4, high + 4, cut + 1), open = mouth(spot, long - 3, high - 3, cut - .5);
  const ends = [front - 2, floor].map((w) => view(y, z, w)[0]);
  const pins = [-1, 0, 1].map((i) => `M${ends[0]} ${y + i * length * .28}H${ends[1]}`).join("");
  return [
    {
      id: "link-port", layer: "outside", colour: "#b9b7c0", sides: "#8f8c99",
      mesh: () => blocks(view, [{ path: shell, holes: [open], w: [floor, front] }, { path: shell, w: [floor - 4, floor - .05] }]),
      art: [{ face, box: [z - high / 2, y - long / 2, high, long], markup: `<path transform="matrix(0 1 1 0 0 0)" fill="#23212d" d="${open}"/>` }],
    },
    {
      id: "link-tongue", layer: "outside", colour: "#3a3844", mesh: () => blocks(view, [{ path: slotIn(spot, length, thick, 1), w: [floor, front - 2] }]),
      art: ["front", "back"].map((side) => ({ face: side, box: [Math.min(...ends), y - length / 2, Math.abs(ends[0] - ends[1]), length], markup: `<path stroke="#d9b45c" stroke-width="3" d="${pins}"/>` })),
    },
  ];
}

// The case screws of both consoles are M2 and 8 mm long under the head, in shell units here.
// See docs/workbench.md.
export const MM = { dmg: 397 / 90, cgb: 358 / 78 };
const LONG = 8, BITE = 14;
// Where they are, and how deep the wells they sit at the bottom of are cut. The lower two are
// behind the cartridge's socket.
export const CASE_SCREWS = {
  dmg: [[33, 80, 88], [360, 80, 88], [33, 300, 113], [360, 300, 113]],
  cgb: [[26, 66, 49], [332, 66, 49], [26, 267, 82], [332, 267, 82]],
  wide: [[30, 34, 68], [670, 34, 68], [44, 260, 68], [656, 260, 68]],
};
export const wellsOf = (screws) => screws.map(([x, y, floor]) => ({ x, y, r: 11, floor }));
// Where the post from the front meets the one from the back, so that the screw holds both.
export const meeting = (floor, seam, mm) => Math.max(seam, floor - LONG * mm + BITE);

// A screw at the bottom of its well. The thread runs forward into the front half.
export const HEAD = 6.5;
export const screw = (number, x, y, floor, mm) => ({
  id: `screw-${number}`, layer: "outside", at: [x, y, -floor], colour: "#a3a0aa", sides: "#6d6a76",
  lathe: { axis: "z", profile: [[HEAD - 1, -4], [HEAD, -3], [HEAD, -.2], [mm, -.1], [mm, LONG * mm]] },
  art: [{ face: "back", box: [-HEAD, -HEAD, 2 * HEAD, 2 * HEAD], markup: '<path d="M0 0V-4.6M0 0L-4 2.3M0 0L4 2.3" stroke="#23212d" stroke-width="2" fill="none"/>' }],
});
// The last two are inside the battery compartment, under the door.
export const doorScrews = (points, floor, mm) => points.map(([x, y], i) => ({ ...screw(i + 5, x, y, floor, mm), layer: "inside" }));
