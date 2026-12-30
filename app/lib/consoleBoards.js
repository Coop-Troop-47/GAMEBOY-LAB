import { CGB_BACK_COPPER, CGB_FRONT_COPPER, DMG_BACK_COPPER, DMG_FRONT_COPPER, DMG_LCD_COPPER } from "./boardTraces";
import { batteriesFor } from "./batteries";
// The insides of both consoles, drawn from photographs of real boards: DMG-CPU-01,
// DMG-LCD-01 and CGB-CPU-01 in the Game Boy hardware database
// (https://gbhwdb.gekkio.fi/consoles/). The copper is in boardTraces.js. Each group keeps
// its photograph's coordinates. Its transform lines the contacts up with the shell's buttons.
export function traced({ x, y, sx, sy = sx }, markup) {
  return `<g transform="matrix(${sx} 0 0 ${sy} ${x} ${y})" stroke-width="${2 / sx}">${markup}</g>`;
}

const range = (count, draw) => Array.from({ length: count }, (_, index) => draw(index)).join("");
export const box = (kind, x, y, width, height, radius = 0) => `<rect class="${kind}" x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}"/>`;
export const dot = (kind, x, y, radius) => `<circle class="${kind}" cx="${x}" cy="${y}" r="${radius}"/>`;
export const dots = (kind, radius, points) => points.map(([x, y]) => dot(kind, x, y, radius)).join("");
export const lines = (kind, path, width) => `<path class="${kind}" d="${path}"${width ? ` stroke-width="${width}"` : ""}/>`;
export const label = (x, y, size, text, kind = "print") => `<text class="${kind}" x="${x}" y="${y}" font-size="${size}">${text}</text>`;
const upright = (x, y, size, text, kind = "print", turn = 90) => `<g transform="rotate(${turn} ${x} ${y})">${label(x, y, size, text, kind)}</g>`;
export const grid = (x, y, columns, rows, dx, dy = dx) => Array.from({ length: columns * rows }, (_, i) => [x + (i % columns) * dx, y + Math.floor(i / columns) * dy]);

// Many round marks in one path: a dash of no length with round ends is a dot.
const specks = (kind, radius, points, dx = 0, dy = 0) => lines(kind, points.map(([x, y]) => `M${x + dx} ${y + dy}h.01`).join(""), radius * 2);
export const vias = (radius, points) => specks("via-ring", radius, points) + specks("via-hole", radius * 0.5, points);
// Solder stands up from the board, so it has a dark rim and catches the light.
export const joints = (radius, points) => specks("joint-rim", radius * 1.25, points) + specks("joint", radius, points)
  + specks("joint-shine", radius * 0.34, points, -radius * 0.3, -radius * 0.34);

// A bundle of parallel copper traces that turns its corners together.
export function bus(points, count, pitch) {
  const normals = points.slice(1).map(([x, y], i) => {
    const [px, py] = points[i];
    const length = Math.hypot(x - px, y - py);
    return [(py - y) / length, (x - px) / length];
  });
  return range(count, (index) => {
    const offset = (index - (count - 1) / 2) * pitch;
    return points.map(([x, y], i) => {
      const a = normals[Math.max(0, i - 1)];
      const b = normals[Math.min(normals.length - 1, i)];
      const reach = offset / (1 + a[0] * b[0] + a[1] * b[1]);
      return `${i ? "L" : "M"}${(x + (a[0] + b[0]) * reach).toFixed(1)} ${(y + (a[1] + b[1]) * reach).toFixed(1)}`;
    }).join("");
  });
}
export const copper = (width, ...paths) => lines("traces", paths.join(""), width);

const rects = (list) => list.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h${-w}z`).join("");
// Surface-mounted parts: a body between two soldered ends.
// `silk` is the line printed round each of them.
function smds(kind, long, short, list, silk = "silk-line") {
  const at = list.map(([x, y, turned]) => (turned ? [x, y, short, long] : [x, y, long, short]));
  const inset = long * 0.28;
  return (silk && lines(silk, rects(at.map(([x, y, w, h]) => [x - 4, y - 4, w + 8, h + 8])), 1.8)) + lines("part-shade", rects(at.map(([x, y, w, h]) => [x + 3, y + 5, w, h])))
    + lines("smd-end", rects(at)) + lines(kind, rects(at.map(([x, y, w, h]) => (w > h ? [x + inset, y, w - inset * 2, h] : [x, y + inset, w, h - inset * 2]))));
}

const lifted = (kind, x, y, width, height, radius = 0, lift = 8) => box("part-shade", x + lift * 0.6, y + lift, width, height, radius)
  + box(kind, x, y, width, height, radius)
  + lines("shine", `M${x + radius + lift * 0.7} ${y + lift * 0.8}H${x + width - radius - lift}`, lift * 0.45);

// A chip with its legs. `sides` names the edges that have them.
export function chip(x, y, width, height, sides, pitch, text = "", reach = 34) {
  const along = (start, size) => Array.from({ length: Math.floor((size - pitch * 0.6) / pitch) + 1 }, (_, i) => start + (size - Math.floor((size - pitch * 0.6) / pitch) * pitch) / 2 + i * pitch);
  const legs = (sides.includes("y") ? along(x, width).map((at) => `M${at.toFixed(1)} ${y - reach}V${y + height + reach}`) : [])
    .concat(sides.includes("x") ? along(y, height).map((at) => `M${x - reach} ${at.toFixed(1)}H${x + width + reach}`) : []).join("");
  return lines("leg-shade", legs, pitch * 0.8) + lines("legs", legs, pitch * 0.45)
    + lifted("chip", x, y, width, height, 3, Math.min(9, reach / 3))
    + lines("facet", `M${x + 6} ${y + height - 7}H${x + width - 7}V${y + 7}`, 4) + text;
}

export function speaker(x, y, radius, back = false) {
  return dot("rubber", x, y, radius) + dot(back ? "brass" : "cone", x, y, radius * 0.76)
    + `<circle class="cone-ring" cx="${x}" cy="${y}" r="${radius * 0.6}" stroke-width="${radius * 0.05}"/><circle class="cone-ring" cx="${x}" cy="${y}" r="${radius * 0.46}" stroke-width="${radius * 0.04}"/>`
    + dot(back ? "metal" : "copper", x, y, radius * 0.27)
    + lines("shine", `M${x - radius * 0.62} ${y - radius * 0.24}A${radius * 0.66} ${radius * 0.66} 0 0 1 ${x - radius * 0.12} ${y - radius * 0.65}M${x - radius * 0.14} ${y - radius * 0.02}A${radius * 0.14} ${radius * 0.14} 0 0 1 ${x} ${y - radius * 0.15}`, radius * 0.07);
}

// Capacitors: a can on its end, one lying down, and a small disc on two legs.
const capacitor = (x, y, radius) => dot("part-shade", x + radius * 0.16, y + radius * 0.24, radius) + dot("rubber", x, y, radius) + dot("metal", x, y, radius * 0.76)
  + `<path class="chip bare" d="M${x + radius * 0.5} ${y - radius * 0.57}A${radius * 0.76} ${radius * 0.76} 0 0 1 ${x + radius * 0.5} ${y + radius * 0.57}Z"/>`
  + lines("shine", `M${x - radius * 0.5} ${y - radius * 0.1}A${radius * 0.5} ${radius * 0.5} 0 0 1 ${x - radius * 0.05} ${y - radius * 0.5}`, radius * 0.12);
const can = (x, y, width, height) => lifted("rubber", x, y, width, height, Math.min(width, height) * 0.24, 10)
  + (width > height ? box("facet-fill", x + width * 0.72, y + 5, width * 0.09, height - 10) : box("facet-fill", x + 5, y + height * 0.72, width - 10, height * 0.09));
const disc = (x, y, rx, ry = rx) => `<ellipse class="part-shade" cx="${x + 4}" cy="${y + 8}" rx="${rx}" ry="${ry}"/><ellipse class="ceramic" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`
  + `<ellipse class="glint" cx="${x - rx * 0.3}" cy="${y - ry * 0.35}" rx="${rx * 0.32}" ry="${ry * 0.24}"/>`;
export const resistor = (x, y, turned = false) => `<g transform="translate(${x} ${y})${turned ? " rotate(90)" : ""}">${lines("legs", "M-62 0H62", 7)}${joints(9, [[-62, 0], [62, 0]])}`
  + `${box("part-shade", -32, -10, 70, 36, 12)}${box("resistor", -36, -18, 72, 36, 12)}${lines("bands", "M-18 -16V16M-2 -16V16M14 -16V16", 7)}${lines("shine", "M-26 -10H26", 4)}</g>`;
// The board's own thickness shows along its lower edge.
export const slab = (kind, path, depth) => `<path class="${kind} slab-edge" transform="translate(0 ${depth})" d="${path}"/><path class="${kind}" d="${path}"/>`;

// One side of a board: its flat drawing, and the parts that stand up from it. A
// see-through console stands them at their real height, `rise`, in shell units.
const tall = (rise, kind, [x, y, width, height], markup, round = false) =>
  ({ rise, kind, box: { x, y, width, height }, markup, round });
const boardSide = (base, parts = []) => ({ base, parts });
// Move a side to where it belongs. `quarter` turns it on its side as well.
function fit({ x, y, sx, sy = sx, lift = 1, quarter }, { base, parts }) {
  const move = quarter ? (markup) => `<g transform="translate(${x} ${y}) rotate(-90) scale(${sx})">${markup}</g>`
    : (markup) => traced({ x, y, sx, sy }, markup);
  const place = (b) => quarter
    ? { x: x + b.y * sx, y: y - (b.x + b.width) * sx, width: b.height * sx, height: b.width * sx }
    : { x: x + b.x * sx, y: y + b.y * sy, width: b.width * sx, height: b.height * sy };
  return boardSide(move(base), parts.map((part) => ({ ...part, rise: part.rise * lift, box: place(part.box), markup: move(part.markup) })));
}

// Carbon pads split in two, as under the directional pad.
const splitPad = (x, y, radius, vertical) => dot("pad-rim", x, y, radius * 1.22) + dot("carbon", x, y, radius)
  + lines("split", vertical ? `M${x} ${y - radius}v${radius * 2}` : `M${x - radius} ${y}h${radius * 2}`, radius * 0.18);
// The Color's D-pad presses on green discs, cut in two, with gold only on the outer half.
const goldPad = (x, y, turn) => `<g transform="translate(${x} ${y}) rotate(${turn})">${dot("pad-rim", 0, 0, 41)}<path class="gold" stroke="none" d="M-37 5A37 37 0 0 1 37 5Q0 -5 -37 5Z"/>${lines("white-gap", "M0 -42V42", 5)}</g>`;
const actionPad = (x, y, width, height) => box("pad-rim", x - width * 0.6, y - height * 0.58, width * 1.2, height * 1.16, 3)
  + box("gold", x - width / 2, y - height / 2, width, height, width * 0.3)
  + lines("fingers", `M${x - width * 0.24} ${y - height / 2}q${width * 0.2} ${height / 2} 0 ${height}M${x + width * 0.24} ${y - height / 2}q${-width * 0.2} ${height / 2} 0 ${height}`, width * 0.13)
  + lines("split", `M${x} ${y - height / 2}v${height}`, width * 0.08);
const gridPad = (kind, x, y, width, height) => box("pad-rim", x - 4, y - 4, width + 8, height + 8, 2) + box(kind, x, y, width, height)
  + lines("split", `M${x + width / 4} ${y}v${height}M${x + width / 2} ${y}v${height}M${x + width * 3 / 4} ${y}v${height}M${x} ${y + height / 2}h${width}`, width * 0.035);

// Every pad lies right under the middle of its button. The boards are drawn from their own
// photographs, a millimetre out against the case's, so `settled` says how far each control's
// contacts move, in the board drawing's units: `home` is where the photograph has them.
export function settled(home, traces, controls) {
  return Object.fromEntries(Object.entries(home).map(([name, from]) => {
    const at = [...traces].reverse().reduce(([x, y], { x: dx, y: dy, sx, sy = sx }) => [(x - dx) / sx, (y - dy) / sy], controls[name]);
    return [name, at.map((n, i) => n - from[i])];
  }));
}
export const halfway = (a, b) => a.map((n, i) => (n + b[i]) / 2);
const shifted = ([x, y], markup) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${markup}</g>`;
const DMG_PADS = { dpad: [228, 606.5], b: [517, 612], a: [610, 570], select: [320, 738], start: [421, 737] };
export const CGB_PADS = { dpad: [257.5, 1282], b: [790, 1312], a: [996, 1246], select: [506, 1621], start: [678, 1621] };

