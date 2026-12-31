// The GAMEBOY LAB wordmark, drawn on 116 x 19 units. The top bar prints it, and each
// cartridge has it moulded into its shell. The LAB batteries wear it too.
import { LAB_BADGE } from "./labPaint";

export const BADGE = "M80 0H116V16H113V19H80Z";

// Thirteen rows, like the print on the beaker. Coalesce each run into one path.
const glyphs = {
  G: ["..#######", ".########", "###......", "###......", "###......", "###.#####", "###.#####", "###...###", "###...###", "###...###", "###...###", ".########", "..#######"],
  A: LAB_BADGE.map(row => row.slice(25, 34)),
  M: ["###.....###", "####...####", "#####.#####", "###########", "###.###.###", "###..#..###", ...Array(7).fill("###.....###")],
  E: ["########", "########", "###.....", "###.....", "###.....", "#######.", "#######.", "###.....", "###.....", "###.....", "########", "########", "########"],
  B: LAB_BADGE.map(row => row.slice(35)),
  O: ["..#####..", ".#######.", ...Array(9).fill("###...###"), ".#######.", "..#####.."],
  Y: [...Array(4).fill("###...###"), ".###.###.", ".#######.", "..#####..", ...Array(6).fill("...###...")],
};
const ink = rows => rows.map((row, y) => Array.from(row.matchAll(/#+/g),
  run => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}Z`).join("")).join("");
export const GAME = ink(LAB_BADGE.map((_, y) => Array.from("GAMEBOY", c => glyphs[c][y]).join("..")));
export const LAB = ink(LAB_BADGE.map(row => row.slice(15)));
export const FLASK = ink(LAB_BADGE.map(row => row.slice(0, 15)));
export const FLASK_LIQUID = ink(LAB_BADGE.map(row => row.replaceAll("#", ".").replaceAll("a", "#")));
