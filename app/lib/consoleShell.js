import { speakerCorner } from "./speakerCorner";
import { CART_DEPTH } from "./solidCartridge";
import { casePath, screwHead } from "./caseShape";

// The DMG's grip ribs run right round the back half of the case: along both sides,
// round the corners and across the battery cover. These rows keep the three in line.
const RIBS = { from: 305, pitch: 15, count: 13 };
const ribRows = Array.from({ length: RIBS.count }, (_, i) => RIBS.from + i * RIBS.pitch);
const ribMarkup = (lines) => `<path class="reverse-ridge" d="${lines}"/>
  <path class="reverse-seam" transform="translate(0 4)" d="${lines}"/>`;

// Outer dimensions in mm (Nintendo technical data). Distances in the
// assembly are shell units and convert at the width of the live face.
// Profile points are [height from top, depth from glass], in upright units.
// Sources and the non-hardware landscape adaptation are in docs/workbench.md.
const MOULDS = {
  dmg: {
    width: 90, thickness: 32, height: 652, seam: 66, side: 121,
    profile: [[0,121],[105,121],[112,136],[124,141],[566,141],[590,141],[608,140],[619,138],[628,133],[634,128],[637,121]],
    left: [["dc",112],["contrast",200]], right: [["link",119],["volume",214]],
  },
  cgb: {
    width: 78, thickness: 27.4, height: 612, seam: 30, side: 59,
    profile: [[0,59],[99,59],[107,83],[114,90],[124,92],[276,92],[304,94],
      [360,108],[406,120],[442,125],[469,126],[496,124],[525,118],
      [552,109],[565,103],[578,94],[586,85],[592,75],[595,67],[596,59]],
    left: [["link",154],["volume",221]], right: [["power",168]],
  },
};

// Japanese cases G01085686 and C10405970 in the Game Boy hardware database.
// Keep the moulded rating and printed sticker distinct. The virtual consoles
// use zero serials rather than copying an owner's number.
const screw = (x, y, opening = 0) => `<g transform="translate(${x} ${y})">
  ${opening
    ? `<g transform="scale(${opening} 1)"><path class="reverse-recess" d="M-17 -11H0A11 11 0 0 1 0 11H-17"/>
        <circle r="8.5" class="reverse-well"/></g>`
    : '<circle class="reverse-well" r="12"/>'}
  <g transform="translate(-9 -9)">${screwHead}</g>
</g>`;

function plate(model) {
  if (model === "dmg") return `<g class="moulded-rating">
    <rect x="-97" width="194" height="86" rx="2"/>
    <text x="-90" y="14">MODEL NO. DMG-01</text>
    <text x="-90" y="27">© 1989 Nintendo</text>
    <text x="-90" y="40">RATING : DC6V  0.7W</text>
    <text x="-90" y="53">BATTERY : SUM-3 (AA,R6) ×4</text>
    <text x="-90" y="66">PAT. PEND.   MADE IN JAPAN</text>
    <path d="M-90 73H88M-90 78H84M61 36H89V58H61Z"/>
  </g>`;
  return `<g class="printed-rating">
    <rect class="reverse-label" x="-139" width="278" height="121" rx="5"/>
    <text x="-128" y="21" class="plate-title">GAME BOY <tspan>COLOR</tspan></text>
    <text x="40" y="21">MODEL NO. CGB-001</text>
    <path class="reverse-print" d="M-128 26H128"/>
    <text x="-128" y="40">RATING : DC3V 0.6W     © 1998 Nintendo</text>
    <text x="-128" y="51">BATTERY : LR6 (AA) ×2</text>
    <path class="reverse-print" d="M-128 60H126M-128 67H121M-128 74H128M-128 81H124M-128 88H127M-128 95H62"/>
    <text x="-128" y="110">MADE IN JAPAN   CGB-JPN</text>
  </g>`;
}

