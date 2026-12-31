import { rim, word } from "./art";
import { carried, circle, cross, pill, turned } from "./solid";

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
  crease: 1,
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
