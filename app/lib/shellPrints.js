// What is printed on the special editions. Placement, size and colours follow
// photographs of the real consoles. The badges and names are our own: nobody else's
// logo belongs in here, and no characters do.
import { FLAG_MAP, LETTERING } from "./shellLettering.js";

const INK = "#1d1a26";
const place = (art, x, y, scale = 1, turn = 0) =>
  `<g transform="translate(${x} ${y})${turn ? ` rotate(${turn})` : ""} scale(${scale})">${art}</g>`;

// Our own ball: a wavy band and a yellow stripe. Its origin is its middle, and it is 236 units across.
const BALL = `<g transform="rotate(-6)" stroke="#17131c" stroke-width="13" stroke-linejoin="round" stroke-linecap="round">
  <circle r="118" fill="#f7f5ee"/>
  <path fill="#e8302c" stroke="none" d="M-118 7c9 6 22 14 35 14c16 1 27-7 42-12c15-4 25-14 41-14c16 0 26 10 41 14c15 5 26 13 42 12c13 0 26-8 35-14c0-4 1-10 0-15c-9-25-12-47-28-68c-13-17-30-26-50-35c-13-6-25-7-40-7c-15 0-27 1-40 7c-20 9-37 18-50 35c-16 21-19 43-28 68c-1 5 0 11 0 15z" />
  <path fill="#ffc52e" stroke="none" d="M-20 -116c16 0 30 0 40 0c3 17 7 44 10 69c1 19 2 39 2 53c-8-4-20-11-32-11c-12 0-24 7-32 11c0-14 1-34 2-53c3-25 7-52 10-69z"/>
  <path fill="none" stroke-width="16.25" d="M-118 7c9 6 22 14 35 14c16 1 27-7 42-12c15-4 25-14 41-14c16 0 26 10 41 14c15 5 26 13 42 12c13 0 26-8 35-14" />
  <circle r="118" fill="none"/></g>`;
// The same ball in full flight, with its wake behind it.
const FLYING_BALL = `<path fill="#1b1a1f" d="M846 760C862.5 759.2 887.2 757.9 905 770C932.8 788.9 921.2 827.5 930 860C951 937.4 971.4 1020.6 985 1076C939.8 1005.6 899.1 942.2 872 900C920 1017.6 963.2 1123.4 992 1194C896 1143.6 809.6 1098.2 752 1068C804.8 1108.8 852.3 1145.5 884 1170C794.4 1142 713.8 1116.8 660 1100C678.4 1114.4 695 1127.4 706 1136C668.1 1130.9 611.3 1123.3 560 1108C507.7 1092.4 466.6 1078.3 420 1050C384.9 1028.7 352 999.5 330 980C536.4 892 722.2 812.8 846 760z"/>
  <ellipse cx="560" cy="770" rx="306" ry="306" fill="#1b1a1f"/>
  <ellipse cx="562" cy="768" rx="290" ry="288" fill="#fffdf8"/>
  <path fill="#f0412a" d="M338 952C323.6 932 302.1 902 290 870C278.3 839.1 273.8 813 272 780C270.3 747.5 272.1 721.5 280 690C288.6 655.6 300.3 629.5 320 600C342.6 566.1 377 538.5 400 520C520 520 628 520 700 520C688.2 553 670.5 602.5 640 640C605.9 681.9 560.6 694.4 520 730C485.6 760.2 458.2 783.9 430 820C411.5 843.8 401.3 865.3 384 890C368.1 912.8 350 936.3 338 952z"/>
  <path fill="#f7a823" d="M300 884C293.9 867.9 284.7 843.7 280 820C275.8 798.7 274.7 775.5 274 760C291.1 755.6 316.8 748.9 340 740C370 728.4 394 718.9 420 700C444.7 682 459.9 663 480 640C503.7 612.9 525.5 581.2 540 560C572 560 600.8 560 620 560C607.9 592.8 589.8 642 560 680C533.3 714.1 504.4 733.6 470 760C439.1 783.7 411.4 797 380 820C350.3 841.8 320.1 867.1 300 884z"/>
  <path fill="#1b1a1f" d="M326 936C335.6 912.9 349.9 878.4 370 850C393.6 816.8 419.2 796.7 450 770C487 737.9 523.9 723.1 560 690C591.9 660.7 614.4 635 640 600C660.1 572.6 678 541 690 520C718 520 743.2 520 760 520C755 551.6 747.5 599 730 640C709.6 687.8 684.9 721.6 650 760C615.6 797.9 582.1 820.9 540 850C505.5 873.9 472.1 882.9 440 910C410 935.3 384.8 969.3 368 992C362.1 986.1 353.2 977.3 346 968C337.7 957.2 330.7 944.5 326 936z"/>`;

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

const centreBadge = `${place(BALL, -75.5, -4.4, 0.079)}<path d="${LETTERING.pokeyCentre}" fill="#403d38"/>`;
// Letters and their outlines.
const PASTEL = [["#fdeaf0", "#d8607e"], ["#dbe8fb", "#7b9bd2"], ["#fcf4bd", "#d3b347"], ["#fde2ae", "#e0994a"], ["#fdeaf0", "#d8607e"], ["#e6f3c4", "#a3b356"]];
const power = (x, y, fill = "#a7a6b2") => `<path d="${LETTERING.power}" transform="translate(${x} ${y})" fill="${fill}"/>`;

// Case prints are placed among the upright phone's controls. This moves them with the
// controls to the real console's spacing, which the desktop uses.
const REAL_LAYOUT = { cgb: "matrix(1.0295 0 0 1.0015 -4.1 1.2)", dmg: "matrix(1.008 0 0 1.021 1.2 -9.3)" };
export const onRealLayout = (model, art) => `<g transform="${REAL_LAYOUT[model]}">${art}</g>`;

// The ball beside the screen, with POWER under it.
const ball = `${place(BALL, 25, 86, 0.145)}${power(25, 119)}`;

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
  pearl: { badge: "90 570 162 25", case: place(centreBadge, 184.7, 587.5, 1.09) },
  birthday: { badge: "96 570 156 24", case: place(centreBadge, 187, 587, 1.04) },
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
