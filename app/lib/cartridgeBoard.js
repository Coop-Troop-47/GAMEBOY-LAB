// The board in a cartridge, drawn from photographs in the Game Boy hardware database
// (https://gbhwdb.gekkio.fi): DMG-A06-01, the common Color board that saves with a
// battery (cartridge CGB-AHYE-0), and DMG-A07-01, the one with no RAM or battery
// (CGB-BSEP-0). The parts are on the side facing the back of the cartridge and the
// large hole goes over the screw post. Lettering and chip markings are our own.
// Everything is in the A06 photograph's coordinates, seen from the back.
import { box, chip, copper, dot, dots, label, lines, slab, traced, vias } from "./consoleBoards";

// One photograph unit in the 570 x 660 drawing, placed by the screw.
// Surface-mounted parts: a body between two soldered ends.
const smd = ([x, y, turned, resistor], scale = 1) => `<g transform="translate(${x} ${y})${turned ? " rotate(90)" : ""} scale(${scale})">`
  + `${box("gold", -19, -10, 38, 20, 3)}${box("legs-end", -16, -8, 9, 16)}${box("legs-end", 7, -8, 9, 16)}${box(resistor ? "resistor" : "capacitor", -9, -8, 18, 16)}</g>`;

// Each board is drawn in the coordinates of its own photograph, seen from the parts
// side, and placed by the screw hole. SCALE takes those of the battery board into
// the 570 x 660 drawing.
const SCALE = 0.2244;
const PLACE = { x: 285 - 1068 * SCALE, y: 480 - 1888 * SCALE, sx: SCALE };

const fingers = (i) => Math.round(46 + i * 66.15);