function reverseMarkup(model, width, height) {
  const color = model === "cgb";
  const centre = width / 2;
  if (width > height) {
    // The cartridge stands over the middle third, so the rating plate sits beside it.
    const space = centre - width * .19;
    const size = Math.min(1, (space - 20) / (color ? 278 : 194));
    return `<g transform="translate(${space / 2} 92) scale(${size})">${plate(model)}</g>
      <rect class="reverse-door" x="${centre - 130}" y="156" width="260" height="112" rx="6"/>
      ${screw(30, 34)}${screw(width - 30, 34)}${screw(44, height - 40)}${screw(width - 44, height - 40)}`;
  }
  const slot = color ? 132 : 130;
  const top = color ? 104 : 109;
  const panel = `<g transform="translate(${centre} 0)">
    <rect class="reverse-slot" x="${-slot}" width="${slot * 2}" height="${top}"/>
    <path class="reverse-seam" d="M-67 16V91M67 16V91"/>
    <rect class="reverse-serial" x="-59" y="${color ? 138 : 157}" width="118" height="23" rx="2"/>
    <text class="serial" y="${color ? 155 : 174}">${color ? "C" : "G"}00000000</text>
    <g transform="translate(0 ${color ? 196 : 194})">${plate(model)}</g>
  </g>`;
  if (color) return `${panel}
    <path class="reverse-well" d="M335 22H357V40H335Z"/>
    <path class="reverse-door" d="M27 344Q27 334 39 334H319Q331 334 331 344V506Q331 521 313 524Q179 541 45 524Q27 521 27 506Z"/>
    <rect class="reverse-emboss" x="90" y="405" width="178" height="52" rx="6"/>
    <text class="reverse-stamp" x="179" y="439">GAME BOY</text>
    <path class="reverse-well" d="M146 509H212V535H146Z"/>
    <rect class="reverse-latch" x="158" y="519" width="42" height="13" rx="3"/>
    ${screw(26, 66)}${screw(332, 66)}${screw(26, 267, 1)}${screw(332, 267, -1)}`;
  const ribs = ribRows.map((y, i) => i < 4 ? `M1 ${y}H157M240 ${y}H396` : `M1 ${y}H48M58 ${y}H339M349 ${y}H396`).join("");
  return `${panel}
    <path class="reverse-seam" d="M46 296V118Q46 109 55 109H342Q351 109 351 118V296"/>
    <rect class="reverse-door" x="50" y="354" width="297" height="278" rx="7"/>
    ${ribMarkup(ribs)}
    <rect class="reverse-latch" x="161" y="299" width="75" height="54" rx="5"/>
    <path class="reverse-well" d="M168 337H229V354H168Z"/>
    <rect class="reverse-door" x="184" y="329" width="29" height="11" rx="2"/>
    ${screw(24, 61)}${screw(373, 61)}${screw(24, 282)}${screw(373, 282)}`;
}

// How much of the underside the drawing on the desk shows. caseShape.js draws it.
const LIP = 7;
const DISTANCE = 2400;

// Seen from behind, the corners swap sides.
function outlineOf(node, model, width, height, mirrored = false) {
  if (node.classList.contains("real")) return casePath(model, { mirrored });
  const style = window.getComputedStyle(node);
  const [topLeft, topRight, bottomRight, bottomLeft] = ["TopLeft", "TopRight", "BottomRight", "BottomLeft"].map((corner) => {
    const [x, y = x] = style[`border${corner}Radius`].split(" ");
    const size = (value, full) => parseFloat(value) * (value.endsWith("%") ? full / 100 : 1);
    return { x: size(x, width), y: size(y, height) };
  });
  const [a, b, c, d] = mirrored ? [topRight, topLeft, bottomLeft, bottomRight] : [topLeft, topRight, bottomRight, bottomLeft];
  const arc = r => `A${r.x} ${r.y} 0 0 1`;
  return `M${a.x} 0H${width - b.x}${arc(b)} ${width} ${b.y}V${height - c.y}${arc(c)} ${width - c.x} ${height}`
    + `H${d.x}${arc(d)} 0 ${height - d.y}V${a.y}${arc(a)} ${a.x} 0Z`;
}

