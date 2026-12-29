// The outlines of the real consoles, traced from straight-on photographs, in shell
// units. A border radius can't draw them: the GBC has small corners and then one
// shallow curve along the bottom, and a seam nicks both sides of the DMG.
const dmg = (right = "", left = "") => `M8 0H389A8 8 0 0 1 397 8${right}V560A110 92 0 0 1 287 652H8A8 8 0 0 1 0 644${left}V8A8 8 0 0 1 8 0Z`;
export const DMG_FACE = dmg();
const CASES = {
  dmg: dmg("V26A2 2 0 0 1 395 28V32A2 2 0 0 1 397 34", "V34A2 2 0 0 1 2 32V28A2 2 0 0 1 0 26"),
  cgb: "M14 0H344A14 14 0 0 1 358 14V561.5A34 34 0 0 1 332 594.5A677 677 0 0 1 26 594.5A34 34 0 0 1 0 561.5V14A14 14 0 0 1 14 0Z",
};
export const casePath = (model) => CASES[model];
// The GBC's lens has the same kind of bottom edge. A border radius does for the DMG's.
export const CGB_LENS = "M9 0H309A9 9 0 0 1 318 9V261.2A10.5 10.5 0 0 1 308.95 271.6A1090 1090 0 0 1 9.05 271.6A10.5 10.5 0 0 1 0 261.2V9A9 9 0 0 1 9 0Z";