const FULL = {
  outline: "M24 20H1922V52Q1922 76 1946 76H2118Q2142 76 2142 100V2180H2150V2190L2140 2200V2520Q2140 2540 2120 2540H28Q8 2540 8 2520V2200L0 2190V44Q0 20 24 20Z",
  post: [1068, 1888, 157],
  holes: [[292, 272, 30], [862, 262, 30], [1058, 820, 42], [2073, 2135, 45]],
  slots: [],
  squares: [[65, 90], [747, 1908]],
  cuts: "M470 137H645V190H750V300H700V420H350V300H245L240 240L265 222H345V200H470ZM145 338H350V420H640V462H145Z"
    + "M205 520H345V600H400V545H600L700 470H760L800 520H830V560L870 600V650L940 720H1010V760L1100 850V880L1180 910V945H1080L960 820H900V900H720V940H660V1000L600 1060H480V1010L400 990L390 930H300L210 850V780L170 770V700L205 640Z"
    + "M900 150H1500C1700 175 1820 360 1820 560C1815 810 1650 935 1430 940C1290 945 1170 900 1095 840L1120 815C1200 870 1300 905 1430 900C1620 895 1770 780 1775 560C1775 380 1670 220 1490 195H900Z"
    + "M190 930H340V1110H250V1740H190ZM705 1120H985V1250L1105 1370V1650L890 1760H740V1660H705ZM1105 960H1250V1850L1105 1720Z"
    + "M180 1895H760V2020L940 2090H1100L1180 2060L1300 1900V1850H1840V1780L1900 1720V1000H1990V2180L2040 2230H180Z"
    + "M90 2195H2060V2290H90Z",
  traces: [
    // The supervisor chip, its resistor and the battery's lead.
    "M490 190V155L500 145H628V190", "M740 382H800L855 327V262", "M1100 165H910L900 175V300L820 385H740", "M190 368H225", "M190 428H225", "M262 368H350", "M262 425L300 440H600L650 420H760L800 385",
    // Out of the top of the mapper.
    "M575 598V545L640 482H745L800 537", "M610 598V560L650 520H720L752 556", "M645 598V575L677 543H700L718 600", "M465 598V545L440 520H340L305 505", "M430 598V575H330L300 578",
    // Its left side, down to the memory.
    "M335 645H300L230 715V760L150 840V870L120 900V1600L70 1660V1700", "M335 680H310L235 755V775L170 840V900", "M335 750H290L205 835V1030L250 1145", "M335 785H300L230 855V1280L250 1305", "M335 820H310L255 875V1190L280 1198", "M335 855H320L280 895V1140L300 1145",
    // Its right side, across to the large chip and down.
    "M770 645H800L890 735H960L1100 875V940L1163 1003H1245", "M770 680H800L880 760H945L1075 890V975L1157 1057H1245", "M770 715H795L870 790H930L1050 910V1010L1150 1110H1245", "M770 750H790L860 820H915L1028 933V1050L1143 1165H1245",
    "M770 785H850L1000 935V1640L960 1680V1760L760 1960", "M770 820H830L970 960V1630L930 1670L938 1700", "M770 855H815L945 985V1600L878 1668V1713", "M770 890H800L920 1010V1590",
    // Out of the bottom of the mapper, and the capacitors.
    "M573 985V1030L510 1095V1115", "M610 985V1040L540 1110", "M645 985V1050L585 1110", "M773 1010H750L690 1070V1115", "M860 1010H882L905 990V960", "M970 1070V1050L1000 1020", "M970 1142L950 1160H760L720 1125",
    // The memory's right side.
    "M815 1198H850L880 1230V1330L950 1400H1000", "M815 1252H835L862 1280V1350L958 1446V1510", "M815 1305L850 1320L897 1368V1480L958 1510", "M815 1362L853 1400V1510", "M815 1470H830L897 1537V1553", "M815 1580H860L998 1682", "M815 1630H845L938 1700", "M815 1688H830L878 1713",
    // Under the memory, fanning out to the contacts.
    ...[[360, 3, 2070], [382, 4, 2085], [404, 5, 2170], [427, 6, 2060], [449, 7, 2020], [471, 8, 2000], [493, 9, 1990], [535, 10, 1975], [560, 11, 1960], [595, 12, 1950], [618, 13, 1935], [642, 14, 1925]]
      .map(([x, i, turn]) => `M${x} 1895V${turn}L${fingers(i)} ${Math.min(2195, turn + Math.abs(fingers(i) - x))}V2250`),
    // Under the large chip, the same.
    ...[16, 17, 18, 19, 20].map((i, n) => `M${1395 + n * 25} 1852V${1900 + n * 12}L${fingers(i)} ${2140 + n * 4}V2250`),
    ...[21, 22, 23, 24].map((i, n) => `M${1515 + n * 25} 1852V${1900 - n * 8}L${1555 + n * 36} ${1945}V${2090 + n * 14}L${fingers(i)} ${2200 - n * 10}V2250`),
    "M1682 1922L1705 1950V2100L1700 2115V2250", "M1765 1922L1782 1945V2105L1766 2130V2250", "M1842 1920L1850 1945V2105L1832 2135V2250", "M1895 1888L1898 1900V2250",
    // The right-hand edge.
    "M1897 935V1180L1872 1205V1700L1935 1763V2185L1964 2215V2250", "M1830 1852L1945 1737V1760", "M1800 1872L1850 1852", "M1975 960L1897 1003H1830", "M1965 1020L1930 1057H1830", "M1965 1090L1943 1110H1830", "M1967 1162L1964 1165H1830",
    // The large chip's left side, from its vias.
    "M1210 1210H1245", "M1155 1245L1175 1232L1245 1228", "M1212 1282H1245", "M1158 1315L1180 1330H1245", "M1215 1352L1228 1377H1245", "M1160 1415L1180 1430H1245", "M1175 1473L1188 1485H1245", "M1200 1527L1215 1537H1245",
  ],
  vias: [[350, 78], [615, 73], [978, 70], [1287, 63], [1695, 65], [72, 293], [568, 172], [322, 340], [792, 337], [178, 368], [178, 428], [424, 495], [513, 495], [750, 490], [752, 558], [718, 607], [785, 607], [72, 535], [247, 562], [247, 643], [302, 690], [193, 757], [247, 730], [805, 722], [825, 778], [885, 778], [70, 800],
    [1840, 220], [2020, 218], [1158, 870], [1900, 842], [2070, 840], [95, 907], [275, 1038], [308, 1090], [735, 955], [882, 925], [905, 1038], [905, 1158], [858, 1195], [950, 1195], [853, 1510], [958, 1510], [897, 1553], [125, 1628], [100, 1683], [212, 1690], [878, 1713], [938, 1700], [998, 1682], [1055, 1670],
    [1105, 920], [1180, 1005], [1280, 945], [1370, 943], [1697, 912], [1972, 952], [1965, 1020], [1965, 1090], [1967, 1162], [2075, 1047], [1210, 1210], [1155, 1245], [1212, 1282], [1158, 1315], [1215, 1352], [1160, 1415], [1220, 1415], [1175, 1473], [1200, 1527], [2082, 1330], [1995, 1422], [1997, 1510], [1955, 1598], [1958, 1657], [2022, 1743],
    [210, 1750], [210, 1810], [210, 1872], [242, 1955], [352, 1975], [318, 2025], [243, 2028], [243, 2095], [30, 1918], [30, 1993], [88, 2123], [150, 2123], [88, 2185], [150, 2185], [580, 1940], [603, 2000], [705, 2050], [792, 2067], [848, 2093],
    [1270, 1907], [1297, 1980], [1225, 2035], [1510, 2033], [1682, 1922], [1765, 1922], [1842, 1920], [1800, 1872], [1895, 1888], [2025, 1830], [2035, 2018], [2100, 2018], [1980, 2078], [1980, 2145],
    ...Array.from({ length: 32 }, (_, i) => [fingers(i), 2253])],
  parts: [[243, 398, true, true], [305, 540, true], [815, 1010], [970, 1105, true], [1820, 868, true], [1970, 868, true], [122, 1765, true]],
  chips: [
    [450, 190, 187, 215, "x", 52, 100, 15, "6735"],
    [403, 615, 293, 290, "xy", 35, 76, 14, "MBC5"],
    [340, 1105, 375, 790, "x", 56, 92, 24, "SRAM"],
    [1345, 958, 485, 894, "x", 54, 100, 24, "GAMEBOY LAB"],
  ],
  silk: [[505, 100, 80, "U4"], [1180, 95, 68, "BATT"], [1455, 95, 68, "CR1616"], [1890, 160, 72, "GL-A06"], [975, 350, 90, "+"], [1925, 345, 90, "−"],
    [85, 425, 74, "R1"], [200, 520, 74, "C4"], [60, 640, 62, "U2", true], [128, 650, 62, "MBC-5", true], [75, 1265, 66, "U3 64K-SRAM", true], [700, 1038, 70, "C6"],
    [965, 1280, 62, "C3", true], [1825, 760, 62, "C2", true], [1972, 760, 62, "C5", true], [2065, 775, 72, "6"], [2085, 1165, 60, "MROM", true], [2085, 1540, 60, "2M/4M/8M", true], [2085, 1785, 60, "U1", true],
    [118, 1900, 62, "C1", true], [65, 2075, 66, "VCC"], [45, 2170, 58, "1"], [2072, 1915, 58, "GND"], [2060, 1970, 58, "32"]],
  // Little arrows printed by each chip's first pin.
  marks: "M392 138H450L421 190ZM1150 938L1192 915L1190 960ZM408 1075L437 1035L466 1075ZM143 1122L198 1147L143 1175Z",
  style: { copper: 10.5, via: 18, part: 2.3, edge: 19, fingers: [12, 2275, 68, 266] },
  // The same from the front, where there is only copper.
  front: {
    pads: 70,
    traces: ["M1600 620H1180L1000 800V1100L860 1240V1500", "M1600 690H1230L1070 850V1160L930 1300V1600L700 1830V2000L560 2140V2250", "M330 620H520L700 800V1100L560 1240V1700L380 1880V2250",
      "M330 700H470L620 850V1060L490 1190V1680L310 1860V2000L180 2130V2250", "M1900 500V1500L1650 1750V2250", "M1960 600V1540L1760 1740V2250", "M700 1750H1000L1300 2050V2250", "M1250 1100H1700L1800 1200V2250"],
  },
};