// Split only curved runs. Each straight wall is a single plane, even on
// the long sides. Nothing is tessellated or repainted during the spin.
const outlines = new Map();
function perimeter(outline) {
  if (outlines.has(outline)) return outlines.get(outline);
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", outline);
  const length = path.getTotalLength();
  const points = [];
  const count = Math.ceil(length / 5);
  for (let i = 0; i <= count; i++) {
    const p = path.getPointAtLength(length * i / count);
    const a = points.at(-2);
    const b = points.at(-1);
    if (a && Math.abs((b.x - a.x) * (p.y - b.y) - (b.y - a.y) * (p.x - b.x)) < .01) points.pop();
    points.push(p);
  }
  outlines.set(outline, points);
  return points;
}

// One upper-left light for both mould halves. Normals are in the front
// drawing's axes, so the rear reverses X. Bake the endpoint shades once
// and interpolate across each plane to avoid stripes on the rounded parts.
function shade(x, y, z = 0) {
  const length = Math.hypot(x, y, z);
  return Math.max(0, 14 + (5 * x + 9 * y - 14 * z) / length);
}

function light(panel, start, end) {
  panel.style.setProperty("--tone-start", start.toFixed(2) + "%");
  panel.style.setProperty("--tone-end", end.toFixed(2) + "%");
}

function edgeTone(a, b) {
  return shade(b.y - a.y, a.x - b.x);
}

function extrude(body, outline, model, width, depth, corner) {
  const border = perimeter(outline);
  const points = corner ? corner.foldOutline(border) : border;
  body.style.setProperty("--depth", depth + "px");
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    const wall = document.createElement("div");
    const angle = Math.atan2(dy, dx);
    wall.className = "shell-wall";
    // A shared edge falls between device pixels at most angles. Extend
    // both adjoining planes slightly so the background cannot show through.
    const run = Math.hypot(dx, dy);
    const bleed = Math.min(1.15, run / 4);
    wall.style.width = run + 2 * bleed + "px";
    wall.style.transform = `translate3d(${a.x}px,${a.y}px,${-depth / 2}px) rotateZ(${angle}rad) translateX(${-bleed}px) rotateX(90deg)`;
    corner?.trim(wall, a, b);
    const tone = edgeTone(a, b);
    const before = edgeTone(points[i - 2] ?? points.at(-2), a);
    const after = edgeTone(b, points[i + 1] ?? points[1]);
    light(wall, (before + tone) / 2, (tone + after) / 2);
    wall.style.setProperty("--under", Math.max(0, -dx / run).toFixed(3));
    const origin = a.x - Math.sign(dx) * bleed;
    if (dx > width * .65) {
      const slot = fitting("slot", (width - 252) / 2 - origin, 252);
      wall.append(slot);
      if (model === "dmg") wall.append(fitting("switch", 42 - origin, 52));
      else wall.append(fitting("infrared", 36 - origin, 68));
    } else if (a.x >= width / 2 && b.x < width / 2) {
      wall.append(fitting("jack", origin - width / 2 - 11, 22));
      if (model === "cgb") wall.append(fitting("jack", origin - width * .31 - 10, 20));
    }
    body.append(wall);
  }
  return points;
}

function fitting(kind, left, width) {
  const node = document.createElement("i");
  node.className = kind;
  node.style.left = left + "px";
  node.style.width = width + "px";
  return node;
}

function part(className, model, wide) {
  const node = document.createElement("div");
  node.className = `${className} ${model} ${wide ? "wide" : ""}`;
  node.setAttribute("aria-hidden", "true");
  return node;
}

// Intersect the actual perimeter with each horizontal section. The lower
// left of a DMG (viewed from behind) recedes much earlier than the right.
function section(points, y, width) {
  const hits = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if ((a.y > y) === (b.y > y)) continue;
    hits.push(width - (a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y)));
  }
  return hits.length ? [Math.min(...hits), Math.max(...hits)] : [0, width];
}

