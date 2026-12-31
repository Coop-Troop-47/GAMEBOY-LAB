import { scalePath } from "../labPaint";
import { FLASK, FLASK_LIQUID, LAB } from "../wordmark";

// Flat drawing on the solid parts: SVG in the part's own units. render/art.js paints it
// with the page's colours and fonts.
const FAR = "M-400 -400H1100V1100H-400Z";
let last = 0;
const clipped = (path, markup) => {
  const id = `art-${last++}`;
  return `<clipPath id="${id}"><path d="${path}"/></clipPath><g clip-path="url(#${id})">${markup}</g>`;
};
const beyond = (path, dx, dy, colour) => `<path fill-rule="evenodd" transform="translate(${dx} ${dy})" style="fill:${colour}" d="${FAR}${path}"/>`;

// Light along the top left edges and shade along the bottom right ones. Each is the
// outline moved over and cut out.
export const rim = (path, [lit, lx, ly = lx], [dim, dx, dy = dx], over = "") =>
  clipped(path, beyond(path, -dx, -dy, dim) + beyond(path, lx, ly, lit) + over);

// The edge of a console's face: its own light and shade, and a soft line inside the ink.
// `face` is its outline without any groove.
export const verge = (path, face, over = "") => rim(face,
  ["var(--rim-lit, color-mix(in srgb, var(--shine) 92%, transparent))", 6], ["var(--rim-dim, color-mix(in srgb, var(--case) 86%, var(--plastic-shadow)))", 7, 8],
  `${over}<path fill="none" stroke="color-mix(in srgb, var(--pen) 35%, transparent)" stroke-width="3" d="${path}"/>`);

// Clear plastic is deepest where you look along it: round the outline, and round every hole
// cut in it. `cuts` are the holes, whose insides are not part of the case. A thin line of
// light runs inside the outline's band.
export const depths = (path, cuts, band = 7, lip = 3) => clipped(path, `<path fill="none" stroke="var(--deep, none)" stroke-width="${2 * band}" d="${path}"/>`
  + `<path fill="none" stroke="var(--deep-lit, none)" stroke-width="1.6" transform="translate(${band * .55} ${band * .55})" d="${path}"/>`
  + cuts.map((cut) => `<path fill="none" stroke="var(--deep, none)" stroke-width="${2 * lip}" stroke-linejoin="round" d="${cut}"/>`).join(""));

// The two bands of light across a clear console.
export const sheen = (path, [wide, high]) => streaks(path, [0, 0, wide, high], [["var(--sheen, transparent)", .58, .64], ["var(--sheen-thin, transparent)", .66, .68]]);

// Two streaks of light across a lens. `stops` are [colour, from, to] shares of its width
// along a line 130 degrees round.
export function streaks(path, [x, y, w, h], stops) {
  const [sx, sy] = [Math.sin(130 * Math.PI / 180), -Math.cos(130 * Math.PI / 180)];
  const long = Math.abs(w * sx) + Math.abs(h * sy);
  const at = (t, u) => {
    const d = (t - .5) * long;
    return `${(x + w / 2 + sx * d - sy * u).toFixed(1)} ${(y + h / 2 + sy * d + sx * u).toFixed(1)}`;
  };
  return clipped(path, stops.map(([colour, from, to]) =>
    `<path fill="${colour}" d="M${at(from, -600)}L${at(to, -600)}L${at(to, 600)}L${at(from, 600)}Z"/>`).join(""));
}

export const word = (text, x, y, font, colour, { spacing = 0, turn = 0, shadow, anchor = "start" } = {}) => {
  const line = (ink) => `<text style="font:${font};letter-spacing:${spacing}px;fill:${ink};stroke:none;text-anchor:${anchor}">${text}</text>`;
  const under = shadow ? `<g transform="translate(${shadow[1]} ${shadow[2]})">${line(shadow[0])}</g>` : "";
  return `<g transform="translate(${x} ${y}) rotate(${turn})">${under}${line(colour)}</g>`;
};

export const box = (x, y, width, height, r = 3) =>
  `M${x + r} ${y}h${width - 2 * r}q${r} 0 ${r} ${r}v${height - 2 * r}q0 ${r} ${-r} ${r}h${2 * r - width}q${-r} 0 ${-r} ${-r}v${2 * r - height}q0 ${-r} ${r} ${-r}z`;
// A recess pressed into the moulding: a dark upper edge and a lit lower one.
export const pressed = (d) => `<path d="${d}" transform="translate(0 1)" fill="none" stroke="var(--shine)" stroke-width="1.5"/>
  <path d="${d}" fill="none" stroke="var(--edge)" stroke-width="1.5"/>`;

const NAME_INK = "color-mix(in srgb, var(--case), #151428 46%)", RAISED = "var(--shine)";
// Names are moulded into the plastic, not printed on it.
export const raised = (text, x, y, size = 10, spacing = 0) =>
  word(text, x, y, `700 ${size}px/1 var(--font-mono)`, NAME_INK, { anchor: "middle", spacing, shadow: [RAISED, 0, .8] });
export const raisedLine = (d, thick = 1.2) => `<path fill="none" stroke="${RAISED}" stroke-width="${thick}" transform="translate(0 .8)" d="${d}"/><path fill="none" stroke="${NAME_INK}" stroke-width="${thick}" d="${d}"/>`;
// A smooth panel let into the grain of the case, open along the parting line.
export const inset = (d) => `<path d="${d}Z" fill="var(--edge)" opacity=".18"/>${pressed(d)}`;
// A name on a tab that stands on the parting line. The word for the volume wheel is
// followed by the wedge that grows with it.
export const moulded = (label, tab, y, wedge = false) => {
  const x = tab / 2, foot = y + 9.5, d = `M${-x} ${foot}V${y - 3}Q${-x} ${y - 9} ${6 - x} ${y - 9}H${x - 6}Q${x} ${y - 9} ${x} ${y - 3}V${foot}`;
  const plate = tab ? `<path fill="var(--name-plate, none)" d="${d}Z"/>${pressed(d)}` : "";
  return plate + raised(label, wedge ? -9 : 0, y + 3.5) + (wedge ? raisedLine(`M4 ${y + 3.4}H20V${y - 3.6}Z`) : "");
};
// Side art is drawn as you'd see it with the front of the console upwards, then laid on
// the wall: [z, y] is what the wall's own coordinates are.
export const onSide = (side, y, z, markup) =>
  `<g transform="matrix(${side === "right" ? "0 -1 -1 0" : "0 1 -1 0"} ${z} ${y})">${markup}</g>`;

// Everything on the back is drawn as it is read, then turned over.
export const reversed = (width, markup) => `<g transform="matrix(-1 0 0 1 ${width} 0)">${markup}</g>`;

// A sideways case has its print in the clear space above the buttons.
export const badge = (print, box, view, align = "") => (print
  ? `<svg x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" viewBox="${view}"${align}>${print}</svg>` : "");

// What is printed over the GAMEBOY LAB edition's paint, in the same chunky pixels: the scale
// down the left of a case of `size`, and the badge where there is room for it.
export const labPrint = (design, size, badge) => `<path fill="var(--print)" d="${scalePath(design, ...size)}"/>`
  + (badge ? `<g transform="translate(${badge}) scale(2)"><path fill="var(--print)" d="${FLASK}"/><path fill="var(--print)" transform="translate(15 0)" d="${LAB}"/><path fill="#c9ee62" d="${FLASK_LIQUID}"/></g>` : "");