const SCALE_A = 0.678;
const FIRST = { x: 285 - 600 * SCALE_A, y: 480 - 656 * SCALE_A };
// The board with no battery is a fifth shorter. It is matched to the other by the
// screw hole and the contacts, which are the same on both.
const PLAIN = { x: 600 - 958 * 0.386, y: 656 - 1193 * 0.386, sx: 0.386 };
const SHORT = {
  squares: [[68, 55], [1783, 1215]],
  marks: "M108 335L135 350L108 368Z",
  style: { copper: 9, via: 19, part: 2.6, edge: 16, fingers: [20, 1525, 57.3, 251] },
  front: {
    pads: 70,
    traces: ["M1600 620H1180L1000 800V960L860 1100H700", "M1600 680H1220L1060 840V1000L900 1160V1340", "M330 620H520L700 800V1000", "M330 700H470L620 850V1020"],
  },
  outline: "M28 12H1885V148H1910V1420H1885V1776H40V1440H16V1320H28Z",
  slots: [[215, 90, 275, 112], [650, 114, 175, 75], [1238, 114, 170, 75]],
  holes: [[958, 268, 40], [1825, 1407, 38]],
  post: [958, 1193, 137],
  // The darker green, where the copper under the mask is cut away round the traces.
  cuts: "M140 315H640L720 262H860L885 300V340H900V482H842V362H780V1085L745 1120H140Z"
    + "M262 1095H720V1215H540L515 1245L640 1270V1330L600 1375H470L262 1168Z"
    + "M1048 178H1165L1180 245L1245 260V408H1105L1100 455H1048Z"
    + "M1262 232H1540V440L1600 510H1680V385H1750V615H1590L1720 690V1365H1558V740H1500V720L1525 750V1365H1335V900L1290 860H1240V870L1170 1008H1055V840H1000L985 720L1055 640L1140 600H1200V500L1262 440Z"
    + "M100 1448H1790L1835 1495H95Z",
  traces: [
    // The large chip's lower pins, out to their vias.
    "M325 1092L425 1138H692", "M310 1100L430 1185H640", "M288 1112L480 1283H522", "M298 1172L452 1325H555", "M555 1095H590",
    "M752 352H798L845 308V295", "M752 335L798 296", "M752 810Q800 805 800 760V690",
    // The mapper's top pins.
    "M1250 405V302L1190 292", "M1310 405V372L1282 330V265", "M1340 405V368L1328 335V265", "M1370 405V368L1372 330V265", "M1400 405V370L1417 340V265",
    // Its right-hand pins, the lower four running down to the bottom row of vias.
    "M1515 482L1535 462V342L1505 310", "M1515 512H1543L1550 500V350L1462 310", "M1515 540H1552L1595 497", "M1515 570H1725V495",
    "M1515 600H1650L1708 658V1332", "M1515 630H1622L1662 670V1332", "M1515 660H1592L1618 686V1332", "M1515 690H1548L1573 715V1332",
    // Its lower pins.
    "M1228 740V778L1172 835V895", "M1258 740V800L1215 843V895", "M1288 740V805L1258 835V895",
    "M1345 740V822L1362 840V1332", "M1375 740V815L1408 848V1332", "M1405 740V805L1453 852V1332", "M1432 740V800L1498 866V1332",
    // Its left-hand pins.
    "M1175 487H1108", "M1175 517H1072", "M1175 545H1108", "M1175 573H1072", "M1175 603H1108",
    "M1175 632H1135L1082 685V978", "M1175 660H1145L1095 710V915L1112 940", "M1175 690H1160L1120 730V905L1155 940", "M1017 740V722L1035 705H1080",
  ],
  vias: [[573, 113], [938, 113], [1123, 113], [1450, 113], [1633, 113], [1815, 113], [1068, 213], [1123, 213], [1282, 265], [1328, 265], [1372, 265], [1417, 265],
    [1460, 308], [1505, 308], [1818, 293], [798, 295], [845, 295], [1825, 473], [1108, 487], [1072, 517], [1108, 545], [1072, 573], [1108, 603],
    [885, 570], [1003, 570], [885, 660], [1003, 660], [800, 690], [1595, 497], [1725, 570], [1550, 600], [1588, 630], [1550, 660], [1570, 712],
    [1828, 658], [1835, 842], [1515, 843], [1172, 895], [1215, 895], [1258, 895], [1302, 880], [1378, 880], [1440, 880], [1410, 925], [1470, 925],
    [1112, 940], [1155, 940], [1082, 978], [1330, 935], [1330, 1028], [1520, 1028], [1838, 1028], [1330, 1140], [1520, 1140], [1840, 1162],
    [288, 1112], [298, 1172], [692, 1138], [692, 1185], [640, 1185], [522, 1283], [555, 1325], [602, 1325], [590, 1095], [245, 1278], [77, 1130],
    [80, 940], [88, 572], [90, 1368], [135, 1368], [182, 1368], ...[1362, 1408, 1453, 1498, 1573, 1618, 1662, 1708].map((x) => [x, 1332]),
    ...Array.from({ length: 32 }, (_, i) => [80 + i * 56.7, 1502])],
  // Surface-mounted parts: x, y, standing on end.
  parts: [[1168, 293], [845, 412, true], [1017, 775, true], [180, 1262, true]],
  chips: [
    [255, 298, 413, 787, "x", 47.2, 72, 24, "GAMEBOY LAB"],
    [1208, 460, 247, 252, "xy", 29.6, 66, 14, "MBC5"],
  ],
  // x, y, size, text, turned to read upwards
  silk: [[355, 292, 82, "GL-A07"], [1557, 135, 82, "4"], [1650, 296, 66, "U2"], [1682, 360, 66, "MBC5"], [1135, 402, 58, "C3"], [965, 408, 56, "C2", true],
    [955, 775, 56, "C5", true], [1810, 535, 56, "C4", true], [185, 1172, 56, "C1"], [95, 1008, 52, "U1", true], [95, 756, 52, "2M/4M/8M", true], [95, 468, 52, "MROM", true],
    [148, 1432, 56, "VDD"], [72, 1475, 48, "1"], [1680, 1430, 56, "GND 32"]],
};

