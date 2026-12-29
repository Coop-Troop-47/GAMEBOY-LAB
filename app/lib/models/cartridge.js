// A cartridge as solid parts, in the format of the console models. Units are those of
// cartArt.js (570 wide, y down), z towards whoever reads the label, 0 at the label face.
// Parts are dressed and painted under an element with `className` and `data-plastic`,
// which is where every --cart-* colour comes from.
import { LABEL, SCREW, SHADE, backArt, frontArt, insideArt, labelArt, labelBox } from "../cartArt";
import { boardShape, cartridgeBoard, cartridgeParts as standing } from "../cartridgeBoard";
import { hasCell, seeThrough, toneOf } from "../cartPlastic";
import { RIDGES, shellPath } from "../cartShell";
import { CART_DEPTH } from "../solidCartridge";
import { reversed } from "./art";
import { circle, rect } from "./solid";

export const WIDTH = 570;
export const HEIGHT = 660;
export const DEPTH = WIDTH * CART_DEPTH;
const WALL = 5;
const BOARD_AT = -DEPTH / 2;
const whole = [0, 0, WIDTH, HEIGHT];

// Where a seated cartridge stands, in the console's shell units: how wide it is, how far
// its top edge is above the case, and how far behind the case's front face its label
// lies. It rests on the floor of the slot and faces out of the back.
export function seated(model, wide = false) {
  const width = model === "cgb" ? 262 : 252, scale = width / WIDTH;
  const floor = wide || model === "cgb" ? 48 : 86;
  return { width, scale, rise: 20, behind: floor + 1 + DEPTH * scale };
}

// The open mouth along the bottom, with the board's contacts showing in it. It is
// drawn across x and down z.
const mouth = `<rect x="44" y="${-DEPTH * 0.72}" width="482" height="${DEPTH * 0.44}" rx="6" fill="#17171c"/>`
  + Array.from({ length: 32 }, (_, i) => `<rect x="${55 + i * 14.6}" y="${-DEPTH * 0.56}" width="9" height="${DEPTH * 0.1}" fill="#e0b35c"/>`).join("");
// The sides, drawn across z: the seam where the front and back shells meet, the grooves
// that carry on from the front, and the channel down to the foot. The blank one in the
// ring has a back half in its own colour.
const half = -DEPTH / 2;
const seam = `<path class="cart-seam" d="M${half} 0V${HEIGHT}"/>`;
const side = (blank) => (blank ? `<path class="blank-side" d="M${-DEPTH - 1} 0H${half}V${HEIGHT}H${-DEPTH - 1}Z"/>` : "")
  + `<path class="cart-rib" d="${RIDGES.map((y) => `M${-DEPTH * .92} ${y}H${-DEPTH * .08}`).join("")}"/>`
  + `<path class="cart-gutter" d="M${half - 5} 271V${HEIGHT}"/>` + seam;
const end = (blank, face) => `<g transform="matrix(0 1 1 0 0 0)">${blank ? `<path class="blank-side" d="M${-DEPTH - 1} 0H${half}V${WIDTH}H${-DEPTH - 1}Z"/>` : ""}${seam}</g>${face === "bottom" ? mouth : ""}`;
const walls = (blank) => [
  ...["left", "right"].map((face) => ({ face, box: [-DEPTH, 0, DEPTH, HEIGHT], markup: side(blank) })),
  ...["top", "bottom"].map((face) => ({ face, box: [0, -DEPTH, WIDTH, DEPTH], markup: end(blank, face) })),
];
export const backFace = (markup) => ({ face: "back", box: whole, markup: reversed(WIDTH, markup) });