// Local X follows a quarter round from the side to the back. Local Y
// follows both the battery profile and the changing outline of the case.
function shoulder(parent, right, start, end, radius, ribbed) {
  const sign = right ? -1 : 1;
  const edge = right ? 1 : 0;
  const x = start.edges[edge], dx = end.edges[edge] - x;
  const dy = end.y - start.y;
  const dz = end.z - start.z;
  const steps = 3;
  function panel(w, h, matrix, toneStart, toneEnd, shape) {
    const el = document.createElement("div");
    el.className = "shell-round";
    el.style.cssText = `width:${w + .75}px;height:${h + .9}px;transform:matrix3d(${matrix})`;
    light(el, toneStart, toneEnd);
    if (ribbed) {
      el.classList.add("ribbed");
      el.style.setProperty("--ribs-at", RIBS.from - 2 - start.y + "px");
    }
    // Draw a slanted end instead of using clip-path. See mouldBack.
    if (shape) {
      el.classList.add("cut");
      el.innerHTML = `<svg viewBox="0 0 ${w + .75} ${h + .9}"><path d="${shape}"/></svg>`;
    }
    parent.append(el);
  }
  const z1 = Math.max(0, start.z - radius), z2 = Math.max(0, end.z - radius);
  const depth = Math.max(z1, z2);
  if (depth > 0) {
    const [w, h] = [depth + .75, dy + .9];
    const path = z1 === z2 ? "" : right
      ? `M${depth - z1} 0H${w}V${h}H${depth - z2}Z`
      : `M0 0H${z1 + .5}L${z2 + .5} ${h}H0Z`;
    const sideTone = shade(sign, sign * dx / dy);
    panel(depth, dy, [0,0,sign,0, dx/dy,1,0,0, -sign,0,0,0, x,start.y,right ? depth : 0,1], sideTone, sideTone, path);
  }
  const arc = i => {
    const t = i * Math.PI / (2 * steps);
    const nx = sign * Math.cos(t), nz = Math.sin(t);
    return [radius * (1 - Math.cos(t)), radius * (nz - 1), shade(nx, (nx * dx - nz * dz) / dy, nz)];
  };
  for (let i = 0; i < steps; i++) {
    const [a, b, from] = arc(right ? i + 1 : i);
    const [c, d, to] = arc(right ? i : i + 1);
    const length = Math.hypot(c-a, d-b);
    const u = sign * (c-a) / length, v = (d-b) / length;
    panel(length, dy, [u,0,v,0, dx/dy,1,dz/dy,0, -v,0,u,0, x+sign*a,start.y,start.z+b,1],
      from, to);
  }
}

// The rear art is a single drawing. Map successive bands onto the profile,
// so the ribs, label and door follow the plastic right round to edge-on.
let serial = 0;
function mouldBack(reverse, model, width, height, side, profile, outline, inset, points) {
  const id = 'housing-' + ++serial;
  const skin = `<path class="back-plastic" d="${outline}"/>`;
  const art = reverseMarkup(model, width, height);
  reverse.innerHTML = `<svg class="back-base" viewBox="0 0 ${width} ${height}">
    <defs><g id="${id}" class="back-art">${skin}${art}</g></defs><g class="back-art">${skin}</g>
  </svg>`;
  const rows = profile.map(([y, z]) => ({ y, z: z - side, edges: section(points, y, width) }));
  for (let i = 1; i < rows.length; i++) {
    const start = rows[i - 1], end = rows[i];
    const { y, z } = start;
    const dy = end.y - y, dz = end.z - z;
    const strip = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const rise = Math.hypot(dy, dz);
    // Cut each band to the housing inside its own drawing. Browsers sort these planes
    // by splitting them where they cross, and lose pieces of any that have a clip-path.
    let [left, right] = [0, width];
    let cut = "";
    const foot = y + dy + .55;
    if (i > 1 && inset) {
      const span = ({ edges: [l, r] }) => [l + inset - .65, r - inset + .65];
      const [a, b] = span(start), [c, d] = span(end);
      [left, right] = [Math.min(a, c), Math.max(b, d)];
      cut = `<clipPath id="${id}-${i}"><path d="M${a} ${y}H${b}L${d} ${foot}H${c}Z"/></clipPath>`;
      const ribbed = model === "dmg" && start.y < RIBS.from && end.y > ribRows.at(-1);
      shoulder(reverse, false, start, end, inset, ribbed);
      shoulder(reverse, true, start, end, inset, ribbed);
    }
    strip.setAttribute("viewBox", `${left} ${y} ${right - left} ${dy + .55}`);
    strip.setAttribute("preserveAspectRatio", "none");
    strip.style.width = right - left + "px";
    strip.style.height = rise + .65 + "px";
    strip.style.transform = `translate3d(${left}px,${y}px,${z + .15}px) rotateX(${Math.atan2(dz, dy)}rad)`;
    const wash = dz ? `<path fill="var(--plastic-shadow)" opacity="${shade(0, -dz, dy) / 100}" stroke="none" d="M0 ${y}h${width}v${dy + 1}H0Z"/>` : "";
    strip.innerHTML = `${cut}<g${cut && ` clip-path="url(#${id}-${i})"`}><use href="#${id}"/>${wash}</g>`;
    reverse.append(strip);
  }
}