export const DMG_LCD_OUTLINE = "M172 15H678V715H520Q478 722 470 790H256L250 720 182 698 130 640 150 330 158 130 172 110Z";
export const DMG_LCD_TRACE = { x: -77, y: 32.6, sx: 0.684 };
// The D-pad presses on four domes of carbon and the action buttons on an hourglass of
// gold between two more, each cut in two. SELECT and START have a pair of squares each.
const dome = (x, y, turn) => `<g transform="translate(${x} ${y}) rotate(${turn})"><path class="carbon" d="M-18 10A18 20 0 0 1 18 10Z"/>${lines("split", "M0 -12V12", 4)}</g>`;
const hourglass = (x, y) => `<g transform="translate(${x} ${y})">${box("pad-rim", -26, -29, 52, 58, 2)}<path class="gold" d="M-19 -26H-6L4 0 -3 27H-17L-8 0ZM19 26H6L-4 0 3 -27H17L8 0Z"/>
  <path class="carbon" d="M-24 -14A13 14 0 0 1 -24 14ZM24 -14A13 14 0 0 0 24 14Z"/>${lines("fingers", "M9 -28Q2 -14 5 8M-9 28Q-2 14 -5 -8", 5)}</g>`;
const squares = (x, y) => `<g transform="translate(${x} ${y}) rotate(-27)">${lines("carbon-dot", grid(-25, -6, 2, 2, 13).concat(grid(12, -6, 2, 2, 13)).map(([u, v]) => `M${u - 5.4} ${v - 5.4}h10.8v10.8h-10.8Z`).join(""), 0.6).replace("carbon-dot", "carbon")}</g>`;
const dmgLcdBoard = (by) => traced(DMG_LCD_TRACE, `
  ${slab("pcb-lit", DMG_LCD_OUTLINE, 5)}
  ${lines("pour-dark", DMG_LCD_COPPER.pour)}${lines("tracks", DMG_LCD_COPPER.lines, 1.9)}
  ${specks("carbon-dot", 6.5, DMG_LCD_COPPER.dots)}${joints(7, DMG_LCD_COPPER.joints)}${dots("hole", 6.5, DMG_LCD_COPPER.holes)}${dots("hole", 14, DMG_LCD_COPPER.big)}
  ${can(174, 104, 46, 28)}${can(640, 190, 32, 54)}
  ${box("pcb-dark", 401, 551, 44, 62)}${can(406, 556, 34, 44)}${box("smd-end", 619, 452, 20, 16, 2)}${box("smd-end", 615, 482, 20, 16, 2)}
  ${shifted(by.dpad, dome(228, 547, 0) + dome(228, 666, 180) + dome(161, 607, -90) + dome(295, 607, 90))}
  ${shifted(by.b, hourglass(517, 612))}${shifted(by.a, hourglass(610, 570))}${shifted(by.select, squares(320, 738))}${shifted(by.start, squares(421, 737))}`);
