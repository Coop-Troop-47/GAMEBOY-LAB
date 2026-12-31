import { badge, box, depths, inset, labPrint, moulded, onSide, pressed, raised, reversed, rim, sheen, streaks, verge, word } from "./art";
import { bar, outlined, seam, well } from "./dmgPrints";
import { onRealLayout, SHELL_PRINTS } from "../shellPrints";

// Everything drawn flat on the Color's case and lens.
const ARIAL = "Arial, sans-serif";
const PRINT = "var(--print)";
const SHINE = "var(--shine)";
const COLOR = [["C", 108.4, "#d92b86"], ["O", 122.1, "#8168d2"], ["O", 148.5, "#ecd93b"], ["R", 164.1, "#2f93db"], ["L", 137.8, "#7cc452"]];
// Where the prints go on each case, and how large the maker's name is.
const PLACES = {
  real: { comm: [66, 17.4], pill: [129, 331, 100, 21], maker: [140.1, 347, 17], under: 31.6, caption: [88.8, 285], badge: [20, 27, 1] },
  upright: { comm: [54, 17.4], pill: [128, 334, 100, 21], maker: [139.1, 350, 17], under: 31.6, caption: [88.8, 284], badge: [20, 25, 1] },
  wide: { comm: [54, 17.4], pill: [53, 35, 86.1, 18], maker: [64.6, 48.9, 14], under: 29.4, caption: [259.8, 274], badge: [182, 22, .936] },
};
export const LAMP_ON_BALL = ["sunny", "sky"];

export function frontArt({ form, size: [long, high], outline, cuts, shell, lens, select, start, blind, holes }) {
  const at = PLACES[form], prints = SHELL_PRINTS[shell], print = prints?.case, plain = shell === "heart";
  const halo = ([x, y]) => `<path fill="#ffffff77" d="${box(x - long / 2 - 3, y - high / 2 - 2, long + 6, high + 6, high / 2 + 3)}"/><path fill="#34243333" d="${box(x - long / 2 - 2, y - high / 2 - 2, long + 4, high + 4, high / 2 + 2)}"/>`;
  const under = (name, [x, y]) => word(name, x, y + at.under, "14.7px/1 'Lab Moulded'", "var(--groove, #462f91)", { anchor: "middle", spacing: .44, shadow: ["var(--shine, #a288e4)", .6, .8] });
  const dot = ([x, y]) => `<circle cx="${x}" cy="${y + 1}" r="2.5" fill="var(--hole-lip, #d0abf5)"/>`;
  return [
    shell !== "lab" ? "" : form === "wide" ? labPrint("poured", [700, 300]) : labPrint("poured", [358, 612], [34, 508]),
    `<path fill="${SHINE}" transform="translate(0 2.6)" d="${lens}"/>`,
    halo(select), halo(start), ...holes.map(dot),
    ...blind.map((at) => `<g opacity=".4">${dot(at)}</g><circle cx="${at[0]}" cy="${at[1]}" r="2.5" fill="color-mix(in srgb, var(--hole, #24194f) 40%, var(--case))"/>`),
    verge(outline, outline), depths(outline, cuts), sheen(outline, form === "wide" ? [700, 300] : [358, 612]),
    // A sideways lens has no room above the screen, so a print from there joins the case.
    form === "wide" ? badge(print ?? prints?.lens?.top, [530, 16, 158, 80], prints?.badge) : !print ? "" : form === "real" ? onRealLayout("cgb", print) : print,
    word("▲ COMM.", ...at.comm, "900 10px/1 'Space Grotesk', sans-serif", PRINT, { spacing: .6 }),
    `<path d="${box(...at.pill, at.pill[3] / 2)}" fill="none" stroke="${PRINT}" stroke-width="2"/>`,
    word("Nintendo®", at.maker[0], at.maker[1], `900 ${at.maker[2]}px/1 'Space Grotesk', sans-serif`, PRINT, { spacing: -.04 * at.maker[2], shadow: ["#ffffff29", 0, 1] }),
    ...(plain ? [] : [under("SELECT", select), under("START", start)]),
  ].join("");
}

