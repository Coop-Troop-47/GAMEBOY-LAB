import { batteryArt } from "../batteries";
import { meeting } from "./controls";
import { circle, polygon, rect, rings } from "./solid";

// What the insides of both consoles are made of. The flat drawing of each board, with its
// traces, pads and lettering, comes from consoleBoards.js. What stands up from it there
// becomes solid here, at the height it has there.
const SKINS = {
  metal: "#c9c7cf", chip: "#2b2937", rubber: "#383544", slot: "#2b2937", tan: "#c98f45", pcb: "#17865a", ceramic: "#d9793f", wire: "#e8923a",
};
const drawn = (side) => side.base + side.parts.map((part) => part.markup).join("");

export const place = (path, ...moves) => polygon(rings(path)[0].map((p) => moves.reduce(([x, y], { x: dx, y: dy, sx, sy = sx }) => [x * sx + dx, y * sy + dy], p)));
// A board's outline with a round bite out of it, where the speaker sits.
export function bitten(path, x, y, r) {
  const ring = rings(path)[0].flatMap((a, i, all) => {
    const b = all[(i + 1) % all.length], count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
    return Array.from({ length: count }, (_, k) => a.map((v, axis) => v + (b[axis] - v) * k / count));
  });
  const away = ([u, v]) => Math.hypot(u - x, v - y) > r;
  const start = ring.findIndex((p, i) => !away(p) && away(ring.at(i - 1)));
  const turned = [...ring.slice(start), ...ring.slice(0, start)].filter(away);
  const angle = ([u, v]) => Math.atan2(v - y, u - x);
  const from = angle(turned.at(-1)), to = angle(turned[0]), sweep = ((to - from) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  const middle = [x - 1, y - 1];
  // Go round the side of the bite that is inside the board.
  const span = Math.abs(from + sweep / 2 - angle(middle)) < Math.PI / 2 || Math.abs(from + sweep / 2 - angle(middle) - 2 * Math.PI) < Math.PI / 2 ? sweep : sweep - 2 * Math.PI;
  return polygon([...turned, ...Array.from({ length: 25 }, (_, i) => [x + r * Math.cos(from + span * i / 24), y + r * Math.sin(from + span * i / 24)])]);
}
const turnedOver = (width, markup) => `<g transform="matrix(-1 0 0 1 ${width} 0)">${markup}</g>`;

// A board with its drawing on both sides and everything soldered to them. `at` is how far
// back its front is, and `limits` keeps a part between two values of x. The drawing of its far side is as seen from behind.
export function board({ id, group, path, holes = [], at, thick, width, height, front, back, limits = {}, sides = "#0b4a34", edge = 31 }) {
  const className = "part-board", whole = [0, 0, width, height];
  const parts = [{
    id, group, layer: "inside", colour: "#17865a", sides, plate: { path, holes, z: [-at - thick, -at] },
    art: [front && { face: "front", box: whole, markup: drawn(front), className }, back && { face: "back", box: whole, markup: turnedOver(width, drawn(back)), className }].filter(Boolean),
  }];
  for (const [side, face] of [[front, "front"], [back, "back"]]) side?.parts.forEach(({ rise, kind, box, markup, round }, i) => {
    const name = `${id}-${face}-${i + 1}`;
    if (!rise) return;
    // Sockets in the side of the case have their mouths there already.
    let from = face === "back" ? width - box.x - box.width : box.x, to = from + box.width;
    if (from < 14) from = edge;
    if (to > width - 14) to = width - edge;
    if (limits[name]) [from, to] = [Math.max(from, limits[name][0]), Math.min(to, limits[name][1])];
    const top = Math.max(box.y, 14), low = Math.min(box.y + box.height, height - 34);
    if (low - top < 2 || to - from < 2) return;
    const area = [from, top, to - from, low - top], r = Math.min(area[2], area[3]) / 2;
    parts.push({
      id: name, group, layer: "inside", colour: SKINS[kind] ?? SKINS.metal,
      plate: { path: round ? circle(from + area[2] / 2, top + area[3] / 2, r) : rect(...area, 1.5), z: face === "front" ? [-at, -at + rise] : [-at - thick - rise, -at - thick] },
      art: [{ face, box: area, markup: face === "back" ? turnedOver(width, markup) : markup, className }],
    });
  });
  return parts;
}

const boxOf = (path) => {
  const [xs, ys] = [0, 1].map((axis) => rings(path)[0].map((p) => p[axis]));
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
};
// Rubber mats: a sheet on the board, and a dome under each button. The underside is hollow
// there, with a pill of carbon that closes the contact.
export const mat = (id, sheets, domes, [board, sheet, button], [colour, dome]) => [
  ...sheets.map((path, i) => ({
    id: `${id}-sheet-${i + 1}`, group: id, layer: "inside", colour, sides: dome, plate: { path, z: [-board, -sheet] },
    art: [["front", (r) => `<circle r="${r + 3}" fill="none" stroke="${dome}" stroke-width="1.5"/>`], ["back", (r) => `<circle r="${r}" fill="${dome}"/><circle r="${r * .72}" fill="#23202c"/>`]]
      .map(([face, ring]) => ({ face, box: boxOf(path), markup: domes.map(([x, y, r]) => `<g transform="translate(${x} ${y})">${ring(r)}</g>`).join("") })),
  })),
  ...domes.map(([x, y, r], i) => ({ id: `${id}-dome-${i + 1}`, group: id, layer: "inside", at: [x, y, 0], colour: dome, lathe: { axis: "z", profile: [[r, -sheet], [r * .8, -button - 1], [r * .55, -button]] } })),
];

// The LAB's batteries. `x` and `y` are the corner of each one's drawing.
export function cells(batteries, holder = () => "back") {
  return batteries.flatMap((battery, i) => {
    const { x, y, length, radius, at, upright, flip } = battery, id = `battery-${i + 1}`;
    // The contacts are smaller for the thin cells of a sideways case.
    const tall = Math.min(17, radius - 1), coil = Math.min(14, radius - 3);
    const across = upright ? "y" : "x";
    // Its button is at the top when it stands up, unless it is turned over.
    const button = upright ? flip : !flip;
    const body = [[radius - 3, 0], [radius, 3], [radius, length - 10], [radius - 3, length - 7], [10, length - 6.9], [10, length]];
    const profile = button ? body : body.map(([r, z]) => [r, length - z]).reverse();
    const middle = upright ? [x + radius, y, -at] : [x, y + radius, -at];
    const end = (distance, off = 0) => (upright ? [middle[0] + off, y + distance, -at] : [x + distance, middle[1] + off, -at]);
    const wide = (distance, thick) => ({
      path: upright ? rect(middle[0] - tall, y + distance, 2 * tall, thick) : rect(x + distance, middle[1] - tall, thick, 2 * tall), z: [-at - tall, -at + tall],
    });
    // Two and a half turns of spring press on the flat end, and a plate on the other.
    const spring = Array.from({ length: 31 }, (_, k) => {
      const turn = k / 30 * 5 * Math.PI, r = coil - k / 30 * 6, along = button ? -9 + k / 30 * 9 : length + 9 - k / 30 * 9;
      const [p, q, z] = end(along);
      return upright ? [p + r * Math.cos(turn), q, z + r * Math.sin(turn)] : [p, q + r * Math.cos(turn), z + r * Math.sin(turn)];
    });
    return [
      {
        id, group: "back", layer: "inside", at: middle, colour: "#262532", lathe: { axis: across, profile },
        // From behind it is the same cell with its button at the other end.
        art: [battery, { ...battery, flip: !flip }].map((picture, over) => {
          const drawing = `<g transform="translate(${upright ? -radius : 0} ${upright ? 0 : -radius})">${batteryArt(picture)}</g>`;
          return { face: over ? "back" : "front", className: "part-board", box: upright ? [-radius, 0, radius * 2, length] : [0, -radius, length, radius * 2], markup: over ? turnedOver(upright ? 0 : length, drawing) : drawing };
        }),
      },
      { id: `${id}-spring`, group: holder(button), layer: "inside", colour: "#d9d7de", ink: false, sweep: { points: spring, radius: 1.3 } },
      { id: `${id}-plate`, group: holder(!button), layer: "inside", colour: "#c9c7cf", plate: wide(button ? length : -2.4, 2.4) },
      { id: `${id}-back-plate`, group: holder(button), layer: "inside", colour: "#c9c7cf", plate: wide(button ? -11.4 : length + 9, 2.4) },
    ];
  });
}

// A plastic post from the front of the case to a board, and the screw that holds it there.
export const boardPosts = (points, group, near, at, thick) => points.flatMap(([x, y], i) => [
  { id: `post-${i + 1}`, group: "face", layer: "inside", at: [x, y, 0], colour: "var(--deep, var(--film, var(--case)))", clear: true, lathe: { axis: "z", profile: [[10, -at], [10, near]] } },
  { id: `board-screw-${i + 1}`, group, layer: "inside", at: [x, y, 0], colour: "#c9c7cf", lathe: { axis: "z", profile: [[6, -at - thick - 4], [7, -at - thick - 3], [7, -at - thick]] },
    art: [{ face: "back", box: [-7, -7, 14, 14], markup: '<path d="M-4 0H4M0 -4V4" stroke="#2b2937" stroke-width="2"/>' }] },
]);
// The two halves of the case meet inside its screws.
export const casePosts = (screws, seam, mm) => screws.map((at) => [...at, meeting(at[2], seam, mm)]).flatMap(([x, y, floor, meet], i) => [
  { id: `case-post-${i + 1}`, group: "face", layer: "inside", at: [x, y, 0], colour: "var(--deep, var(--film, var(--case)))", clear: true, lathe: { axis: "z", profile: [[8, -meet], [8, -4]] } },
  { id: `back-post-${i + 1}`, group: "back", layer: "inside", at: [x, y, 0], colour: "var(--back-deep, var(--back-film, var(--back, var(--case))))", clear: true, lathe: { axis: "z", profile: [[9.5, -floor + .5], [9.5, -meet]] } },
]);

// A ribbon's conductors are fine lines along it, on both sides and round its folds. `area` is
// the middle of it, then its top, bottom and furthest back.
const conductors = (width, count, colour, line, extra = () => "") => ([x, top, foot, back]) => {
  const left = x - width / 2, pitch = width / count;
  const along = (from, to) => `<path stroke="${colour}" stroke-width="${line}" d="${Array.from({ length: count - 1 }, (_, i) => `M${left + (i + 1) * pitch} ${from}V${to}`).join("")}"/>`;
  return [...["front", "back"].map((face) => ({ face, box: [left, top, width, foot - top], markup: extra(face, left, top) + along(top, foot) })),
    ...["top", "bottom"].map((face) => ({ face, box: [left, back, width, -back], markup: along(back, 0) }))];
};
// The Game Boy's has 21 wires in white plastic. The Color's is printed on clear amber film.
export const WHITE = conductors(132, 21, "#cbc6b8", 1.3);
export const TAPED = conductors(132, 21, "#cbc6b8", 1.3, (face, left, top) => (face === "back" ? `<path fill="#f0dc92" d="M${left} ${top}h132v24h-132z"/>` : ""));
export const AMBER = conductors(128, 32, "#c06a1c", 1.4);

// The front of a speaker: a clear film cone stained dark, with its copper coil showing.
export const cone = (r) => ({
  face: "front", box: [-r, -r, 2 * r, 2 * r],
  markup: `<g transform="scale(${r})" fill="none"><circle r=".86" fill="#4a404c"/><circle r=".86" stroke="#1d1b26" stroke-width=".04"/><circle r=".66" stroke="#5d5260" stroke-width=".035"/><circle r=".5" stroke="#5d5260" stroke-width=".03"/>
    <path d="M-.76 -.1A.76 .76 0 0 1 -.3 -.7M.76 .1A.76 .76 0 0 1 .3 .7" stroke="#8f8595" stroke-width=".05"/><circle r=".27" fill="#8a5a48"/><circle r=".25" stroke="#d98558" stroke-width=".06"/><circle r=".13" fill="#cfc3ae"/></g>`,
});