export const COPPER_SHIELD = "M540 470Q540 430 580 430H700Q732 430 732 460V574L1050 746H1220L1262 690 1252 640Q1262 608 1306 608 1376 612 1376 680V760L1294 860V1170Q1300 1204 1330 1204H1590Q1628 1200 1628 1160V980Q1630 938 1670 936H1770Q1806 938 1806 980V1050Q1800 1078 1746 1084V1290L1646 1470H260Q230 1468 230 1440V1236Q232 1202 262 1200H310V880Q314 856 340 854H650Q696 850 698 812 692 768 650 766H580Q540 764 540 730Z";
export const DMG_FRONT_TRACE = { x: -4.7, y: 12, sx: 0.2111 };
const DMG_MAIN_FRONT = traced(DMG_FRONT_TRACE, `
  ${box("rubber", 48, 436, 90, 176, 8)}${lifted("metal", 1790, 442, 108, 256)}${lines("facet", "M1826 570H1896", 6)}
  ${slab("pcb", "M107 62H1822V1355H1770Q1712 1360 1712 1398T1770 1440H1822V1730H107V1462H160Q208 1452 208 1412T160 1366H107Z", 12)}
  ${lines("pour", DMG_FRONT_COPPER.pour)}${copper(8, DMG_FRONT_COPPER.lines)}${vias(8, DMG_FRONT_COPPER.vias)}${joints(14, DMG_FRONT_COPPER.joints)}
  
  
  ${joints(19, grid(1652, 510, 2, 3, 48, 54))}
  ${box("rubber", 1720, 416, 80, 50, 24)}${box("rubber", 1720, 674, 80, 46, 22)}${dot("solder", 282, 752, 46)}${box("solder", 658, 286, 96, 136, 34)}
  ${slab("copper", COPPER_SHIELD, 7)}
  <path class="copper-shine" d="M900 700L1050 780H1250L930 1440H700ZM1500 1230H1620L1500 1440H1400ZM560 500L640 470 580 740H556Z"/>
  ${lines("copper-line", "M380 900L460 1160M420 890L520 1190M1120 830L1190 1120M1160 820L1230 1100M860 1200L960 1430M300 1260L330 1440M1560 1230L1680 1300", 5)}
  ${box("pcb-dark", 696, 1056, 156, 110)}${lifted("solder", 708, 1072, 132, 86, 24)}
  ${joints(52, [[668, 506], [778, 780], [1310, 676], [1738, 1012], [526, 1376], [1536, 1306]])}
  ${dots("hole", 26, [[160, 326], [1748, 334], [250, 866], [356, 1184], [356, 1412], [1566, 1402]])}${dots("hole", 52, [[208, 1656], [1726, 1630]])}
  ${dots("rubber", 48, [[292, 1550], [1632, 1536]])}${dots("hole", 22, [[292, 1550], [1632, 1536], [1070, 606]])}
  ${lines("leg-shade", range(21, (i) => `M${800 + i * 28} 340V396`), 20)}${lines("legs", range(21, (i) => `M${800 + i * 28} 340V396`), 12)}
  ${lifted("socket", 752, 388, 660, 112, 4, 14)}${lines("facet-warm", "M758 454H1406", 5)}${lines("slots", range(21, (i) => `M${794 + i * 28.6} 458V486`), 11)}
  ${joints(19, Array.from({ length: 32 }, (_, i) => [462 + i * 32.4, i % 2 ? 1580 : 1614]))}
  ${lines("silk", "M750 516V560H830M1392 530V562H1322M296 1652H322L308 1686Z", 6)}${box("silk-fill", 1562, 1600, 130, 92, 22)}
  ${label(800, 278, 44, "P3", "silk-text")}${label(1494, 1572, 40, "2", "silk-text")}${label(1494, 1642, 40, "1", "silk-text")}${label(390, 1646, 38, "32", "silk-text")}
  ${label(466, 1690, 38, "31", "silk-text")}${label(686, 1710, 38, "25", "silk-text")}${label(824, 1710, 38, "21", "silk-text")}${label(1012, 1710, 38, "15", "silk-text")}${label(1144, 1710, 38, "11", "silk-text")}${label(1336, 1710, 38, "5", "silk-text")}
  ${label(1005, 1372, 104, "903-22", "stamp")}`);

const DMG_BACK_BASE = `
  ${lifted("metal", 390, 1620, 250, 120)}${lifted("metal", 1276, 1620, 270, 170)}${dot("rubber", 1410, 1714, 60)}${dot("metal", 1410, 1706, 38)}
  ${lines("spring", "M450 1742L550 1764 450 1786 545 1808 460 1830 540 1852 470 1872 526 1888", 15)}
  ${slab("pcb", "M190 80H1765V1245H1735V1330H1765V1595H190V1330H215V1240H190Z", 12)}
  ${lines("pour", DMG_BACK_COPPER.pour)}${copper(8, DMG_BACK_COPPER.lines)}${vias(8, DMG_BACK_COPPER.vias)}${joints(14, DMG_BACK_COPPER.joints)}
  
  
  ${lines("silk", `M360 150H602V304H360ZM446 446H534V594H446ZM1070 206H1154V372H1070ZM1352 170H1398V262H1352ZM636 822H802V912H636ZM636 992H798V1074H636ZM300 1100H1540L1650 1140M1196 280H1232L1214 306ZM656 742V780L624 762ZM1086 1064L1114 1080 1086 1096ZM430 850H400V1050H430M578 606H602M590 596V622`, 6)}
  ${dots("silk-ring", 20, [[326, 96], [220, 226], [1072, 116], [1168, 116], [662, 814], [662, 970], [1592, 980], [1730, 724]])}
  ${lines("silk", "M316 96H336M326 86V106M210 226H230M1062 116H1082M1158 116H1178M1168 106V126M652 814H672M662 804V824M652 970H672M662 960V980M1582 980H1602M1592 970V990M1720 724H1740M1730 714V734", 5)}
  ${label(872, 370, 34, "CPU LR35902", "silk-text")}${label(690, 134, 34, "4-DA216", "silk-text")}${label(860, 134, 32, "C12", "silk-text")}${label(1120, 142, 32, "C6", "silk-text")}${label(1120, 168, 28, "10µ/16V", "silk-text")}
  ${label(1222, 240, 32, "C13", "silk-text")}${label(1222, 268, 28, "0.01µ", "silk-text")}${label(990, 314, 34, "R4 220", "silk-text")}${label(490, 442, 30, "3-220", "silk-text")}
  ${label(592, 456, 30, "R1", "silk-text")}${label(592, 512, 30, "R2", "silk-text")}${label(592, 562, 30, "R3", "silk-text")}${label(1330, 714, 34, "S-RAM LH5164", "silk-text")}${label(1204, 780, 30, "C14", "silk-text")}
  ${label(816, 818, 32, "4.194304MHz", "silk-text")}${label(844, 882, 30, "C3", "silk-text")}${label(876, 910, 28, "1µ/50V", "silk-text")}${label(880, 1036, 30, "C4", "silk-text")}${label(874, 1094, 28, "1µ/50V", "silk-text")}
  ${label(1066, 990, 32, "LH5164", "silk-text")}${label(1080, 1036, 32, "S-RAM", "silk-text")}${label(556, 990, 30, "R6", "silk-text")}${label(402, 1084, 30, "R5", "silk-text")}${upright(1514, 1000, 30, "AMP IR3R40", "silk-text")}${upright(410, 520, 28, "P2", "silk-text")}
  ${dots("hole", 48, [[272, 1498], [1642, 1530]])}${dots("solder", 50, [[266, 314], [1712, 340]])}${dots("hole", 24, [[266, 314], [1712, 340]])}
  ${range(4, (i) => lifted("chip", 362 + i * 60, 152, 44, 142, 6) + disc(396 + i * 50, 362, 20, 36))}
  ${disc(938, 130, 36, 42)}${disc(1276, 134, 36, 42)}${resistor(992, 250)}${resistor(1374, 212, true)}${can(1070, 214, 82, 152)}
  ${resistor(486, 468)}${resistor(486, 518)}${resistor(486, 570)}${disc(520, 626, 36, 20)}
  ${resistor(476, 756, true)}
  ${can(1484, 296, 34, 84)}${disc(1566, 306, 24, 34)}${disc(1566, 434, 22, 34)}${disc(1572, 598, 22, 38)}${disc(1666, 670, 44, 20)}${disc(1318, 772, 36, 18)}
  ${disc(244, 690, 46, 17)}${disc(246, 742, 80, 20)}${disc(504, 884, 34, 18)}${disc(196, 1172, 17, 36)}
  ${chip(1256, 318, 164, 352, "x", 25.5, `${upright(1374, 498, 34, "LH5164LN-10", "etch")}${upright(1326, 498, 30, "JAPAN", "etch")}${upright(1282, 498, 30, "8846 3D", "etch")}${dot("metal", 1288, 348, 17)}`, 60)}
  ${chip(1152, 884, 352, 164, "y", 25.5, `${label(1330, 942, 34, "LH5164LN-10", "etch")}${label(1330, 984, 28, "JAPAN", "etch")}${label(1330, 1026, 28, "8847 1D", "etch")}${dot("metal", 1184, 1022, 16)}`, 54)}
  ${chip(1556, 776, 146, 118, "y", 17, label(1626, 846, 26, "IR3R40", "etch"), 46)}
  ${resistor(454, 1000, true)}${resistor(504, 1000, true)}
  ${can(1654, 994, 168, 84)}
  ${dots("hole", 21, [[1586, 1204], [1582, 1332], [1580, 1460]])}`;