const hole = (x, y, radius) => dot("gold", x, y, radius + 8) + dot("hole", x, y, radius);
const screwPost = ([x, y, radius]) => dot("gold", x, y, radius * 1.15) + dot("hole", x, y, radius)
  + dot("inside-post", x, y, radius * 0.8) + dot("inside-hole", x, y, radius * 0.34);
// The 32 contacts: `fingers` is where the first starts, their top, pitch and length.
const contacts = ([left, top, pitch, long]) => Array.from({ length: 32 }, (_, i) => box("finger", left + i * pitch, top, pitch * 0.76, long + (i === 0 || i === 31 ? 6 : 0), 6)).join("");
const squares = (list) => list.map(([x, y]) => box("gold", x, y, 120, 120, 4) + box("chip", x + 39, y + 39, 42, 42)).join("");
const silk = (list) => list.map(([x, y, size, text, turned]) => (turned
  ? `<g transform="rotate(-90 ${x} ${y})">${label(x, y, size, text, "silk-text")}</g>` : label(x, y, size, text, "silk-text"))).join("");
const slots = (list, over) => list.map(([x, y, w, h]) => box("gold", over(x, w) - 14, y - 14, w + 28, h + 28, 38) + box("hole", over(x, w), y, w, h, 26)).join("");

// The side with the parts, drawn in. Solid ones stand up over the drawings.
function partsSide(board) {
  const { style } = board;
  return `${slab("pcb", board.outline, style.edge)}
    <path class="pour" d="${board.cuts}"/>
    ${copper(style.copper, ...board.traces)}
    ${vias(style.via, board.vias)}
    ${slots(board.slots, (x) => x)}${board.holes.map(([x, y, r]) => hole(x, y, r)).join("")}${screwPost(board.post)}
    ${squares(board.squares)}
    <path class="silk-text" d="${board.marks}"/>
    ${silk(board.silk)}
    ${board.parts.map((part) => smd(part, style.part)).join("")}
    ${board.chips.map(([x, y, w, h, sides, pitch, reach, , marking]) => chip(x, y, w, h, sides, pitch, marked(x, y, w, h, marking, style.part), reach)).join("")}
    ${contacts(style.fingers)}`;
}

