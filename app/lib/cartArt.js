import { hasCell, labelDrop, seeThrough, sparkles } from "./cartPlastic";
import { RIDGES, shellPath } from "./cartShell";
import { cartridgeBoard } from "./cartridgeBoard";
import { BADGE, GAME, LAB } from "./wordmark";

// What is drawn on a cartridge, in the 570 x 660 units it is drawn in. The flat ones in
// the library and the solid ones both wear it. globals.css has its colours.
const line = (kind, d, more = "") => `<path class="${kind}" d="${d}"${more}/>`;
const safe = (text) => String(text).replace(/[&"<>]/g, (c) => `&#${c.charCodeAt(0)};`);

// GAMEBOY LAB's wordmark, standing out of the plastic.
function emboss(y, width) {
  return `<g transform="translate(${285 - width / 2} ${y}) scale(${width / 116})">`
    + [["emboss-light", 0.55], ["emboss-face", 0]].map(([layer, drop]) => `<g class="${layer}" transform="translate(0 ${drop})">`
      + `<path d="${GAME}" transform="translate(0 3)"/><path d="${BADGE}"/></g>`).join("")
    + line("emboss-cut", LAB, ' transform="translate(83 3)"') + "</g>";
}

// The moulded front above and below the label: a pill with the name in it and grooves
// each side, or a Color-only cartridge's thick frosted lid.
function mouldings(plastic) {
  if (seeThrough(plastic)) {
    return line("cart-lid-plate", "M62 22Q285 12 508 22Q530 24 530 46V170H40V46Q40 24 62 22Z")
      + line("cart-groove-line", "M105 151H496M105 169H496M76 46Q96 96 76 146M494 46Q474 96 494 146")
      + line("cart-glint-line", "M105 156H496M62 30Q285 20 508 30") + emboss(74, 320);
  }
  // Each groove stops at the curve of the pill.
  const reach = (y) => 129.5 - Math.sqrt(Math.max(0, 61.5 ** 2 - (y - 101.5) ** 2)) - 4;
  const ridges = (drop) => RIDGES.map((y) => `M5 ${y + drop}H${reach(y)}M${570 - reach(y)} ${y + drop}H565`).join("");
  return line("cart-groove-line", ridges(0)) + line("cart-light-line", ridges(6))
    + '<rect class="cart-pill" x="68" y="40" width="434" height="123" rx="61.5"/>'
    + line("cart-light-line", "M130 156H440Q486 150 495 112") + emboss(72, 350) + line("cart-channel", "M9 273V637M561 273V637");
}

const arrow = line("cart-arrow", "M251 580H323Q333 580 326 588L293 624Q287 630 281 624L248 588Q241 580 251 580Z")
  + line("cart-arrow-shade", "M248 580H326") + line("cart-arrow-light", "M248 588L281 624Q287 630 293 624L326 588");

// Glitter moulded into the plastic, scattered the same way every time.
const FLECKS = Array.from({ length: 220 }, (_, i) => {
  const scatter = (n) => Math.abs(Math.sin(i * 91.7 + n * 13.3) * 43758.5) % 1;
  return `M${(16 + scatter(1) * 538).toFixed(0)} ${(16 + scatter(2) * 612).toFixed(0)}h0`;
}).join("");
const flecks = (plastic) => sparkles(plastic) ? line("cart-flecks", FLECKS) : "";

// Everything pressed into the front, up to the hollow the label sits in.
export const frontArt = (plastic) => flecks(plastic) + line("cart-lip", shellPath(plastic)) + mouldings(plastic)
  + `<g transform="translate(0 ${labelDrop(plastic)})"><rect class="cart-recess" x="67" y="182" width="437" height="389" rx="16"/>`
  + line("cart-light-line", "M80 571H492Q504 571 504 558V196") + "</g>" + (seeThrough(plastic) ? "" : arrow);
export const LABEL = { x: 78, y: 192, width: 416, height: 368, round: 12 };
export const labelBox = (plastic) => ({ ...LABEL, y: LABEL.y + labelDrop(plastic) });
const labelRect = (kind, { x, y, width, height, round }, by = [0, 0]) =>
  `<rect class="${kind}" x="${x + by[0]}" y="${y + by[1]}" width="${width}" height="${height}" rx="${round}"/>`;
export const SHADE = [11, 10];
export const labelArt = (plastic, artwork) => (artwork
  ? `<image class="cart-artwork" href="${safe(artwork)}" x="102" y="${labelBox(plastic).y}" width="368" height="368" preserveAspectRatio="xMidYMid meet"/>` : "")
  + labelRect("cart-label-outline", labelBox(plastic));

// A cartridge lying flat. Clear plastic shows the board inside, drawn on something solid,
// so that what is behind the cartridge never shows through it.
export function flatCartridge({ plastic, artwork }) {
  const shell = shellPath(plastic), label = labelBox(plastic);
  return line("cart-shadow", shell, ' transform="translate(8 9)"')
    + (seeThrough(plastic) ? line("cart-behind", shell) + `<g class="part-board see-board">${cartridgeBoard({ side: "copper", hasBattery: hasCell(plastic) })}</g>`
      + line("cart-shell cart-tint", shell) : line("cart-shell", shell))
    + frontArt(plastic) + labelRect("cart-label-shadow", label, SHADE) + labelRect("cart-label-paper", label) + labelArt(plastic, artwork)
    + line("cart-shell-outline", shell);
}

// From here on, as seen from behind. The lip that catches the light round its edge, and
// the grips down each side.
const backEdge = (plastic) => flecks(plastic) + line("cart-lip", shellPath(plastic, "back"))
  + line("cart-groove-line", [62, 80, 98, 116, 134].map((y) => `M5 ${y}h8M557 ${y}h8`).join(""));
const strip = line("back-line", "M9 541H561");
export const SCREW = { x: 285, y: 480 };
const well = `<circle class="screw-well" cx="${SCREW.x}" cy="${SCREW.y}" r="26"/><circle class="screw-hole" cx="${SCREW.x}" cy="${SCREW.y}" r="11"/>`;

// Laid out like a real one: a panel between two grooves, a plain strip over the contacts,
// a small dimple, and the screw below it in its own hole.
export const backArt = (plastic) => backEdge(plastic)
  + '<path class="back-groove" d="M122 7h32v533h-32zM416 7h32v533h-32z"/>' + strip
  + '<rect class="back-line" x="178" y="22" width="214" height="41"/>'
  + '<text class="back-text" x="285" y="51" font-size="24.8">MADE IN JAPAN</text><text class="back-text" x="285" y="90" font-size="20.3">PAT. PEND.</text>'
  + '<circle class="back-dimple" cx="285" cy="326" r="21"/>' + well;

const eased = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

// The back of a cartridge in the save ring, with the moment it holds on a screen set into
// it. The blank one has a back in its own colour, which wipes away as it is saved. `since`
// is how long ago that was.
export function saveArt(plastic, { tag, note, model, picture, since = Infinity }) {
  const shell = shellPath(plastic, "back");
  const blank = `<g class="blank-shell">${line("blank-face", shell)}${backEdge(plastic)}</g>`;
  const wiped = Math.floor(Math.min(1, since / 260) * 8) / 8, flash = 1 - Math.floor(Math.min(1, since / 420) * 6) / 6;
  const stamp = Math.min(1, since / 260), grown = 1 + .9 * (1 - eased(stamp));
  return (model ? backEdge(plastic) : blank)
    + (model && wiped < 1 ? `<clipPath id="wipe"><rect x="0" y="${wiped * 660}" width="570" height="660"/></clipPath><g clip-path="url(#wipe)">${blank}</g>` : "")
    + '<rect class="save-glass" x="67" y="39" width="435" height="394" rx="11"/>'
    + (picture ? `<image class="save-picture" href="${safe(picture)}" x="76" y="48" width="417" height="376" preserveAspectRatio="none"/>`
      : model ? '<text class="save-word" x="285" y="243">SAVED</text>' : "")
    + (flash ? `<rect class="save-flash" x="76" y="48" width="417" height="376" opacity="${flash}"/>` : "")
    + `<g opacity="${stamp}" transform="translate(135 480) scale(${grown}) rotate(${-9 * (1 - stamp)})"><rect class="save-tag ${model ?? "new"}" x="-57" y="-33" width="114" height="66"/>`
    + `<text class="save-number" x="0" y="15">${safe(tag)}</text></g>`
    + well + `<g class="${model ? "" : "blank-shell"}">${strip}</g><text class="save-note ${model ? "" : "new"}" x="285" y="577">${safe(note)}</text>`;
}

// What the front shell looks like inside, before the board goes in.
export const insideArt = (plastic) => `<path class="inside-well" d="${shellPath(plastic, "back")}" transform="translate(285 323) scale(.92 .93) translate(-285 -323)"/>`
  + line("inside-ribs", "M70 50V106M500 50V106M135 62H435M36 200H70M500 200H534M36 420H70M500 420H534")
  + `<circle class="inside-post" cx="${SCREW.x}" cy="${SCREW.y}" r="30"/><circle class="inside-hole" cx="${SCREW.x}" cy="${SCREW.y}" r="12"/>`;
