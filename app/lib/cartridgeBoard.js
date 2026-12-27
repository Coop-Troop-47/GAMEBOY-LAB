// A cartridge's circuit board, drawn from a photograph of a DMG-DECN-02 in the
// Game Boy hardware database (https://gbhwdb.gekkio.fi/cartridges/DMG-ZLE-0/), in
// the photograph's coordinates. Its chips face the back of the cartridge and the
// large hole goes over the screw post. Only the parts the game has are fitted.
import { box, bus, chip, copper, dot, dots, grid, joints, label, lines, resistor, slab, traced, vias } from "./consoleBoards";

const OUTLINE = "M20 12H806V48H888V905H876V1056H24V905H10V60H20Z";
const HOLE = { x: 451, y: 785, radius: 66 };

const battery = `${box("metal", 440, 216, 70, 44)}${box("metal", 384, 200, 66, 90, 6)}${box("metal", 792, 214, 66, 50, 6)}
  ${dot("part-shade", 632, 250, 138)}<circle class="battery-ring" cx="620" cy="236" r="137"/>${dot("battery-can", 620, 236, 108)}
  ${lines("shine", "M540 190A92 92 0 0 1 600 146", 12)}
  <path class="metal" d="M548 202H726L764 214H800V260H764L726 272H548Z"/><rect class="battery-weld" x="580" y="212" width="98" height="46" rx="22"/>
  ${dots("hole", 6, [[620, 235], [660, 235]])}`;

export function cartridgeBoard({ mapper = "", hasBattery = false } = {}) {
  const controller = mapper.match(/MBC\d+/)?.[0];
  return `<g>${traced({ x: 290.5 - HOLE.x * 0.5, y: 472 - HOLE.y * 0.5, sx: 0.5 }, `
    ${slab("pcb", OUTLINE, 14)}
    <path class="pour" d="M40 30H190V90H40ZM560 30H700V84H560ZM500 400H760V492H520ZM800 540H872V900H800Z"/>
    ${copper(3, bus([[356, 390], [430, 390], [560, 470], [640, 510]], 10, 9), bus([[120, 460], [70, 520], [70, 820], [150, 900], [150, 935]], 6, 9),
    bus([[240, 880], [240, 935]], 9, 14), bus([[660, 868], [660, 935]], 12, 15), bus([[384, 600], [450, 600], [520, 540]], 7, 10), bus([[384, 700], [420, 690], [540, 700]], 6, 9))}
    ${vias(8, [...grid(468, 505, 2, 5, 26, 38), ...grid(806, 90, 1, 4, 0, 44), ...grid(854, 500, 1, 5, 0, 74), [106, 42], [184, 42], [260, 42], [338, 42], [414, 42], [400, 855], [426, 868]])}
    ${box("gold", 28, 30, 48, 48, 2)}${box("chip", 44, 46, 16, 16)}
    ${dot("hole", HOLE.x, HOLE.y, HOLE.radius)}${dot("inside-post", HOLE.x, HOLE.y, HOLE.radius * 0.82)}${dot("inside-hole", HOLE.x, HOLE.y, HOLE.radius * 0.36)}${dot("hole", 451, 352, 22)}${dot("hole", 854, 888, 20)}
    ${resistor(384, 116)}${resistor(824, 390, true)}
    ${chip(560, 512, 190, 356, "x", 23.5, `${label(656, 690, 25, "ROM", "ink-text")}${label(656, 724, 18, "GAMEBOY LAB", "ink-text")}`, 42)}
    ${controller ? chip(92, 336, 262, 124, "y", 24.5, label(222, 408, 30, controller, "ink-text"), 52) : joints(9, grid(105, 290, 11, 2, 24.5, 214))}
    ${hasBattery ? `${battery}${resistor(134, 116)}${resistor(102, 652, true)}
      ${chip(158, 160, 74, 86, "x", 20, "", 34)}${chip(188, 552, 144, 326, "x", 23.5, label(260, 722, 24, "SRAM", "ink-text"), 42)}`
    : `<circle class="silk-ring" cx="620" cy="236" r="137"/>${joints(9, [...grid(150, 570, 1, 13, 0, 23.5), ...grid(370, 570, 1, 13, 0, 23.5), [418, 244], [824, 240]])}`}
    ${Array.from({ length: 32 }, (_, i) => box("finger", 33 + i * 26.2, 938, 18, 116, 2)).join("")}
  `)}</g>`;
}