// The other side, seen from the front of the cartridge: mirrored about the screw.
function copperSide(board) {
  const { style, front } = board;
  const mirror = board.post[0] * 2;
  return `<g transform="matrix(-1 0 0 1 ${mirror} 0)">${slab("pcb", board.outline, style.edge)}</g>
    ${copper(style.copper, ...front.traces)}
    ${vias(style.via, board.vias.map(([x, y]) => [mirror - x, y]))}
    ${slots(board.slots, (x, w) => mirror - x - w)}${board.holes.map(([x, y, r]) => hole(mirror - x, y, r)).join("")}${screwPost([mirror - board.post[0], board.post[1], board.post[2]])}
    ${[520, 690, 860, 1030].map((y, i) => box("gold", front.pads, y, 70, 140, 34) + label(front.pads + 145, y + 86, 52, `TP${i + 1}`, "silk-text")).join("")}
    ${label(760, 460, 76, "© GAMEBOY LAB", "silk-text")}
    ${contacts(style.fingers)}`;
}

const marked = (x, y, width, height, text, scale = 1) => (height > 500
  ? `<g transform="rotate(90 ${x + width / 2} ${y + height / 2})">${label(x + width / 2, y + height / 2 + 9 * scale, 24 * scale, text, "chip-mark")}</g>`
  : label(x + width / 2, y + height / 2 + 6 * scale, (text.length > 4 ? 18 : 22) * scale, text, "chip-mark"));

