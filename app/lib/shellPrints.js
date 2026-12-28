// What is printed on the special editions. Placement, size and colours follow
// photographs of the real consoles. The badges and names are our own: nobody else's
// logo belongs in here, and no characters do.
import { FLAG_MAP, LETTERING } from "./shellLettering.js";

const INK = "#1d1a26";
const place = (art, x, y, scale = 1, turn = 0) =>
  `<g transform="translate(${x} ${y})${turn ? ` rotate(${turn})` : ""} scale(${scale})">${art}</g>`;

// On the lens the real lamp replaces the printed button.
const waveEmblem = (button) => `<g transform="rotate(-12)" stroke="#302937" stroke-width="13" stroke-linejoin="round">
  <circle r="112" fill="#f4eed9"/>
  <path fill="#df4746" d="M-112 0A112 112 0 0 1 112 0Q66 30 0 0Q-62 -26 -112 0Z"/>
  <path stroke="none" fill="#eaaf47" d="M-83 -24Q-51 -91 22 -91Q-34 -76 -52 -27Z"/>
  <path stroke="none" fill="#c9c5b8" d="M-65 60Q16 113 90 28Q40 146 -65 60Z"/>
  ${button}
</g>`;
const BALL = waveEmblem('<circle r="35" fill="#fff8df"/><circle r="15" fill="#d6c7a6" stroke-width="7"/>');
const FLYING_BALL = `<path fill="#f8e8bd" stroke="#352d42" stroke-width="16" d="M394 920Q584 1176 962 1070L805 766Z"/>
  <path fill="#d68837" d="M695 988L877 1037L787 911Z"/>${place(BALL, 560, 770, 2.6, -27)}`;

// Printed lettering with a border: the border goes down first.
const bordered = (d, fill, edge, width) =>
  `<path d="${d}" fill="${edge}" stroke="${edge}" stroke-width="${width}" stroke-linejoin="round"/><path d="${d}" fill="${fill}"/>`;

const flower = (petal, edge, centre) => `${[0, 72, 144, 216, 288].map((turn) =>
  `<g transform="rotate(${turn})"><ellipse cy="-13" rx="6.8" ry="9" fill="${petal}" stroke="${edge}" stroke-width="1.4"/><ellipse cx="-1.4" cy="-15" rx="3" ry="4.4" fill="#fff" opacity=".55"/></g>`).join("")}<circle r="5.6" fill="${centre}" stroke="${edge}"/>`;