const DMG_MAIN_BACK = fit({ x: -26, y: 3.2, sx: 0.2287, sy: 0.2347 }, boardSide(DMG_BACK_BASE, [
  tall(16, "metal", [496, 648, 92, 208], `${lifted("metal", 496, 648, 92, 208, 44)}${lines("shine", "M514 700V800", 9)}${upright(536, 752, 28, "4.194304", "stamp")}`),
  tall(26, "metal", [1424, 46, 352, 202], `${lifted("metal", 1424, 90, 352, 158, 8)}${box("chip", 1536, 138, 166, 42, 4)}${box("rubber", 1620, 46, 72, 46, 6)}${box("rubber", 1622, 142, 78, 34, 4)}`),
  tall(18, "rubber", [636, 826, 156, 82], can(640, 826, 152, 82)), tall(18, "rubber", [636, 1000, 152, 80], can(636, 1000, 152, 80)),
  tall(7, "chip", [686, 445, 394, 280], `${chip(686, 445, 394, 280, "xy", 17.5, `${label(884, 566, 44, "DMG-CPU", "etch")}${label(884, 612, 40, "LR35902", "etch")}${label(884, 656, 36, "8907 D", "etch")}<circle class="facet" cx="732" cy="490" r="19" stroke-width="5"/>`, 62)}`),
  tall(30, "metal", [40, 388, 320, 266], `${lifted("metal", 40, 388, 320, 266, 14, 12)}${box("pcb-dark", 98, 494, 36, 34)}${lines("facet", "M300 392V650M230 430H248V452M230 582H248V600", 6)}`),
  tall(30, "rubber", [1598, 416, 296, 172], `${lifted("rubber", 1598, 416, 296, 172, 10, 12)}${lines("facet", "M1664 420V586M1664 556H1700V500", 5)}`),
  tall(34, "metal", [166, 44, 156, 156], `${capacitor(244, 122, 78)}`, true),
  tall(34, "metal", [1704, 750, 156, 156], `${capacitor(1782, 828, 78)}`, true),
  tall(38, "slot", [214, 1104, 1508, 536], `
  ${box("part-shade", 390, 1120, 1164, 520)}
  <path class="slot" d="M330 1104H1590L1646 1160V1250H1722V1312H1680V1356H1722V1400H1646V1490L1604 1540H1550V1640H374V1520L290 1440V1390L214 1340V1318H256V1282H214V1254H290V1150Z"/>
  <path class="slot-face" d="M430 1172H1510V1284H430Z"/>${lines("slot-edge", "M384 1140H1554V1640M384 1140V1610M430 1172V1610M1510 1172V1610M430 1284H1510", 7)}${lines("shine", "M400 1126H1534", 8)}`),
]));

// The headphone board lies with its solder to the player. The socket is on its far side,
// and opens through the bottom of the case.
export const DMG_JACK_OUTLINE = "M62 576H225L236 584V642H71V611H62Z";
const DMG_JACK_FRONT = boardSide(`${slab("pcb", DMG_JACK_OUTLINE, 2)}
  ${lines("tracks", "M82 588H150L158 597H236M72 598H92L112 612H150M92 624H112L124 634H176M72 635L84 628M180 612H206V600M206 640V626H232M112 588V600H134", 2)}
  ${joints(3.4, [[69, 583], [96, 586], [110, 586], [124, 582], [136, 582], [147, 582], [159, 582], [69, 605], [79, 614], [97, 618], [111, 618], [132, 597], [132, 630], [79, 636]])}
  ${[[167, 584, 10, 16], [181, 583, 17, 11], [203, 584, 12, 18], [162, 626, 14, 15], [197, 625, 14, 15]].map((at) => box("solder", ...at, 2)).join("")}
  ${dots("rubber", 9, [[152, 620], [223, 620]])}${dots("metal", 5.4, [[152, 620], [223, 620]])}${lines("facet", "M149 620h6M152 617v6M220 620h6M223 617v6", 1.4)}${dots("chip", 3.4, [[189, 605], [189, 629]])}
  ${label(189, 619, 7, "DMG JACK", "silk-text")}`);
const DMG_JACK_REAR = boardSide(`${slab("pcb-tan", "M335 576V611H326V642H161V584L172 576Z", 2)}
  ${[[274, 612], [296, 602], [311, 602]].map(([x, y]) => `<g transform="translate(${x} ${y}) scale(.24)">${resistor(0, 0, true)}</g>`).join("")}${box("smd-end", 243, 577, 44, 9, 1)}`);