const placeOf = (hasBattery) => (hasBattery ? PLACE
  : { x: FIRST.x + PLAIN.x * SCALE_A, y: FIRST.y + PLAIN.y * SCALE_A, sx: SCALE_A * PLAIN.sx });

// One face of the board, in the cartridge drawing's own units. `side` is "parts",
// seen from the back, or "copper", seen from the front.
export function cartridgeBoard({ hasBattery = false, side = "parts" } = {}) {
  const board = hasBattery ? FULL : SHORT;
  const drawn = side === "copper" ? copperSide(board) : partsSide(board) + (hasBattery ? pads() + battery() + tab() : "");
  return `<g>${traced(placeOf(hasBattery), drawn)}</g>`;
}

const CELL = { x: 1428, y: 550, radius: 335 };
const pads = () => box("legs-end", 868, 440, 195, 232, 14) + box("legs-end", 1905, 465, 160, 148, 14);
const battery = () => dot("battery-ring", CELL.x, CELL.y, CELL.radius) + dot("battery-can", CELL.x, CELL.y, CELL.radius - 40)
  + lines("shine", `M${CELL.x - 210} ${CELL.y - 94}A228 228 0 0 1 ${CELL.x - 62} ${CELL.y - 220}`, 30);
const tab = () => `<path class="battery-weld" d="M1275 450H1795L1830 435H1865L1910 500V560L1865 605H1275Q1235 605 1235 565V490Q1235 450 1275 450Z"/>${dots("hole", 18, [[1463, 530], [1608, 520]])}${box("hole", 1745, 495, 55, 55, 26)}`;

// The board's own shape as seen from the front of the cartridge, in the drawing's
// units, with the holes through it.
export function boardShape(hasBattery) {
  const board = hasBattery ? FULL : SHORT;
  const at = placeOf(hasBattery);
  const mirror = board.post[0] * 2;
  const n = (value) => +value.toFixed(2);
  const x = (value) => n(at.x + (mirror - value) * at.sx);
  const y = (value) => n(at.y + value * at.sx);
  // Absolute M, L, H, V, Q and Z only, which is all the outlines use.
  const path = board.outline.replace(/([MLHVQ])([^MLHVQZ]*)/g, (_, command, values) => command + values.trim().split(/[ ,]+/).map(Number)
    .map((value, i) => (command === "H" || (command !== "V" && i % 2 === 0) ? x(value) : y(value))).join(" "));
  const round = ([hx, hy, r]) => ({ x: x(hx), y: y(hy), r: n(r * at.sx) });
  return {
    path,
    holes: [round(board.post), ...board.holes.map(round)],
    slots: board.slots.map(([sx, sy, width, height]) => ({ x: x(sx + width), y: y(sy), width: n(width * at.sx), height: n(height * at.sx) })),
  };
}

// The parts that stand up: where each is, in the drawing's units, and its top.
export function cartridgeParts(hasBattery) {
  const board = hasBattery ? FULL : SHORT;
  const at = placeOf(hasBattery);
  const place = (x, y, width, height) => ({
    box: { x: at.x + x * at.sx, y: at.y + y * at.sx, width: width * at.sx, height: height * at.sx },
    view: `${x} ${y} ${width} ${height}`,
  });
  const chips = board.chips.map(([x, y, width, height, , , , tall, marking]) => ({
    ...place(x, y, width, height), tall,
    art: box("chip", x, y, width, height, 6) + lines("facet", `M${x + 6} ${y + height - 7}H${x + width - 7}V${y + 7}`, 4)
      + dot("chip-dot", x + width * 0.14, y + width * 0.14, width * 0.06) + marked(x, y, width, height, marking, board.style.part),
  }));
  if (!hasBattery) return chips;
  const across = CELL.radius * 2;
  return [...chips,
    { ...place(CELL.x - CELL.radius, CELL.y - CELL.radius, across, across), tall: 17, round: true, art: battery() },
    { ...place(1235, 435, 675, 170), tall: 20, flat: true, art: tab() }];
}