// Cherry blossom, some of it face on and some turning over as it falls.
const PETAL = "M0-3C-14-14-13-34-5-42L0-35L5-42C13-34 14-14 0-3Z";
const petal = (turn = 0) => `<g transform="rotate(${turn})"><path d="${PETAL}"/></g>`;
const blossom = `${[0, 72, 144, 216, 288].map(petal).join("")}<path d="M0-1L0-13M1 0L12-4M.6 1L8 10M-.6 1L-8 10M-1 0L-12-4" stroke="#5a66a4" stroke-width="1.8" stroke-linecap="round"/>`;
const petals = (whole, single) => `<g fill="#2c3668">${whole.map(([x, y, scale, turn, tilt]) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale} ${(scale * tilt).toFixed(3)})">${blossom}</g>`).join("")}${single.map(([x, y, scale, turn, tilt]) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${(scale * tilt).toFixed(3)} ${scale}) translate(0 22)">${petal()}</g>`).join("")}</g>`;

// A football club's badge: ribbons above and below, a ball each side and a shield.
const ribbon = (sweep) => {
  const point = (radius, degrees) => `${(radius * Math.sin(degrees * Math.PI / 180)).toFixed(1)} ${(-radius * Math.cos(degrees * Math.PI / 180)).toFixed(1)}`;
  return `<path d="M${point(50, -sweep)}A50 50 0 0 1 ${point(50, sweep)}L${point(37, sweep)}A37 37 0 0 0 ${point(37, -sweep)}Z"/>`;
};
const football = `<circle r="8" fill="#f0a92c"/><path d="M0-3.4L3.2-1L2-0L2 2.8H-2L-3.2-1ZM0-3.4V-8M3.2-1L7.4-3M2 2.8L4.6 6.4M-2 2.8L-4.6 6.4M-3.2-1L-7.4-3" fill="none" stroke-width="1.1"/>`;
const crest = `<g stroke="#a3161f" stroke-width="1.3" stroke-linejoin="round">
  <circle r="42" fill="#fffaf0" stroke="#f0a92c" stroke-width="3"/>
  ${[[-47, 1], [47, 1]].map(([x, y]) => place(football, x, y)).join("")}
  <g fill="#f0a92c">${[-24, 0, 24].map((x) => `<circle cx="${x}" cy="${-Math.sqrt(2500 - x * x).toFixed(1)}" r="4.6"/><circle cx="${x}" cy="${Math.sqrt(2500 - x * x).toFixed(1)}" r="4.6"/>`).join("")}</g>
  <g fill="#d3202c" stroke="#f0a92c" stroke-width="1.8">${ribbon(80)}<g transform="rotate(180)">${ribbon(58)}</g></g>
  <path d="M-19-25H19V4C19 17 9 24 0 29C-9 24-19 17-19 4Z" fill="#f7b733"/>
  <path d="M-19-25H19V-11H-19Z" fill="#fff3d2"/>
  <path d="M0-18C-12-28-16-14 0-17C16-14 12-28 0-18M0-17L-7-12M0-17L7-12" fill="none" stroke="#d3202c" stroke-width="2.4" stroke-linecap="round"/></g>
  <g transform="translate(0 7) scale(1.12)"><path d="M-12-13H-5.5C-4-8 1-5.5 7-4.5C12-3.700 13.5-1 13 3H-13C-14-3-13.5-8-12-13Z" fill="#c9141f"/><path d="M-13 4H13L12 6H-12Z" fill="#c9141f"/>
    <path d="M-6-8L-1.5-10M-3.5-5L.5-7.5M0-3L3.5-6" fill="none" stroke="#fff3d2" stroke-width="1.5"/><path d="M-1.5-10C3-14 8-13 8-10C8-8 5-8 6-11" fill="none" stroke="#c9141f" stroke-width="1.3" stroke-linecap="round"/></g>
  <path d="${LETTERING.crestTop}${LETTERING.crestBottom}" fill="#ffe08a"/>`;

const heart = `<path d="M-41 77C-52 46-79 22-78-15C-77-52-34-74 0-61C10-57 17-49 18-41C40-55 78-38 79-4C80 32 35 46 8 56C-12 63-30 68-41 77Z" fill="#ee3a30"/>
  <path d="M-56-22L-48-34M-43-39L-31-47" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`;

const hillFlag = (w, h) => {
  const bar = h * 0.2;
  return `<path d="M0 0H${w}V${h}H0Z" fill="#14213d"/><path d="M0 ${bar}H${w}V${h - bar}H0Z" fill="#fff"/>
    <path d="M${w * 0.26} ${h - bar}C${w * 0.42} ${h - bar} ${w * 0.46} ${bar} ${w * 0.68} ${bar}C${w * 0.82} ${bar} ${w * 0.9} ${h * 0.24} ${w} ${h * 0.34}V${h - bar}Z" fill="#cf202f"/>
    <path d="M${w * 0.79} ${h * 0.27}L${w * 0.7} ${h * 0.52}" stroke="#fff" stroke-width="${h * 0.055}"/><path d="M${w * 0.655} ${h * 0.48}L${w * 0.745} ${h * 0.56}L${w * 0.7} ${h * 0.72}Q${w * 0.64} ${h * 0.76} ${w * 0.62} ${h * 0.64}Z" fill="#fff"/>`;
};

// Rounded single-stroke capitals on the lower case.
const stampLetters = {
  P: "M0 8V0H3Q6 0 6 2.4T3 5H0",
  O: "M3 0Q0 0 0 4T3 8T6 4T3 0Z",
  K: "M0 0V8M5.7 0L0 4.6M2.6 3L6 8",
  E: "M5.5 0H0V8H5.5M0 4H4.4",
  Y: "M0 0L3 4.3L6 0M3 4.3V8",
  M: "M0 8V0L3 4.5L6 0V8",
  N: "M0 8V0L6 8V0",
  C: "M6 1Q5 0 3 0Q0 0 0 4T3 8Q5 8 6 7",
  T: "M0 0H6M3 0V8",
  R: "M0 8V0H3Q6 0 6 2T3 4H0M2.6 4L6 8",
};
const stamp = Array.from("POKEYMON CENTRE", (letter, index) => {
  if (letter === " ") return "";
  const x = index * 9.7 - 62 - (index > 8 ? 4 : 0);
  return `<path transform="translate(${x} -9)" d="${stampLetters[letter]}"/>`;
}).join("");
const centreBadge = `<g opacity=".88">
  ${place(BALL, -78, -7, .076)}
  <g fill="none" stroke="#332e40" stroke-width="3" stroke-linejoin="round" stroke-linecap="square">${stamp}</g>
</g>`;
// Letters and their outlines.
const PASTEL = [["#fdeaf0", "#d8607e"], ["#dbe8fb", "#7b9bd2"], ["#fcf4bd", "#d3b347"], ["#fde2ae", "#e0994a"], ["#fdeaf0", "#d8607e"], ["#e6f3c4", "#a3b356"]];
const power = (x, y, fill = "#a7a6b2") => `<path d="${LETTERING.power}" transform="translate(${x} ${y})" fill="${fill}"/>`;

// Case prints are placed among the upright phone's controls. This moves them with the
// controls to the real console's spacing, which the desktop uses.
const REAL_LAYOUT = { cgb: "matrix(1.0295 0 0 1.0015 -4.1 1.2)", dmg: "matrix(1.008 0 0 1.021 1.2 -9.3)" };
export const onRealLayout = (model, art) => `<g transform="${REAL_LAYOUT[model]}">${art}</g>`;

// The left sweep of the band passes through the fixed lamp at (14.5, 89).
const ball = `${place(waveEmblem(""), 25, 89, .165)}${power(25, 122)}`;

// The GBC case is 358 by 612 and the DMG case 397 by 652. `lens` prints sit
// under the glass, measured from the lens's own corner. They keep to
// the side they are named for when the lens changes shape. `badge` is the part of a
// case print, as a view box, that also fits above the buttons on a sideways phone.
// Where a print holds the power light, hardware.css puts the light in the same spot.
export const SHELL_PRINTS = {
  crimson: {
    badge: "139 365 108 108",
    case: `<path d="${LETTERING.untied}" transform="translate(193 357) scale(1.09)" fill="${INK}"/>${place(crest, 192.5, 419, 0.95)}`,
  },
  blaze: { badge: "132 350 112 96", case: `<path d="${LETTERING.eb}" transform="translate(190.7 404) rotate(-4) scale(.95)" fill="${INK}"/>` },
  heart: { badge: "128 328 130 124", case: place(heart, 191.5, 386.4, 0.64, -18) },
  aussie: {
    badge: "74 398 206 100",
    case: `<g transform="translate(8.1 20.9) scale(.95)"><path d="${FLAG_MAP.map}" fill="#1a3a9c"/><path d="${FLAG_MAP.white}${FLAG_MAP.stars}" fill="#f7f8fa"/><path d="${FLAG_MAP.red}" fill="#e0202f"/></g>
      <g transform="translate(172.4 490) rotate(-1) scale(1 1.12)"><path d="${LETTERING.ozzie}" fill="#fff4d2" stroke="#fff4d2" stroke-width="5.4" stroke-linejoin="round"/><path d="${LETTERING.ozzie}" fill="#eea22c" stroke="#eea22c" stroke-width=".9"/></g>`,
  },
  sunny: {
    badge: "112 438 134 54",
    lens: { left: ball },
    case: `<g transform="translate(175.6 483) scale(.93 1.4)">${LETTERING.pokey.map((d) =>
      `<path d="${d}" fill="#ffdb3d" stroke="#2d3b78" stroke-width="4.2" stroke-linejoin="round" paint-order="stroke"/>`).join("")}</g>`,
  },
  pearl: { badge: "90 570 162 25", case: place(centreBadge, 179.5, 583, .92) },
  birthday: { badge: "96 570 156 24", case: place(centreBadge, 179.5, 583, .92) },
  emerald: {
    badge: "98 420 124 90",
    case: `${place(FLYING_BALL, 109.9, 378.7, 0.1008)}
      <g transform="translate(163.7 453) scale(.93 1.5)">${bordered(LETTERING.pinball, "#fff", INK, 7.4)}${bordered(LETTERING.pinball, "#249be8", "#fff", 4.4)}</g>`,
  },
  sky: { lens: { left: ball } },
  blossom: {
    badge: "80 450 179 46",
    case: `<g transform="translate(169.3 474.5) scale(1.07 1.25)">${LETTERING.hullo.map((d, i) => `<path d="${d}" fill="${PASTEL[i % 6][0]}" stroke="${PASTEL[i % 6][1]}" stroke-width="2.4" stroke-linejoin="round" paint-order="stroke"/>`).join("")}</g>
      ${place(flower("#f9e68f", "#dcb65c", "#f7cf63"), 97.1, 469.2, 0.66)}${place(flower("#e3e9fb", "#96a5da", "#f5b765"), 242, 468.5, 0.66)}
      <path d="${LETTERING.smallprint}" transform="translate(167.2 493) scale(1.08)" fill="${INK}"/>`,
  },
  rose: {
    badge: "88 562 150 24",
    case: ["#f7c948", "#e2382e"].map((ink, i) => `<g transform="translate(${0.9 - i * 0.9} ${0.7 - i * 0.7})" fill="${ink}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round">
      <path d="${LETTERING.capper[0]}" transform="translate(141.5 580) scale(1 1.12)"/><path d="${LETTERING.capper[1]}" transform="translate(201.5 581) scale(1 1.12)"/></g>`).join(""),
  },
  "clear-pink": {
    lens: {
      left: petals([[13, 196, 0.86, 24, 1]], [[38, 136, 0.8, 22, 0.95], [50, 250, 0.85, 25, 1], [28, 262, 0.88, -82, 0.9], [71, 270, 0.6, 10, 1], [69, 225, 0.34, 60, 0.9]]),
      right: petals([], [[245, 13, 0.5, 80, 0.9], [309, 17, 0.8, 35, 1], [283, 47, 0.76, -18, 1], [298, 64, 0.85, 128, 0.95], [286, 98, 0.8, 32, 0.95], [295, 119, 0.86, 97, 0.9], [276, 137, 0.76, 174, 0.95]]),
    },
  },
  golden: {
    badge: "66 386 226 112",
    case: `<g transform="translate(131 389.5)">${hillFlag(80, 56)}</g><g transform="translate(-34 -61) scale(1.165)">
      <path d="${LETTERING.tommy}" transform="translate(118 473)" fill="#14213d"/><g transform="translate(155 464)">${hillFlag(15, 9.4)}</g><path d="${LETTERING.hilldigger}" transform="translate(227 473)" fill="#14213d"/></g>`,
  },
  "clear-blue": {
    badge: "116 2 92 24",
    lens: { top: `<g transform="translate(-9 3)"><path d="${LETTERING.bana}" transform="translate(150 20)" fill="#fff"/><path d="M177 22.5C184 17 188 10 189.5 1.5H209C207.5 11 202 19 194 22.5Z" fill="#fff"/><path d="M181 21C186.5 16 189.8 10 191 3H200.5C199 11 195 17.5 189 21Z" fill="#2438ae"/><path d="M190.5 21C196.5 17.5 200.5 11 202 3H207.2C205.5 11 201 18 193.700 21Z" fill="#5f9be8"/></g>` },
  },
};