// Where each rubber mat lies, as printed on the Color's board: the D-pad's, the one
// under A and B, and the one under Select and Start.
export const CGB_GUIDES = ["M76 1100H142Q210 1060 260 1060 420 1060 462 1190V1440Q460 1468 430 1470H380Q330 1508 250 1508 130 1500 72 1410", "M816 1184Q830 1166 850 1176L960 1138Q1100 1116 1110 1240 1106 1330 1020 1352L950 1376Q940 1412 900 1408L850 1424Q690 1440 682 1310 690 1220 780 1200Z", "M440 1546H756L782 1570 774 1584Q790 1620 774 1656L782 1668 756 1694H440L414 1668 422 1656Q404 1620 422 1584L414 1570Z"];
export const CGB_FRONT_TRACE = { x: -4.4, y: 16, sx: 0.3067, sy: 0.3037 };
// The lettering on the front, and the ringed test points it names, read off a scan of a bare
// CGB-CPU-01. The last two lists read upwards. The pins are the cartridge's, from the third on.
const CGB_NAMES = [[221, 150, "D3K"], [471, 153, "P2VSS"], [444, 243, "VEE"], [492, 246, "VCOM"], [543, 250, "LDR5"], [565, 287, "LDB1"], [600, 264, "LDB0"], [621, 247, "LDB2"], [642, 221, "PS"], [675, 235, "DCK"], [667, 161, "LP"], [721, 189, "TST3"], [645, 305, "VDD3"], [698, 312, "V0"], [722, 288, "V2"], [746, 254, "V3"], [783, 255, "V4"], [794, 305, "V1"], [850, 275, "V7"], [883, 272, "V8"], [915, 302, "V6"], [821, 323, "V5"], [919, 334, "V9"], [808, 357, "REVC"], [1001, 389, "U4VDD"], [839, 159, "IR"], [900, 159, "D3A"], [972, 525, "SW1VCC"], [624, 371, "LDB4"], [572, 383, "LDG0"], [578, 432, "LDG3"], [584, 470, "LDG4"], [630, 464, "LDB3"], [341, 248, "P2VDD"], [387, 240, "R0"], [260, 283, "R1"], [317, 313, "Q1B"], [417, 318, "P2VCC"], [125, 292, "Q2E"], [169, 317, "D4"], [195, 360, "D4"], [298, 365, "R2"], [339, 365, "R3"], [476, 366, "LDR2"], [536, 363, "LDR4"], [434, 393, "MOD"], [492, 400, "SPL"], [366, 424, "NMI"], [433, 425, "SPS"], [370, 447, "M1"], [430, 457, "CLS"], [484, 483, "LDR0"], [538, 483, "LDR1"], [237, 442, "P3-SOUT"], [241, 471, "P3-SIN"], [90, 422, "2"], [175, 442, "1"], [175, 485, "3"], [178, 527, "5"], [91, 543, "6"], [229, 516, "R4"], [214, 550, "P3-SCK"], [206, 567, "P3-P14"], [472, 601, "VIN"], [517, 600, "RES"], [270, 655, "LIN"], [270, 684, "RIN"], [285, 714, "VR1SO1"], [284, 743, "VR1SO2"], [392, 759, "U3ROUT"], [463, 772, "RA2LOUT"], [336, 778, "P1GND"], [351, 823, "SW"], [363, 855, "RA2ROUT"], [137, 674, "VR1GND"], [496, 644, "1"], [242, 931, "GND"], [941, 953, "VDD"], [697, 594, "Ø"], [915, 558, "VCC"], [945, 585, "SW1R1"], [905, 632, "COM"], [832, 679, "U10BE"], [954, 703, "RVEE"], [969, 754, "VDD5"], [828, 773, "U10B"], [653, 646, "12"], [695, 700, "98"]];
const CGB_RISING = [[520, 162, "LDR3"], [544, 144, "LDG1"], [583, 142, "LDG2"], [606, 142, "LDG5"], [670, 430, "LDB5"], [440, 615, "HPLBC"], [474, 674, "U3LOUT"], [362, 697, "SPKBC"], [387, 697, "HPRBC"], [279, 921, "VIN"], [299, 936, "RES"]];
const CGB_PINS = ["D7", "D6", "D5", "D4", "D3", "D2", "D1", "D0", "A15", "A14", "A13", "A12", "A11", "A10", "A9", "A8", "A7", "A6", "A5", "A4", "A3", "A2", "A1", "A0", "CS", "RD", "WR", "Ø"];
const CGB_TEST_POINTS = [[190, 139], [475, 188], [535, 199], [558, 198], [576, 176], [471, 216], [494, 216], [547, 221], [587, 216], [338, 265], [380, 256], [284, 276], [417, 290], [346, 306], [117, 307], [146, 307], [308, 381], [330, 381], [464, 387], [529, 380], [547, 395], [399, 416], [465, 416], [496, 414], [524, 411], [547, 417], [399, 439], [484, 432], [507, 432], [530, 432], [552, 442], [204, 508], [603, 176], [597, 197], [611, 214], [639, 194], [661, 179], [686, 179], [668, 205], [641, 272], [750, 272], [772, 269], [746, 293], [771, 299], [723, 305], [854, 292], [877, 292], [847, 316], [872, 316], [895, 325], [846, 346], [841, 175], [900, 175], [1011, 356], [976, 495], [631, 385], [622, 435], [639, 423], [469, 618], [503, 615], [437, 656], [444, 677], [367, 656], [388, 656], [235, 648], [235, 677], [235, 706], [235, 736], [137, 692], [416, 730], [341, 750], [359, 792], [394, 817], [458, 792], [699, 564], [951, 550], [983, 560], [871, 656], [916, 647], [933, 673], [964, 723], [827, 744]];
const cgbFront = (by) => traced(CGB_FRONT_TRACE, `
  ${lifted("metal", 40, 418, 60, 150)}${box("resistor", 1032, 530, 32, 32, 3)}
  ${box("ir-dark", 210, 44, 48, 74, 22)}${box("ir-blue", 284, 44, 48, 74, 22)}${lines("shine", "M224 62V96M298 62V96", 7)}
  ${slab("pcb", "M118 115H1090V330H1035V585H1098V740H1108V990H76V150H118Z", 9)}
  ${lines("gaps", CGB_FRONT_COPPER.gaps, 4)}${specks("hole-dot", 4, CGB_FRONT_COPPER.vias)}
  
  
  ${box("silk-line", 486, 654, 182, 52)}${specks("joint", 5, grid(498, 664, 12, 3, 14.4, 16))}${dots("silk-ring", 29, [[766, 780]])}${lines("silk", "M766 762V798", 6)}${lines("silk", "M150 394H186M160 384L178 394 160 404ZM80 424V560H166V430H80", 4)}
  ${specks("gold-dot", 5, CGB_TEST_POINTS)}${dots("silk-ring", 10, CGB_TEST_POINTS)}${CGB_NAMES.map(([x, y, text]) => label(x, y, 18, text, "silk-text")).join("")}
  ${CGB_RISING.map(([x, y, text]) => upright(x, y, 18, text, "silk-text", -90)).join("")}${CGB_PINS.map((text, i) => upright(319 + i * 21.75, 943, text.length > 2 ? 12 : 17, text, "silk-text", -90)).join("")}
  ${label(592, 746, 40, "CGB-CPU-01", "silk-text")}
  ${slab("pcb-white", "M76 984H188L228 956H920L970 984H1108V1420H1114V1560L1060 1880 822 1915H330L300 1880H110Q78 1860 76 1820Z", 9)}
  ${lines("white-trace", CGB_FRONT_COPPER.pale, 4)}${specks("ink-hole", 5, CGB_FRONT_COPPER.inkvias)}
  ${box("silk-line", 422, 810, 584, 118)}${label(736, 894, 90, "898-1902", "stamp")}
  ${joints(12, Array.from({ length: 30 }, (_, i) => [274 + i * 21.8, i % 2 ? 976 : 998]))}${box("joint", 242, 946, 24, 44, 12)}${box("joint", 916, 988, 52, 22, 11)}
  
  ${[[180, 1106, "P02"], [146, 1178, "P01"], [310, 1258, "P00"], [202, 1316, "P03"], [812, 1242, "P11"], [936, 1160, "P10"], [1046, 1182, "U10E"], [550, 1572, "P12"], [754, 1484, "P13"], [568, 1508, "VR22"], [342, 1538, "U5"], [900, 1064, "BT+"], [508, 1746, "P4"], [668, 1732, "P5"], [586, 1722, "P5LOUT"], [246, 1022, "31"], [294, 1032, "30"], [404, 1048, "25"], [512, 1038, "20"], [622, 1048, "15"], [730, 1034, "10"], [840, 1048, "5"], [982, 1018, "1"], [219, 980, "32"], [929, 977, "2"], [923, 1547, "BT-"], [1060, 1236, "U9D"], [753, 1725, "P5ROUT"], [768, 1796, "SP1"], [642, 1838, "P5GND"], [394, 1678, "7"], [384, 1860, "4"], [474, 1779, "1"], [481, 1849, "2"], [533, 1843, "3"], [490, 1879, "4"], [514, 1879, "5"], [602, 1813, "2"], [697, 1807, "3"], [728, 1808, "5"], [679, 1904, "4"], [632, 1896, "1"]].map(([x, y, text]) => label(x, y, 18, text, "ink-text")).join("")}
  ${lifted("solder", 844, 1076, 70, 66, 12)}${lifted("solder", 908, 1446, 70, 68, 12)}
  ${lines("ink", "M114 1570L134 1552H356L380 1574V1680", 5)}
  ${shifted(by.dpad, lines("ink", CGB_GUIDES[0], 5) + goldPad(260, 1162, 0) + goldPad(256, 1402, 180) + goldPad(140, 1284, -90) + goldPad(374, 1280, 90))}
  ${shifted(halfway(by.b, by.a), lines("ink", CGB_GUIDES[1], 5))}${shifted(by.b, actionPad(790, 1312, 80, 112))}${shifted(by.a, actionPad(996, 1246, 80, 112))}
  ${shifted(halfway(by.select, by.start), lines("ink", CGB_GUIDES[2], 5))}${shifted(by.select, gridPad("gold", 450, 1594, 112, 54))}${shifted(by.start, gridPad("gold", 622, 1594, 112, 54))}
  ${label(262, 1106, 30, "UP", "ink-text")}${label(178, 1228, 30, "LEFT", "ink-text")}${label(376, 1226, 30, "RIGHT", "ink-text")}${label(256, 1474, 30, "DOWN", "ink-text")}
  ${label(988, 1330, 30, "A", "ink-text")}${label(796, 1408, 30, "B", "ink-text")}${label(478, 1538, 30, "SELECT", "ink-text")}${label(662, 1538, 30, "START", "ink-text")}
  ${dots("hole", 16, [[508, 1304], [428, 1428], [400, 1518], [796, 1532], [832, 1202], [1076, 1412], [104, 1488], [90, 1136]])}${dots("hole", 22, [[916, 1370]])}${dots("hole", 18, [[112, 222], [1060, 204], [116, 846], [1064, 844]])}
  ${box("rubber", 78, 992, 20, 56)}${box("rubber", 1080, 988, 20, 56)}
  ${box("silk-fill", 82, 430, 84, 94)}${joints(12, grid(108, 448, 2, 3, 36, 29))}${box("joint", 100, 536, 32, 20, 10)}${joints(16, [[98, 610], [98, 754]])}
  ${joints(17, [[506, 1778], [460, 1810], [548, 1794], [464, 1878], [546, 1880], [610, 1764], [702, 1756], [746, 1756], [780, 1820], [780, 1872]])}${box("joint", 578, 1856, 40, 58, 5)}${box("joint", 700, 1850, 40, 58, 5)}${dots("hole", 13, [[504, 1816], [674, 1792], [674, 1864]])}
  ${box("part-shade", 124, 1590, 260, 300)}${slab("pcb", "M112 1590L132 1572H344L364 1590V1876H112Z", 8)}
  ${smds("smd-dark", 34, 16, [[150, 1592], [150, 1614], [150, 1660], [224, 1592, 1], [246, 1590, 1], [270, 1596, 1], [292, 1592], [292, 1614], [220, 1690], [258, 1730], [152, 1770], [152, 1794], [158, 1826, 1], [178, 1826, 1], [214, 1742], [262, 1690], [308, 1690, 1], [286, 1762], [330, 1780, 1], [292, 1850]], "")}
  ${smds("smd-tan", 32, 22, [[148, 1636], [282, 1712], [244, 1780], [288, 1806], [246, 1838, 1], [220, 1716]], "")}${lifted("chip", 232, 1636, 44, 40, 2, 5)}${lifted("chip", 176, 1692, 32, 44, 2, 5)}
  ${lines("legs", "M100 1716H132M100 1754H132M100 1792H132M344 1700H384M344 1736H384M344 1780H384M344 1836H384", 12)}`);