export function lensArt({ form, box: area, path, shell, lamp: [lx, ly], window: [wx, wy, ww, wh] }) {
  const at = PLACES[form], [bx, by, size] = at.badge, [cx, cy] = at.caption;
  const prints = Object.entries(SHELL_PRINTS[shell]?.lens ?? {}).filter(([side]) => side !== "top" || form !== "wide");
  const ink = "var(--lettering)";
  return [
    streaks(path, area, [["#ffffff10", 0, .17], ["#ffffff09", .21, .28]]),
    rim(path, ["#ffffff30", 5], ["#201c3750", 6]),
    ...prints.map(([side, art]) => `<g transform="translate(${side === "right" ? bx + area[2] - 318 * size : bx} ${by}) scale(${size})">${art}</g>`),
    `<circle cx="${lx}" cy="${ly + 1}" r="6" fill="#ffffff75"/><circle cx="${lx}" cy="${ly}" r="6" fill="#37253c"/>`,
    LAMP_ON_BALL.includes(shell) ? "" : word("❯❯❯", lx + 8.3, ly + 3, "900 8px/1 sans-serif", ink) + word("POWER", lx - 1.7, ly + 16.8, `800 7.5px/1 ${ARIAL}`, ink),
    `<rect x="${wx - ww / 2 - 1}" y="${wy - wh / 2 - 1}" width="${ww + 2}" height="${wh + 2}" rx="3" fill="none" stroke="#0d0f13" stroke-width="2"/>`,
    word("GAME BOY", cx, cy, "24.6px/1 'Lab Color'", "var(--caption-ink, #e8e3f0)"),
    `<g style="opacity:var(--caption-glow, 1)">${COLOR.map(([letter, x, colour]) => word(letter, cx + x, cy, "24.6px/1 'Lab Playful'", colour)).join("")}</g>`,
  ].join("");
}

const MONO = "var(--font-mono)";
export const doorArt = () => reversed(358, [
    '<rect x="90" y="405" width="178" height="52" rx="6" fill="none" stroke="var(--back-edge, var(--edge))" stroke-width="2"/>',
    word("GAME BOY", 179, 439, "24px/1 'Lab Color'", "var(--moulded-ink, var(--back-edge, var(--edge)))", { anchor: "middle", shadow: ["#fff6", 0, 1] }),
].join(""));

export function backArt(wells) {
  const small = (line, x, y) => word(line, x, y, `600 9px/1 ${MONO}`, "var(--lettering)");
  return reversed(358, [
    seam("M112 16V91M246 16V91"),
    outlined('<rect x="120" y="138" width="118" height="23" rx="2"/>', "#f3efe1", "var(--edge)"),
    word("C00000000", 179, 155, `600 16px/1 ${MONO}`, "#393642", { spacing: 2, anchor: "middle" }),
    `<g transform="translate(179 196)">${outlined('<rect x="-139" width="278" height="121" rx="5"/>', "#33313d")}
      ${word("GAME BOY", -128, 21, "16px/1 'Lab Color'", "var(--lettering)")}${word("COLOR", -55, 21, "16px/1 'Lab Playful'", "var(--lettering)")}
      ${small("MODEL NO. CGB-001", 40, 21)}${small("RATING : DC3V 0.6W", -128, 40)}${small("© 1998 Nintendo", 40, 40)}${small("BATTERY : LR6 (AA) ×2", -128, 51)}${small("MADE IN JAPAN   CGB-JPN", -128, 110)}
      <path fill="none" stroke="#a9a6b8" d="M-128 26H128M-128 60H126M-128 67H121M-128 74H128M-128 81H124M-128 88H127M-128 95H62"/></g>`,
    outlined('<path d="M335 22H360V40H335Z"/>', "#282631"),
    ...wells.map(well),
  ].join(""));
}

const grips = [55, 72, 89, 106].map((y) => bar(-49, y - 3, 39, 6, "var(--edge)") + bar(-49, y + .5, 39, 3, SHINE)).join("");
export const collar = (long, deep) => {
  const x = long / 2, y = deep / 2;
  return pressed(`M${-x - 7} ${-y}V${y - 10}Q${-x - 6} ${y + 3} ${9 - x} ${y + 3}H${x - 9}Q${x + 6} ${y + 3} ${x + 7} ${y - 10}V${-y}`);
};
// The parting line is 30 back. Shapes are from Nintendo's drawings (USD416291, figs 2 and 3)
// and straight photographs of both sides (Charles Cros collection, on Wikimedia Commons).
// The slab along each side stands proud of the back, up to 59 deep, but for a gap at the
// sockets and wheels.
const LINE = 30, SLAB = 59;
const step = (from, to) => bar(-SLAB - .75, from, 1.5, to - from, "var(--edge)") + bar(-SLAB + .75, from, 1.5, to - from, SHINE);
export const sideArt = {
  left: ({ link: [ly, lz], volume: [vy] }) => grips + step(93, 118) + step(246, 594)
    + `<path fill="var(--edge)" d="${box(-39, 22, 18, 20, 5)}"/>`
    // A round of the back is let in behind the link socket, as far as the slab stands out.
    + onSide("left", ly, 0, pressed(`M-37 ${SLAB}A41.5 41.5 0 0 0 34 ${SLAB}V${LINE}`)) + onSide("left", ly, lz, moulded("EXT.", 50, lz + LINE - 9.5))
    + onSide("left", vy - 4, 0, pressed(`M27.5 ${LINE}V${SLAB}`) + moulded("VOL.", 55, LINE - 9.5, true)),
  right: ({ power: [y] }) => grips + step(93, 131) + step(204, 594)
    + onSide("right", y, 0, inset(`M-36 ${SLAB}V17Q-36 12.5 -31.5 12.5H31.5Q36 12.5 36 17V${SLAB}`) + raised("OFF •", -18, 24.5) + raised("• ON", 21, 24.5)),
};