// How far a socket or wheel opening reaches across the side of the case. The link
// port sets it, and the volume and contrast wheels share it.
const PORT = 28;
const TREAD = PORT - 6;

function fittingArt(kind, hand) {
  if (kind === "dc") return '<circle r="15" class="rim"/><circle r="10"/><circle r="3" fill="#b2a082"/>';
  if (kind === "link") return `<path d="M-23 ${-PORT / 2}H23V6L16 ${PORT / 2}H-16L-23 6Z" stroke="#aeadb4" stroke-width="3"/>
    <rect x="-16" y="-6" width="32" height="10" rx="2" fill="#454351"/>
    <path d="M-12 -3h24" stroke="#ba9a63" stroke-dasharray="2 2"/>`;
  if (kind === "power") return '<rect x="-35" y="-9" width="70" height="18" rx="3"/>';
  return `<rect x="-29" y="${-PORT / 2}" width="58" height="${PORT}" rx="4"/>
    <path d="M-22 ${hand * (PORT / 2 + 2)}h44" stroke="var(--edge)" stroke-width="2"/>`;
}

// Side artwork is in local wall coordinates. The long axis is always Y,
// depth runs left-to-right on the right face and the opposite on the left.
function controls(body, model, width, height, side, wide, level) {
  const mould = MOULDS[model];
  const scale = height / mould.height;
  let volume;
  for (const hand of [-1, 1]) {
    const right = hand > 0;
    const wall = document.createElement("div");
    wall.className = "side-panel";
    wall.style.width = side + "px";
    wall.style.transform = `translate3d(${right ? width + .3 : -.3}px,0,${hand * side / 2}px) rotateY(${hand * 90}deg)`;
    const seam = wide ? side / 2 : right ? mould.seam : side - mould.seam;
    let art = "";
    if (model === "cgb") {
      const light = [55, 72, 89, 106].map(y => `M10 ${y * scale}H${side - 10}`).join("");
      art += `<path d="${light}" stroke="var(--edge)" stroke-width="6" stroke-linecap="round"/>
        <path d="${light}" transform="translate(0 2)" stroke="var(--shine)" stroke-width="3"/>`;
      if (!right) art += `<rect x="${seam - 9}" y="${22 * scale}" width="18" height="20" rx="5" fill="var(--edge)"/>`;
    } else if (!wide) {
      const front = right ? 0 : side;
      art += `<path d="M${front} 30H${seam}" stroke="var(--groove, var(--edge))" stroke-width="3"/>
        <path d="M${front} 32H${seam}" stroke="var(--shine)" stroke-width="1"/>`;
      const reach = side - mould.seam - 2;
      art += `<g class="back-art">${ribMarkup(ribRows.map(y => `M${seam + hand * 3} ${y}h${hand * reach}`).join(""))}</g>`;
    }
    for (const [kind, at] of mould[right ? "right" : "left"]) {
      const y = at * scale;
      const dir = kind === "contrast" ? -hand : hand;
      const offset = wide ? 7 : model === "cgb" ? 5 : kind === "link" ? 17 : kind === "dc" ? 20 : 15;
      const x = seam + dir * offset;
      const label = { link: model === "cgb" ? "EXT" : "EXT. CONNECTOR", volume: "VOL ◢", power: "OFF • ON", contrast: "CONTRAST", dc: "DC 6V" }[kind];
      art += `<g transform="translate(${x} ${y}) rotate(${-hand * 90}) scale(${wide ? .64 : 1} 1)">
        ${fittingArt(kind, dir)}
        <text y="${model === "cgb" ? -21 : kind === "contrast" ? -20 : kind === "dc" ? -26 : 24}">${label}</text></g>`;
      if (kind === "power") {
        const key = document.createElement("div");
        key.className = "power-slider";
        key.style.transform = `translate3d(${x - 7}px,${y - (wide ? 19 : 31)}px,3px)`;
        wall.append(key);
      }
      if (kind !== "volume" && kind !== "contrast") continue;
      const radius = wide ? 24 : 42;
      const reach = wide ? 3 : 5;
      const centre = (right ? width : 0) - hand * (radius - reach);
      const wheel = document.createElement("div");
      wheel.className = "shell-wheel " + kind;
      wheel.style.cssText = `left:${centre}px;top:${y}px;--radius:${radius}px;--tread:${TREAD}px;--tuck:${-hand * reach}px;--at:${hand * (side / 2 - x)}px`;
      // Only the exposed arc can be seen. Keep these planes stationary
      // and roll a continuous knurled tread across them in arc length.
      wheel.style.setProperty("--cut", right
        ? `inset(0 0 0 ${radius * 2 - reach - 1}px)`
        : `inset(0 ${radius * 2 - reach - 1}px 0 0)`);
      const step = Math.acos(1 - reach / radius) / 3.5;
      const pitch = 2 * radius * Math.tan(step / 2);
      for (let i = -3; i <= 3; i++) {
        const tooth = document.createElement("i");
        tooth.style.width = pitch + .45 + "px";
        tooth.style.transform = `rotateZ(${hand * Math.PI / 2 + i * step}rad) translateY(${-radius}px) rotateX(90deg)`;
        tooth.style.setProperty("--start", -pitch * i + "px");
        wheel.append(tooth);
      }
      body.append(wheel);
      if (kind === "volume") {
        volume = { wheel, hand, y, z: hand * (side / 2 - x), x: centre + hand * radius, radius };
        wheel.style.setProperty("--roll", dialTravel(volume, level));
      }
    }
    wall.insertAdjacentHTML("beforeend", `<svg width="${side}" height="${height}">${art}</svg>`);
    body.append(wall);
  }
  return volume;
}