// The flat drawing's battery contacts. The solid ones are parts of their own.
export const BATTERY_CONTACTS = `<path class="metal" d="M168 1120L186 1130 196 1210 176 1320 160 1240Z"/><path class="metal" d="M160 1410L186 1400V1500L156 1560 150 1440Z"/>${lines("spring", "M196 1500L204 1424 216 1504 226 1428 238 1502 248 1434 260 1496 270 1442 280 1490", 10)}`;
const CGB_BACK_BASE = `
  ${box("ir-blue", 810, 44, 46, 80, 20)}${box("ir-dark", 882, 44, 46, 80, 20)}${lines("shine", "M824 62V104M896 62V104", 7)}
  ${slab("pcb", "M62 125H824V135H1012V158H1048V400H1068V990H62V590H128V440H88V340H62Z", 9)}
  ${lines("gaps", CGB_BACK_COPPER.gaps, 4)}${specks("hole-dot", 4, CGB_BACK_COPPER.vias)}
  
  ${box("gold", 64, 174, 66, 108)}${box("gold", 980, 188, 66, 86)}${dots("hole", 22, [[98, 214], [1016, 226]])}${box("gold", 166, 206, 40, 40)}${box("chip", 178, 218, 16, 16)}${box("gold", 392, 578, 32, 32)}${box("gold", 700, 348, 32, 32)}${dot("gold", 684, 326, 18)}
  ${box("silk-line", 764, 378, 108, 184)}${box("silk-line", 88, 404, 128, 216)}${dots("silk-ring", 24, [[684, 326]])}
  ${[[282, 158, "R10"], [532, 276, "P2"], [592, 326, "U1"], [642, 284, "D1"], [634, 330, "CL1"], [330, 408, "U2"], [236, 380, "R1"], [116, 424, "ON"], [168, 656, "SW1"], [152, 694, "R2"], [154, 722, "R22"], [152, 752, "R5"], [396, 698, "U7"], [488, 710, "C39"], [350, 688, "U10"], [370, 768, "R17"], [548, 678, "U6"], [502, 774, "C44"], [824, 676, "RA1"], [922, 774, "VR1"], [994, 176, "Q3"], [956, 222, "C42"], [852, 226, "R23"], [912, 510, "RA3"], [914, 576, "C4"], [946, 576, "C5"], [786, 594, "C46"], [784, 640, "C18"], [740, 576, "C45"], [710, 602, "25"], [736, 602, "26"], [762, 602, "27"]].map(([x, y, text]) => label(x, y, 18, text, "silk-text")).join("")}
  ${upright(412, 310, 18, "C24", "silk-text")}${upright(504, 306, 18, "C28", "silk-text")}${upright(742, 470, 18, "X1", "silk-text")}${upright(632, 700, 18, "U3", "silk-text")}
  ${box("rubber", 338, 148, 440, 40, 5)}${lines("legs", range(48, (i) => `M${366 + i * 8.2} 236V264`), 4.4)}${lifted("socket", 344, 164, 428, 74, 5, 8)}${lines("facet-warm", "M362 208H756", 4)}
  ${chip(238, 258, 88, 110, "x", 11, label(282, 306, 15, "CGB-REG", "etch") + label(282, 326, 14, "IR3E06N", "etch") + label(282, 346, 14, "9831 C", "etch"), 28)}
  ${chip(248, 434, 118, 166, "y", 9, upright(284, 518, 17, "LH52256CVT", "etch") + upright(328, 518, 17, "9829 7", "etch"), 20)}
  ${chip(684, 658, 80, 112, "x", 11, upright(710, 714, 14, "IR3R53N", "etch") + upright(736, 714, 14, "9816 a", "etch"), 32)}
  ${chip(248, 696, 30, 36, "y", 11, "", 10)}${chip(292, 696, 30, 36, "y", 11, "", 10)}${chip(422, 694, 38, 34, "y", 12, "", 12)}${chip(572, 678, 42, 36, "y", 12, "", 14)}${chip(812, 622, 26, 24, "y", 8, "", 8)}${chip(896, 462, 30, 36, "x", 9, "", 8)}${chip(946, 462, 30, 36, "x", 9, "", 8)}
  ${lifted("chip", 672, 284, 34, 22, 2, 5)}${lifted("chip", 806, 278, 26, 24, 2, 5)}${lifted("chip", 890, 246, 26, 24, 2, 5)}${lifted("chip", 990, 304, 22, 22, 2, 5)}${lifted("chip", 948, 152, 26, 24, 2, 5)}
  ${smds("smd-dark", 28, 14, [[268, 174], [198, 384, 1], [188, 680], [188, 710], [188, 740], [272, 750], [314, 750], [252, 640, 1], [736, 284], [848, 244, 1], [882, 556, 1], [754, 614, 1], [932, 360, 1]])}
  ${smds("smd-tan", 28, 18, [[162, 306, 1], [162, 354, 1], [442, 290, 1], [472, 290, 1], [544, 302, 1], [306, 636, 1], [444, 748], [540, 630], [606, 630], [656, 630], [612, 736, 1], [796, 240], [930, 234], [886, 344, 1], [934, 528, 1], [836, 586], [736, 314], [816, 684, 1], [816, 732, 1], [204, 762]])}
  ${smds("smd-dark", 26, 14, [[776, 306], [806, 318], [820, 344, 1], [844, 384, 1], [906, 300], [906, 322], [960, 270], [960, 420, 1], [984, 420, 1], [880, 470, 1], [990, 350], [990, 372], [218, 640, 1], [130, 640], [500, 750], [664, 684, 1]])}
  ${smds("smd-tan", 26, 16, [[838, 300], [838, 320], [964, 400], [982, 470, 1], [840, 424, 1], [840, 480, 1], [716, 590, 1], [566, 750], [450, 250], [502, 302, 1], [396, 720, 1], [234, 306, 1]])}
  ${[[142, 300, "C23"], [142, 372, "C34"], [252, 200, "R9"], [318, 232, "C3"], [318, 660, "C33"], [430, 660, "C41"], [528, 660, "C17"], [536, 734, "C15"], [838, 674, "C13"], [766, 414, "R18"], [866, 290, "R14"], [934, 350, "C43"], [820, 268, "Q4"], [1010, 292, "R7"], [1010, 312, "R8"], [566, 292, "C29"]].map(([x, y, text]) => label(x, y, 15, text, "silk-text")).join("")}
  ${box("resistor", 84, 526, 48, 28, 4)}${lines("legs", "M192 460H214M192 490H214M192 520H214M192 574H214", 12)}
  ${lines("legs", "M862 624H912M862 652H912M862 680H912M862 708H912M862 736H912", 12)}
  ${slab("pcb-white", "M62 985H1068V1100H1064Q1040 1110 1064 1140V1420H1086V1680Q1090 1810 1064 1832L990 1846 986 1760H846V1880L720 1904H352V1840L300 1790H62Z", 9)}
  ${lines("white-trace", CGB_BACK_COPPER.pale, 4)}${specks("ink-hole", 5, CGB_BACK_COPPER.inkvias)}
  
  ${lines("ink", "M176 1076H222V1064H322V1144H222V1132H206V1284H178M172 1350V1322H206V1346M250 1344L318 1390V1450L268 1490V1516H180M786 1554L818 1530H858M930 1530H975M996 1528H1018M786 1580V1620M1044 1610V1650", 5)}
  ${dots("ink-ring", 25, [[652, 1292], [90, 1410], [1052, 1462]])}${dots("ink-ring", 15, [[347, 1152], [341, 1470]])}${lines("ink", "M339 1152H355M347 1144V1160M333 1470H349M290 1168L312 1180M354 1168L372 1156M310 1216L320 1204M344 1204L352 1216M712 1390L722 1398M744 1398L756 1390M712 1430L722 1420M744 1420L756 1430M740 1478L750 1488M774 1488L784 1478M740 1520L750 1510M774 1510L784 1520M350 1500L360 1510M384 1510L396 1500M350 1546L360 1536M384 1536L396 1546", 5)}
  ${dots("hole", 16, [[332, 1194], [372, 1522], [734, 1410], [762, 1500], [652, 1292], [90, 1410], [1052, 1462]])}${dot("hole", 248, 1364, 25)}
  ${[[398, 1066, "C10"], [580, 1070, "P1"], [288, 1166, "BT+"], [134, 1206, "C35"], [580, 1478, "R20"], [594, 1540, "VR2"], [902, 1508, "C22"], [956, 1554, "C32"], [740, 1564, "C30"], [490, 1660, "F1"], [554, 1652, "EM6"], [616, 1652, "EM7"], [740, 1770, "P4"]].map(([x, y, text]) => label(x, y, 22, text, "ink-text")).join("")}
  ${label(830, 1222, 40, "©1998", "ink-text")}${label(828, 1268, 50, "Nintendo", "ink-text")}${label(830, 1312, 44, "CGB-CPU-01", "ink-text")}
  ${[[462, 1500, "EM3"], [452, 1622, "EM4"], [660, 1530, "D2"], [360, 1650, "EM5"], [764, 1640, "EM8"], [1010, 1610, "C31"], [120, 1416, "C36"], [246, 1548, "BT-"]].map(([x, y, text]) => label(x, y, 18, text, "ink-text")).join("")}
  
  ${box("copper", 874, 1378, 46, 46)}${box("chip", 888, 1392, 18, 18)}
  ${lifted("metal", 216, 1088, 90, 30)}${BATTERY_CONTACTS}
  ${smds("smd-dark", 34, 20, [[380, 1084], [562, 1490], [486, 1574, 1], [506, 1524, 1], [516, 1572, 1], [640, 1540, 1], [640, 1576, 1], [382, 1664, 1], [382, 1710, 1]], "ink")}${smds("smd-tan", 42, 26, [[868, 1524], [720, 1578], [712, 1606, 1], [552, 1672], [602, 1672], [1024, 1544, 1]], "ink")}
  ${lifted("chip", 548, 1562, 58, 52, 3, 6)}${dot("metal", 576, 1592, 17)}${lifted("chip", 474, 1680, 44, 42, 3, 6)}${lifted("chip", 596, 1700, 46, 40, 3, 6)}${lifted("chip", 676, 1692, 58, 46, 3, 6)}${box("led", 682, 1660, 44, 18, 6)}
  ${joints(16, [[792, 1674], [792, 1710], [792, 1750], [792, 1788], [1042, 1664], [1042, 1702], [1042, 1738], [392, 1804], [392, 1862]])}`;