// `open` gives the front shell, the board and the back shell on their own, for putting
// one together. `blank` is the one in the ring that holds this moment.
export function cartridgeModel({ plastic, artwork, open = false, blank = false, cell = hasCell(plastic) }) {
  const clear = seeThrough(plastic), label = labelBox(plastic);
  const outline = shellPath(plastic);
  const see = clear ? { clear: true } : {};
  const colour = clear ? "color-mix(in srgb, var(--cart-shell) calc(var(--cart-see) * 100%), transparent)" : "var(--cart-shell)";
  const shell = (id, z, plate, art) => ({ id, group: id, layer: "case", colour, sides: clear ? colour : "var(--cart-notch)", crease: .5, plate: { path: outline, z, ...plate }, art, ...see });
  const front = { face: "front", box: whole, markup: frontArt(plastic) };
  const room = rect(16, 40, 538, 590, 14);
  const shape = boardShape(cell);
  const thick = 4.6;
  // The parts side looks out of the back.
  const under = BOARD_AT - thick / 2;
  const board = {
    id: "board", group: "board", layer: "inside", colour: "#17865a", sides: "#0b4a34",
    plate: {
      path: shape.path, z: [under, under + thick],
      holes: [...shape.holes.map(({ x, y, r }) => circle(x, y, r)), ...shape.slots.map(({ x, y, width, height }) => rect(x, y, width, height, height / 3))],
    },
    art: [
      { face: "front", box: whole, markup: cartridgeBoard({ hasBattery: cell, side: "copper" }), className: "part-board see-board" },
      { face: "back", box: whole, markup: reversed(WIDTH, cartridgeBoard({ hasBattery: cell })), className: "part-board see-board" },
    ],
  };
  const chips = standing(cell).map((part, index) => {
    const { x, y, width, height } = part.box;
    const left = WIDTH - x - width;
    const tall = part.tall;
    const [vx, vy, vw] = part.view.split(" ").map(Number);
    const art = [{
      face: "back", box: [left, y, width, height], className: "part-board see-board",
      markup: reversed(2 * left + width, `<g transform="translate(${left} ${y}) scale(${width / vw}) translate(${-vx} ${-vy})" stroke-width="${2 * vw / width}">${part.art}</g>`),
    }];
    const shared = { id: `board-part-${index + 1}`, group: "board", layer: "inside" };
    if (part.round) return { ...shared, colour: "#b6b9c5", sides: "#8d909c", lathe: { axis: "z", profile: [[width / 2, under - tall], [width / 2, under]] }, at: [left + width / 2, y + height / 2, 0] };
    // The battery's metal strap lies over it.
    const z = part.flat ? [under - tall, under - tall + 3] : [under - tall, under];
    return { ...shared, colour: part.flat ? "#c9c7cf" : "#2b2937", sides: part.flat ? "#aeacb8" : "#34323f", plate: { path: rect(left, y, width, height, 3), z }, art };
  });
  const box = [label.x, label.y, LABEL.width, LABEL.height];
  const plate = rect(...box, LABEL.round);
  const head = { group: "screw", layer: "outside", at: [SCREW.x, SCREW.y, 0], ink: false };
  // Six rounded lobes in the head, as a security screw has.
  const lobes = Array.from({ length: 6 }, (_, i) => circle(11 * Math.sin(i * Math.PI / 3), 11 * Math.cos(i * Math.PI / 3), 4.6));
  return [
    ...(open ? [
      shell("shell-front", [half, 0], { pocket: { path: room, face: "back", floor: -WALL } }, [front, backFace(insideArt(plastic)), ...walls()]),
      shell("shell-back", [-DEPTH, half], { pocket: { path: room, face: "front", floor: -DEPTH + WALL } }, [backFace(backArt(plastic)), ...walls()]),
    ] : [shell("shell", [-DEPTH, 0], {}, [front, backFace(blank ? "" : backArt(plastic)), ...walls(blank)])]),
    {
      id: "label-shade", group: "shell-front", layer: "outside", colour: "var(--label-shade, var(--magenta))", ink: false,
      plate: { path: rect(box[0] + SHADE[0], box[1] + SHADE[1], box[2], box[3], LABEL.round), z: [0, .4] },
    },
    {
      id: "label", group: "shell-front", layer: "outside", colour: "#c4c6ca", ink: false, plate: { path: plate, z: [0, 1] },
      art: [{ face: "front", box, markup: labelArt(plastic, artwork) }],
    },
    ...(clear || open ? [board, ...chips] : []),
    { id: "screw", ...head, colour: "#a9adb8", lathe: { axis: "z", profile: [[20, -DEPTH + WALL], [20, -DEPTH - 1]] } },
    { id: "screw-face", ...head, colour: "#a9adb8", ink: true, plate: { path: circle(0, 0, 20), z: [-DEPTH - 2, -DEPTH - 1] },
      art: [{ face: "back", box: [-20, -20, 40, 40], markup: `<g class="screw-lobes">${lobes.map((d) => `<path d="${d}"/>`).join("")}</g>` }] },
  ].map((part) => ({ ...part, group: part.group ?? part.id }));
}

export const classOf = (kind) => `${kind === "gbc" ? "gbc" : "gb"}-cartridge`;
export { toneOf };