export function dialTravel(dial, level) {
  return -dial.hand * dial.radius * level * 2.35 * Math.PI / 180 + "px";
}

export function mountShell(rig, model, wide, level = 0) {
  const handheld = rig.querySelector(".handheld");
  const seated = rig.querySelector(".cartridge-visual-rig");
  const { offsetWidth: width, offsetHeight: height } = handheld;
  const cart = seated?.querySelector(".game-cartridge");
  const thickness = cart ? cart.offsetWidth * CART_DEPTH : 0;
  const box = handheld.getBoundingClientRect();
  const mould = MOULDS[model];
  const depth = width * mould.thickness / mould.width;
  const side = wide ? 78 : mould.side;
  const crown = Math.max(...mould.profile.map(point => point[1]));
  const profile = wide ? [[0,side],[height,side]] : mould.profile.map(([y,z]) =>
    [y * height / mould.height, side + (z - side) * (depth - side) / (crown - side)]);
  const reverse = part("shell-reverse", model, wide);
  const body = part("shell-body", model, wide);
  const outline = outlineOf(handheld, model, width, height);
  const corner = model === "dmg" && !wide ? speakerCorner(body, handheld, side) : null;
  const points = extrude(body, outline, model, width, side, corner);
  const rear = outlineOf(handheld, model, width, height, true);
  mouldBack(reverse, model, width, height, side, profile, rear, wide ? 0 : model === "cgb" ? 14 : 10, points);
  const volume = controls(body, model, width, height, side, wide, level);
  body.dataset.shell = reverse.dataset.shell = handheld.dataset.shell;
  body.style.setProperty("--seam-at", (wide ? side / 2 : side - mould.seam) + "px");
  rig.dataset.turning = "true";
  // The back goes in first. Chromium sorts these planes by splitting one along the
  // whole line of another, and takes the earlier as the knife. With the side walls
  // first, their slanted corners drew dark seams across the back.
  rig.append(reverse, body);
  const planes = [[body, ""], [handheld, ` translateZ(${side/2}px)`],
    [reverse, ` rotateY(180deg) translateZ(${side/2}px)`]];
  // Leave the back of the cartridge just proud of the slot. With the
  // cover in front of the battery housing it occludes the lower half.
  const seat = -side / 2 + thickness / 2 - 2;
  // How much of the cartridge to draw, so none of it can show through the case. From the
  // front only its top is in sight. From behind, an upright housing hides it where it
  // starts to rise, and a sideways one leaves it all in sight.
  let front;
  function cutCartridge(towards) {
    if (!cart || towards === front) return;
    front = towards;
    const end = front ? 12 : profile[1][0] + 4;
    if (!front && wide) cart.style.removeProperty("--in-slot");
    else cart.style.setProperty("--in-slot", end - cart.offsetTop + "px");
  }
  const wrap = rig.closest(".console-wrap");
  // How far the foot of the case is below the point everything recedes towards.
  const middleOf = wrap.getBoundingClientRect();
  const foot = (box.bottom - middleOf.top - middleOf.height / 2) * width / box.width;
  // The outline goes round everything inside the wrap, so the shadow lies beside it.
  const ground = document.createElement("div");
  const desk = wrap.parentElement.getBoundingClientRect();
  ground.className = "shell-ground";
  ground.style.cssText = `left:${box.left - desk.left}px;top:${box.top - desk.top}px;width:${box.width}px;height:${box.height}px`;
  ground.innerHTML = `<svg viewBox="0 0 ${width} ${height}"><path d="${outline}"/></svg>`;
  const shadow = ground.querySelector("path");
  wrap.before(ground);
  const middle = () => wrap.offsetLeft + wrap.offsetWidth / 2;
  const home = middle();
  const bevel = handheld.querySelector(".case-edges") ?? handheld;
  const paintLayers = handheld.getElementsByClassName("shell-paint");
  const ink = 2 * box.width / width;
  wrap.style.perspective = DISTANCE + "px";
  let lastAngle;

  // As wide as the case looks from here. Its far side is smaller.
  function castShadow(radians, reach, near, lift) {
    const cos = Math.cos(radians), sin = Math.sin(radians);
    const edges = [-1, 1].flatMap(right => [0, -side].map(z => {
      const x = right * width / 2, w = 1 + near * z;
      const depth = (z + side / 2) * cos - x * sin - reach * w;
      return (x * cos + (z + side / 2) * sin) / (w - depth / DISTANCE);
    }));
    const left = Math.min(...edges), right = Math.max(...edges);
    shadow.style.transform = `translate(${width / 2 + left + 10 * lift}px,${16 * lift}px) scaleX(${(right - left) / width})`;
  }

  // The console turns as a solid case. At rest it is a flat drawing on the desk. Square
  // on, the two look the same, so that is where one takes over from the other: a move
  // starts and ends square on, and `solid` runs between the drawing's outline at 0 and
  // the case's at 1 while the drawing is up. Only a fully solid case can turn.
  function pose({ angle, y = 0, sx = 1, sy = 1, lift = 1, solid = 1 }) {
    // A drawer can move the console along while it turns.
    ground.style.translate = middle() - home + "px";
    const flat = solid < 1;
    const radians = angle * Math.PI / 180;
    const facing = Math.cos(radians);
    const front = Math.max(0, facing) ** 2;
    // The speaker's slope and the wheels only show once the case starts to turn.
    const relief = 1 - front ** 8;
    rig.toggleAttribute("data-flat", flat);
    // In whole pixels. A browser draws any part of one as a full step.
    const inked = Math.floor(ink * solid * window.devicePixelRatio) / window.devicePixelRatio;
    rig.style.setProperty("--rest-line", 1 - inked / ink);
    wrap.style.setProperty("--ink", inked + "px");
    body.style.setProperty("--proud", relief);
    body.style.setProperty("--square", front ** 4);
    const strength = (32 + 68 * Math.max(0, facing) ** 3) + "%";
    bevel.style.setProperty("--rim-strength", strength);
    bevel.style.setProperty("--join", (35 + 65 * solid) + "%");
    if (paintLayers.length && lastAngle !== angle) {
      handheld.dispatchEvent(new window.CustomEvent("shellturn", { detail: angle % 360 }));
      lastAngle = angle;
    }
    corner?.draw(!flat, relief, strength, lift);
    cutCartridge(facing > 0);
    handheld.style.setProperty("--shell-lift", lift);
    // The shadow lies on the desk, so it goes as the case leaves it.
    const grounded = Math.max(0, 1 + Math.min(0, y) / 40);
    shadow.style.opacity = grounded;
    const give = `scale(${sx},${sy}) rotateX(${y * .05}deg)`;
    if (flat) {
      castShadow(0, side / 2, 1 / DISTANCE, lift);
      for (const node of [handheld, seated]) if (node) node.style.transform = `translateY(${y}px) ${give}`;
      return;
    }
    const reach = side / 2 + (1 - facing ** 2) * width / 2;
    // The drawing has no perspective, and shows a little of the underside. Square on, undo
    // the one and slope the case back for the other. Both ease off as it turns or lifts.
    const likeness = front * grounded;
    const near = likeness / DISTANCE;
    castShadow(radians, reach, near, lift);
    const slope = likeness * (LIP / side + foot / DISTANCE);
    const view = `matrix3d(1,0,0,0, 0,1,0,0, 0,${-slope},1,${near}, 0,${slope * side / 2},0,${1 - near * side / 2})`;
    const transform = `translate3d(0,${y}px,${-reach}px) ${give} rotateY(${angle}deg) `;
    for (const [node, offset] of planes) node.style.transform = transform + view + offset;
    // The cartridge stands as tall as it does in the drawing, so its seat doesn't slope.
    if (seated) {
      const rise = likeness * foot / DISTANCE;
      seated.style.transform = transform
        + `matrix3d(1,0,0,0, 0,1,0,0, 0,${-rise},1,${near}, 0,${rise * side / 2},0,${1 - near * side / 2}) translateZ(${seat}px)`;
    }
  }
  function remove() {
    for (const node of [handheld, seated]) node?.style.removeProperty("transform");
    cart?.style.removeProperty("--in-slot");
    corner?.remove();
    rig.style.removeProperty("--rest-line");
    bevel.style.removeProperty("--rim-strength");
    bevel.style.removeProperty("--join");
    if (paintLayers.length) handheld.dispatchEvent(new window.CustomEvent("shellturn", { detail: 0 }));
    handheld.style.removeProperty("--shell-lift");
    wrap.style.removeProperty("perspective");
    wrap.style.removeProperty("--ink");
    ground.remove();
    reverse.remove();
    body.remove();
    rig.removeAttribute("data-flat");
    delete rig.dataset.turning;
  }

  // Both the dial and the shell change reserve the same rig. The motion
  // lock waits on this clock, including when the view is interrupted.
  function play({ duration, draw, finish, sounds, cancelOnResize = false }) {
    const clock = handheld.animate(null, { duration });
    let frame;
    function tick() {
      draw(Math.min(duration, Number(clock.currentTime) || 0));
      frame = window.requestAnimationFrame(tick);
    }
    const cancel = () => clock.cancel();
    function release() {
      window.cancelAnimationFrame(frame);
      if (cancelOnResize) window.removeEventListener("resize", cancel);
      remove();
      finish();
    }
    if (cancelOnResize) window.addEventListener("resize", cancel);
    clock.finished.then(release, () => {
      sounds.forEach(stop => stop());
      release();
    });
    tick();
    return clock;
  }

  return {
    handheld, body, width, height, box, volume, pose, play,
    setColour(value) {
      if (body.dataset.shell === value) return;
      reverse.dataset.shell = body.dataset.shell = value;
      corner?.copySurface();
    },
  };
}