const CGB_BACK = fit({ x: -2, y: 15, sx: 0.3172, sy: 0.304 }, boardSide(CGB_BACK_BASE, [
  tall(9, "chip", [776, 384, 74, 172], `${lifted("chip", 776, 384, 74, 172, 12)}${upright(804, 470, 21, "KDS 9835", "etch")}${upright(830, 470, 22, "8.388", "etch")}`),
  tall(14, "metal", [132, 428, 56, 158], `${lifted("metal", 132, 428, 56, 158)}${lines("facet", "M136 482H184M136 536H184", 4)}`),
  tall(22, "rubber", [850, 1692, 136, 136], `${dot("rubber", 918, 1760, 68)}${dot("ir-dark", 918, 1760, 46)}${lines("shine", "M880 1744A42 42 0 0 1 910 1720", 7)}`, true),
  tall(5, "chip", [420, 374, 282, 200], `${chip(420, 374, 282, 200, "xy", 10, `${label(560, 440, 32, "CPU CGB", "etch")}${label(560, 492, 24, "JAPAN", "etch")}${label(560, 526, 26, "9835 I", "etch")}<circle class="facet" cx="454" cy="406" r="12" stroke-width="4"/><circle class="facet" cx="670" cy="530" r="12" stroke-width="4"/>`, 26)}`),
  tall(20, "metal", [1016, 392, 122, 148], `${lifted("metal", 1016, 392, 122, 148, 6)}${lines("facet", "M1040 396V536M1060 430H1100M1060 500H1100", 5)}`),
  tall(19, "slot", [62, 780, 1004, 270], `
  <path class="slot" d="M62 792H170L176 780H968L984 792H1066V950H1064V1040H966L960 1050H164V1040H66V950H62Z"/><path class="slot-face" d="M204 850H950V1010H204Z"/>
  ${lines("slot-edge", "M166 784V1044M204 850V1040M978 790V1044M204 850H978M66 900H166M66 976H166M978 900H1064M978 976H1064", 5)}${lines("shine", "M186 800H950", 7)}${dots("hole", 16, [[94, 842], [1034, 836]])}`),
  tall(18, "metal", [60, 1092, 84, 84], `${capacitor(102, 1134, 42)}`, true),
  tall(18, "metal", [46, 1468, 104, 104], `${capacitor(98, 1520, 52)}`, true),
  tall(20, "metal", [826, 1570, 124, 124], `${capacitor(888, 1632, 62)}`, true),
  tall(12, "rubber", [44, 1570, 304, 304], `${speaker(196, 1722, 152, true)}`, true),
  tall(18, "rubber", [422, 1736, 172, 260], `${lifted("rubber", 422, 1736, 172, 220, 6, 12)}${lines("facet", "M430 1790H586M470 1744V1786M546 1744V1786M430 1890H586", 5)}${dot("rubber", 508, 1962, 34)}`),
  tall(18, "rubber", [632, 1770, 86, 196], `${lifted("rubber", 632, 1770, 86, 196, 5, 10)}${lifted("metal", 634, 1850, 82, 80, 3, 5)}`),
]));

// A phone held sideways has no real counterpart, so its contacts sit on a board
// cut to the wide case. The real mainboards still fit behind it.
function wideBoard(screen, { dpad: [px, py], b, a, select, start }, colour) {
  return `
    ${slab(colour, WIDE_OUTLINE, 3)}
    ${copper(1.6, bus([[px, py - 50], [px + 50, 40], [screen.x + 20, 40]], 4, 4), bus([[px + 40, py + 50], [screen.x - 8, py + 74], [screen.x + 10, py + 74]], 5, 4),
      bus([[b[0], b[1] - 30], [b[0] - 30, 52], [screen.x + screen.width - 10, 52]], 5, 4), bus([[a[0], a[1] + 30], [a[0], 200], [a[0] - 40, 246], [screen.x + screen.width - 10, 246]], 5, 4), `M${select[0]} ${select[1]}H${screen.x}M${start[0]} ${start[1]}H${screen.x + screen.width}`)}
    ${dots("hole", 6, [[44, 48], [656, 48], [60, 262], [640, 262]])}
    ${splitPad(px, py - 41, 15, true)}${splitPad(px, py + 41, 15, true)}${splitPad(px - 41, py, 15)}${splitPad(px + 41, py, 15)}
    ${[b, a].map(([x, y]) => actionPad(x, y, 34, 42)).join("")}
    ${[select, start].map(([x, y]) => gridPad("carbon", x - 20, y - 10, 40, 20)).join("")}`;
}

// The parts are on the far side of the LCD board, drawn as seen from behind from
// photographs of DMG-LCD-06 (iFixit, "Game Boy Teardown", steps 4 and 5).
const DMG_LCD_PARTS = `${lines("pour", "M43 145h53v102h-53zM88 286h20v35h-20zM344 121h23v110h-23zM217 166h74v84h-74zM483 206h26v77h-26zM407 324h25v48h-25zM287 414h162v24h-162zM446 434h125v27h-125zM288 453h48v59h-48zM214 520h106v48h-106zM264 540h51v83h-51zM333 559h33v114h-33zM369 559h26v114h-26zM246 685h115v28h-115zM174 374h65v16h-65zM476 65L566 109L566 196L497 196L497 166L476 166Z")}
  ${lines("legs", "M354 128L354 225M458 447L561 447M253 698L355 697M348 566L348 670M379 566L379 670M155 418L156 470M148 472L155 524M513 37L514 79M50 160L58 173M84 160L74 173M301 425L314 414M334 425L323 414M353 425L365 414M387 425L375 414M406 425L419 414M439 425L428 414M306 465L296 475M306 498L296 487M326 465L338 475M326 498L338 487M273 540L279 554M306 540L298 554M222 530L232 543M256 530L244 543M504 105L522 119M504 136L522 127M419 335L433 343M419 367L433 356M368 368L375 349M385 368L385 349M402 368L394 349", 2.4)}
  ${dots("hole", 16, [[64, 69], [525, 67], [65, 393]])}${dots("hole", 17, [[552, 387], [129, 684]])}${dots("hole", 8, [[71, 354], [546, 349], [566, 498], [58, 506], [379, 543], [53, 663], [386, 698], [205, 543], [238, 598], [419, 679], [332, 729], [556, 533], [157, 40], [390, 28]])}${dots("hole", 6, [[303, 117], [270, 364]])}
  ${lines("silk", [[71, 354], [546, 349], [566, 498], [58, 506], [379, 543], [53, 663], [386, 698], [205, 543], [157, 40], [390, 28]].concat([[512, 588]]).map(([x, y]) => `M${x - 13} ${y}a13 13 0 1 0 26 0a13 13 0 1 0 -26 0`).join(""), 2.4)}${label(512, 593, 14, "Z", "silk-text")}
  ${vias(3, [[149, 131], [274, 131], [64, 257], [199, 487], [423, 484]])}${joints(4, Array.from({ length: 21 }, (_, i) => [172 + i * 9.2, 32]))}
  ${dots("ceramic", 7, [[436, 71], [112, 354]])}${box("socket", 88, 105, 16, 32, 2)}${box("socket", 90, 289, 16, 30, 2)}${box("socket", 477, 167, 15, 28, 2)}
  ${box("pcb-tan", 220, 167, 70, 82, 2)}${lifted("chip", 225, 173, 60, 72, 6, 2)}${upright(249, 211, 15, "902", "etch")}
  ${lines("silk", "M361 66h48v40h-48z", 2.4)}${lifted("solder", 375, 64, 30, 26, 3, 4)}${lifted("metal", 366, 80, 40, 16, 2, 4)}${lines("silk", "M329 276h48v40h-48z", 2.4)}${lifted("solder", 343, 274, 30, 26, 3, 4)}${lifted("metal", 334, 290, 40, 16, 2, 4)}${lines("silk", "M52 445h48v40h-48z", 2.4)}${lifted("solder", 66, 443, 30, 26, 3, 4)}${lifted("metal", 57, 459, 40, 16, 2, 4)}
  ${box("solder", 504, 73, 24, 22, 3)}${box("solder", 503, 148, 25, 26, 3)}${box("solder", 504, 179, 24, 20, 3)}${lines("silk", "M366 331h38v22h-38zM376 138h50v146h-50z", 2.4)}
  ${[[459, 37], [207, 383]].map(([x, y]) => `<g transform="translate(${x} ${y}) scale(.42)">${resistor(0, 0)}</g>`).join("")}
  ${disc(441, 351, 12, 12)}${disc(238, 550, 11, 11)}${lines("silk", "M217 567a22 22 0 1 0 44 0a22 22 0 1 0 -44 0", 2.4)}
  ${lines("wire-yellow", "M68 690L58 712M95 690L83 712", 5)}
  ${label(178, 88, 17, "© 1989 Nintendo", "silk-text")}${label(190, 116, 17, "DMG-LCD-01", "silk-text")}${upright(164, 241, 28, "903-23", "stamp")}
  ${[[75, 101, "10V"], [65, 140, "100µ"], [104, 209, "C1"], [381, 58, "E1"], [428, 60, "R1"], [459, 66, "1KΩ"], [444, 154, "DA1"], [444, 189, "DA2"], [414, 223, "DAN215×4"], [446, 246, "DA3"], [446, 278, "DA4"], [322, 342, "E2"], [351, 350, "Q1"], [464, 343, "C4"], [469, 362, "47P"], [208, 372, "100Ω"], [206, 409, "R2"], [298, 380, "C6"], [351, 379, "C7"], [453, 408, "C8"], [510, 432, "J2"], [74, 438, "E3"], [386, 454, "0.68µ×5"], [405, 471, "50V"], [267, 471, "C9"], [387, 491, "C10"], [244, 508, "10V"], [246, 521, "100µ"], [338, 533, "C2"], [198, 585, "C5"], [193, 609, "390P"], [296, 682, "J3"], [486, 130, "C3"]].map(([x, y, text]) => label(x, y, 12, text, "silk-text")).join("")}
  ${[[334, 184, "J1"], [324, 643, "J5"], [408, 643, "J4"], [537, 174, "LED"], [470, 243, "30KVR"], [470, 303, "VR1"], [49, 701, "SP1"], [81, 701, "SP2"]].map(([x, y, text]) => upright(x, y, 12, text, "silk-text")).join("")}`;
