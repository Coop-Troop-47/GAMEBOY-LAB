import { box, lines } from "./consoleBoards";
import { GAME, LAB } from "./wordmark";

// The LAB's own AA cells, and the contacts that hold them. A cell lies along x with
// its button on the right, and `flip` turns it end for end with the label still upright.
// `at` is how deep its middle is, in shell units.
const RADIUS = 32;
const REACH = 12;

function cell({ length, radius, flip, upright: slides }) {
  const across = radius * 2, band = length * .27;
  const size = Math.min((length - band - 26) / 78, across / 34);
  const place = (from, width) => flip ? length - from - width : from;
  const spring = [0, 1, 2, 3].map((i) => `L${flip ? length + REACH - i * 4 : -REACH + i * 4} ${radius + (i % 2 ? 1 : -1) * (5 + i * 3)}`).join("");
  return lines("cell-spring", `M${flip ? length + REACH : -REACH} ${radius}${spring}`, 3)
    + box("metal", place(length - 7, 7), radius - 10, 7, 20, 2) + box("metal", place(0, 12), 1, 12, across - 2, 5)
    + box("cell", place(6, length - 13), 1, length - 13, across - 2, 5)
    + `<path class="cell-band" d="M${place(length - 7 - band, band)} 2h${band}v${across - 4}h${-band}Z"/>`
    + `<path class="cell-cyan" d="M${place(length - 13 - band, 6)} 2h6v${across - 4}h-6Z"/><path class="cell-magenta" d="M${place(length - 19 - band, 6)} 2h6v${across - 4}h-6Z"/>`
    // A nested drawing cuts the label off where it goes round the side.
    + `<svg y="1" width="${length}" height="${across - 2}"><g class="cell-label">`
    + (slides ? [-1, 0, 1] : [0]).map((lap) => `<g transform="translate(0 ${lap * 2 * Math.PI * radius})">`
      + `<path class="cell-game" transform="translate(${place(14, 78 * size)} ${radius - 7.5 * size}) scale(${size})" d="${GAME}"/>`
      + `<path class="cell-lab" transform="translate(${place(length - 7 - band / 2 - 15 * size, 30 * size)} ${radius - 7.5 * size}) scale(${size})" d="${LAB}"/></g>`).join("")
    + "</g></svg>"
    + `<path class="cell-shade" d="M${place(6, length - 13)} ${across * .76}h${length - 13}v${across * .24 - 2}h${13 - length}Z"/>`
    + `<path class="cell-shine" d="M${place(12, length - 25)} ${across * .15}h${length - 25}"/>`
    + `<rect class="cell-edge" x="${place(6, length - 13)}" y="1" width="${length - 13}" height="${across - 2}" rx="5"/>`;
}

const upright = (x, top, flip) => ({ x: x - RADIUS, y: top, length: 218, radius: RADIUS, at: 107, upright: true, flip });
const lying = (x, y, length, radius, at, flip) => ({ x, y: y - radius, length, radius, at, flip });
const LAYOUTS = {
  dmg: [0, 1, 2, 3].map((i) => upright(102.5 + i * 64, 388, i % 2 === 1)),
  cgb: [lying(64, 395, 230, 32, 84, false), lying(64, 461, 230, 32, 90, true)],
};
const SIDEWAYS = {
  dmg: [0, 1, 2, 3].map((i) => lying(236 + (i % 2) * 120, 195 + (i >> 1) * 34, 108, 15, 62, i % 2 === 1)),
  cgb: [0, 1].map((i) => lying(280, 194 + i * 36, 140, 17, 60, i === 1)),
};
export const batteriesFor = (model, form) => (form === "wide" ? SIDEWAYS : LAYOUTS)[model];

const contact = ({ length, radius, flip }) => box("metal", flip ? -REACH : length + 2, radius * .4, REACH - 4, radius * 1.2, 2);
export const batteryArt = (battery) => {
  const { length, upright: stands } = battery;
  const art = contact(battery) + cell(battery);
  return stands ? `<g transform="translate(0 ${length}) rotate(-90)">${art}</g>` : art;
};