const DMG_LCD_SIDE = [
  ...[136, 170, 227, 262].map((y) => tall(8, "chip", [377, y, 48, 20], lifted("chip", 377, y, 48, 20, 2, 3))),
  tall(7, "chip", [373, 330, 27, 21], lifted("chip", 373, 330, 27, 21, 2, 2)),
  tall(16, "rubber", [47, 173, 44, 55], can(47, 173, 44, 55)),
  tall(9, "rubber", [309, 378, 22, 38], can(309, 378, 22, 38)),
  tall(9, "rubber", [361, 377, 19, 39], can(361, 377, 19, 39)),
  tall(9, "rubber", [414, 377, 19, 39], can(414, 377, 19, 39)),
  tall(9, "rubber", [258, 470, 38, 25], can(258, 470, 38, 25)),
  tall(9, "rubber", [337, 471, 37, 19], can(337, 471, 37, 19)),
  tall(11, "rubber", [522, 109, 50, 26], can(522, 109, 50, 26)),
  tall(16, "rubber", [266, 552, 46, 55], can(266, 552, 46, 55)),
];
const DMG_LCD_BACK = {
  ...fit({ x: -17, y: 32.6, sx: 0.684 }, boardSide(DMG_LCD_PARTS, DMG_LCD_SIDE)),
};
// Boards are listed from the back of the console to the front, and posts are where the
// case screws to them, in shell coordinates.
const DMG_MAIN = { front: boardSide(DMG_MAIN_FRONT), back: DMG_MAIN_BACK };
const DMG_JACK = { front: DMG_JACK_FRONT, back: DMG_JACK_REAR };
const DMG_POSTS = [[40, 44], [357, 44], [40, 330], [357, 330], [44, 612], [292, 612]];
const CGB_POSTS = [[36, 46], [322, 46], [30, 296], [328, 296], [40, 540], [318, 540]];
const speakerWires = (path) => lines("wire-yellow", path);
// Outside a phone the contacts sit where they do on the real boards, so the
// photographs need only a small stretch to line up.
export const REAL_DMG_TRACE = { x: 1.5, y: -2.2, sx: 1.0073 };
export const REAL_CGB_TRACE = { x: -3.8, y: -3.1, sx: 1.0303, sy: 1.0099 };
const WIDE_OUTLINE = "M22 40L40 22H660L678 40V240L640 280H60L22 240Z";
const WIDE_DMG_MAIN = { x: 191, y: -4, sx: 0.8, lift: 0.7 };

const CONSOLES = {
  real: {
    dmg: { posts: DMG_POSTS, boards: (screen, controls) => [DMG_JACK, DMG_MAIN, {
      front: boardSide(traced(REAL_DMG_TRACE, dmgLcdBoard(settled(DMG_PADS, [DMG_LCD_TRACE, REAL_DMG_TRACE], controls))) + speakerWires("M338 515Q384 520 360 553M322 515Q376 530 350 563")), back: DMG_LCD_BACK,
    }] },
    cgb: { posts: CGB_POSTS, boards: (screen, controls) => [{ front: boardSide(traced(REAL_CGB_TRACE, cgbFront(settled(CGB_PADS, [CGB_FRONT_TRACE, REAL_CGB_TRACE], controls)))), back: fit(REAL_CGB_TRACE, CGB_BACK) }] },
  },
  upright: {
    dmg: { posts: DMG_POSTS, boards: (screen, controls) => [DMG_JACK, DMG_MAIN, {
      front: boardSide(dmgLcdBoard(settled(DMG_PADS, [DMG_LCD_TRACE], controls)) + speakerWires("M338 515Q384 520 366 556M322 515Q376 530 356 566")), back: DMG_LCD_BACK,
    }] },
    cgb: { posts: CGB_POSTS, boards: (screen, controls) => [{ front: boardSide(cgbFront(settled(CGB_PADS, [CGB_FRONT_TRACE], controls))), back: CGB_BACK }] },
  },
  wide: {
    dmg: { boards: (screen, controls) => [
      { front: fit(WIDE_DMG_MAIN, boardSide(DMG_MAIN_FRONT)), back: fit(WIDE_DMG_MAIN, DMG_MAIN_BACK) },
      { front: boardSide(wideBoard(screen, controls, "pcb")), back: boardSide("") },
    ] },
    cgb: { boards: (screen, controls) => [{
      front: boardSide(wideBoard(screen, controls, "pcb-white")),
      back: fit({ x: 76, y: 304, sx: 0.85, quarter: true }, CGB_BACK),
    }] },
  },
};

export function consoleInsides(model, form, screen, controls) {
  const { posts, boards } = CONSOLES[form][model];
  return { posts, boards: boards(screen, controls), batteries: batteriesFor(model, form) };
}

// The dark flex that the original Game Boy's LCD hangs from.
export function flexOf({ x, y, width: across, height: down }) {
  const width = Math.min(190, across - 26), middle = y + down / 2;
  return { x: x + (across - width) / 2, y: middle, width, height: 393 - middle };
}
// It is one glossy sheet with a corner cut off, and its foot is soldered down in a row.
export const flexShape = ({ width, height }) => `M2 0H${width - 34}V6H${width}V${height - 6}H${width - 34}V${height}H44L2 ${height - 32}Z`;
export function flexMarkup(size) {
  const { width, height } = size, foot = width - 34;
  return lines("flex flex-dmg", flexShape(size)) + lines("flex-shine", `M${width * 0.16} 0H${width * 0.44}L${width * 0.3} ${height}H${width * 0.2}ZM${width * 0.62} 0H${width * 0.7}L${width * 0.58} ${height}H${width * 0.53}Z`)
    + lines("flex-line flex-dmg", `M${foot} 4V${height - 3}`, 3) + lines("legs", range(15, (i) => `M${foot + 16} ${height - 62 + i * 3.7}h12`), 1.9)
    + dots("hole", 2.6, [[9, height - 40], [26, height - 21], [foot - 20, height - 26]]);
}
