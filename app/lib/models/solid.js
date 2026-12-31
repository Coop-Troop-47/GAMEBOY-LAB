// Shapes the consoles' parts are made of. Everything is in shell units: x right and y
// down from the case's top left, z towards the player with 0 at the front face.

export const circle = (x, y, r) => `M${x - r} ${y}A${r} ${r} 0 0 1 ${x + r} ${y}A${r} ${r} 0 0 1 ${x - r} ${y}Z`;
export const rect = (x, y, width, height, r = 0) => r
  ? `M${x + r} ${y}H${x + width - r}A${r} ${r} 0 0 1 ${x + width} ${y + r}V${y + height - r}A${r} ${r} 0 0 1 ${x + width - r} ${y + height}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + height - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
  : `M${x} ${y}H${x + width}V${y + height}H${x}Z`;
// To three places. Text is slow, so it only settles what lies halfway between two.
const n = (value) => {
  const near = Math.round(value * 1000);
  return Math.abs(value * 1000 - near) < .4999 ? near / 1000 : +value.toFixed(3);
};
const polygon = (points) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;
const turned = (x, y, angle) => {
  const cos = Math.cos(angle * Math.PI / 180), sin = Math.sin(angle * Math.PI / 180);
  return (px, py) => [n(x + px * cos - py * sin), n(y + px * sin + py * cos)];
};
// A strip with round ends, `long` along the line at `angle` degrees.
export function pill(x, y, long, high, angle = 0) {
  const at = turned(x, y, angle), r = high / 2, reach = long / 2 - r;
  return `M${at(-reach, -r)}L${at(reach, -r)}A${r} ${r} 0 0 1 ${at(reach, r)}L${at(-reach, r)}A${r} ${r} 0 0 1 ${at(-reach, -r)}Z`.replaceAll(",", " ");
}
// The opening for a plug, with two cut corners, and a plain slot.
export const mouth = ([u, v], long, deep, cut) => {
  const x = long / 2, y = deep / 2;
  return polygon([[u - x, v + y], [u + x, v + y], [u + x, v - y + cut], [u + x - cut, v - y], [u - x + cut, v - y], [u - x, v - y + cut]]);
};
export const slotIn = ([u, v], long, deep, r = 2) => rect(u - long / 2, v - deep / 2, long, deep, r);
// A box whose corners, from the top left round, each have a radius of their own.
export function lensPath({ box: [x, y, w, h], corners: [a, b, c, d] }) {
  const arc = (r) => `A${r} ${r} 0 0 1`;
  return `M${x + a} ${y}H${x + w - b}${arc(b)} ${x + w} ${y + b}V${y + h - c}${arc(c)} ${x + w - c} ${y + h}H${x + d}${arc(d)} ${x} ${y + h - d}V${y + a}${arc(a)} ${x + a} ${y}Z`;
}
// A D-pad: `size` across, with arms `arm` wide. `below` lets its foot hang lower.
export function cross(x, y, size, arm, r, below = 0) {
  const s = size / 2, a = arm / 2, inner = 2;
  const corner = (px, py, qx, qy, round, way) => `L${n(x + px)} ${n(y + py)}A${round} ${round} 0 0 ${way} ${n(x + qx)} ${n(y + qy)}`;
  return `M${n(x - a + r)} ${n(y - s)}${corner(a - r, -s, a, -s + r, r, 1)}${corner(a, -a - inner, a + inner, -a, inner, 0)}${corner(s - r, -a, s, -a + r, r, 1)}`
    + `${corner(s, a - r + below, s - r, a + below, r, 1)}${corner(a + inner, a + below, a, a + inner + below, inner, 0)}${corner(a, s - r + below, a - r, s + below, r, 1)}`
    + `${corner(-a + r, s + below, -a, s - r + below, r, 1)}${corner(-a, a + inner + below, -a - inner, a + below, inner, 0)}${corner(-s + r, a + below, -s, a - r + below, r, 1)}`
    + `${corner(-s, -a + r, -s + r, -a, r, 1)}${corner(-a - inner, -a, -a, -a - inner, inner, 0)}${corner(-a, -s + r, -a + r, -s, r, 1)}Z`;
}

// An outline as rings of points. Curves are split into as few lines as keep them within
// `close` of round.
export function rings(path, close = .12) {
  const all = [];
  let ring, x = 0, y = 0;
  const to = (px, py) => {
    if (Math.hypot(px - x, py - y) > .001) ring.push([px, py]);
    [x, y] = [px, py];
  };
  for (const [, command, values] of path.matchAll(/([MLHVAQCZ])([^MLHVAQCZ]*)/g)) {
    const v = (values.match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? []).map(Number);
    const size = { M: 2, L: 2, H: 1, V: 1, A: 7, Q: 4, C: 6, Z: 0 }[command];
    for (let i = 0; i === 0 || i < v.length; i += size || 1) {
      if (command === "M" && i === 0) {
        all.push(ring = [[v[0], v[1]]]);
        [x, y] = v;
      } else if (command === "M" || command === "L") to(v[i], v[i + 1]);
      else if (command === "H") to(v[i], y);
      else if (command === "V") to(x, v[i]);
      else if (command === "A") arc(...v.slice(i, i + 7));
      else if (command === "Q" || command === "C") curve([[x, y], ...Array.from({ length: size / 2 }, (_, k) => [v[i + 2 * k], v[i + 2 * k + 1]])]);
    }
  }
  function curve(points) {
    const count = 8;
    for (let i = 1; i <= count; i++) {
      let left = points;
      while (left.length > 1) left = left.slice(1).map((p, k) => p.map((q, axis) => left[k][axis] + (q - left[k][axis]) * i / count));
      to(...left[0]);
    }
  }
  function arc(rx, ry, tilt, large, sweep, ex, ey) {
    const ax = x / rx, ay = y / ry, bx = ex / rx, by = ey / ry;
    const half = Math.hypot(bx - ax, by - ay) / 2;
    if (!half) return;
    const grow = Math.max(1, half), rise = Math.sqrt(Math.max(0, grow * grow - half * half)) / half / 2 * (large === sweep ? -1 : 1);
    const cx = (ax + bx) / 2 - (by - ay) * rise, cy = (ay + by) / 2 + (bx - ax) * rise;
    const start = Math.atan2(ay - cy, ax - cx);
    let span = Math.atan2(by - cy, bx - cx) - start;
    if (sweep && span <= 0) span += 2 * Math.PI;
    if (!sweep && span >= 0) span -= 2 * Math.PI;
    const count = Math.max(2, Math.ceil(Math.abs(span) / (2 * Math.acos(1 - Math.min(.3, close / Math.max(rx, ry))))));
    for (let i = 1; i <= count; i++) {
      const t = start + span * i / count;
      if (i === count) to(ex, ey);
      else to((cx + Math.cos(t) * grow) * rx, (cy + Math.sin(t) * grow) * ry);
    }
  }
  return all.map((points) => {
    const [a, b] = [points[0], points.at(-1)];
    return points.length > 1 && Math.hypot(a[0] - b[0], a[1] - b[1]) < .001 ? points.slice(0, -1) : points;
  });
}

const area = (ring) => ring.reduce((sum, [x, y], i) => {
  const [nx, ny] = ring[(i + 1) % ring.length];
  return sum + (x * ny - nx * y) / 2;
}, 0);
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const inside = (p, a, b, c) => side(a, b, p) >= 0 && side(b, c, p) >= 0 && side(c, a, p) >= 0;

// Cut a flat shape with holes into triangles: join each hole to the outline by a slit,
// then clip off one corner at a time.
export function fill(outline, holes = []) {
  let ring = area(outline) > 0 ? [...outline] : [...outline].reverse();
  const rightmost = (hole) => hole.reduce((best, p, i) => (p[0] > hole[best][0] ? i : best), 0);
  const inward = holes.map((hole) => (area(hole) < 0 ? hole : [...hole].reverse())).map((hole) => ({ hole, at: rightmost(hole) }))
    .sort((a, b) => b.hole[b.at][0] - a.hole[a.at][0]);
  for (const { hole, at } of inward) {
    const from = hole[at];
    let near = Infinity, to = -1;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      if ((a[1] > from[1]) === (b[1] > from[1])) return;
      const x = a[0] + (b[0] - a[0]) * (from[1] - a[1]) / (b[1] - a[1]);
      if (x < from[0] || x >= near) return;
      near = x;
      to = a[0] > b[0] ? i : (i + 1) % ring.length;
    });
    // Anything standing in the way is nearer, so join to that instead.
    const hit = [near, from[1]], target = ring[to];
    let best = -Infinity;
    ring.forEach((p, i) => {
      const [a, b, c] = side(from, hit, target) > 0 ? [from, hit, target] : [from, target, hit];
      if (i === to || p[0] < from[0] || !inside(p, a, b, c)) return;
      const lean = (p[0] - from[0]) / Math.hypot(p[0] - from[0], p[1] - from[1]);
      const before = ring.at(i - 1), after = ring[(i + 1) % ring.length];
      const open = side(before, p, after) >= 0 ? side(p, after, from) >= 0 && side(before, p, from) >= 0
        : side(p, after, from) >= 0 || side(before, p, from) >= 0;
      if (lean > best && open) [best, to] = [lean, i];
    });
    ring = [...ring.slice(0, to + 1), ...hole.slice(at), ...hole.slice(0, at + 1), ...ring.slice(to)];
  }
  const triangles = [];
  const left = ring.map((_, i) => i);
  let missed = 0;
  for (let i = 0; left.length > 3;) {
    const count = left.length;
    const [a, b, c] = [left[(i + count - 1) % count], left[i % count], left[(i + 1) % count]].map((k) => ring[k]);
    const turn = side(a, b, c);
    const same = (p, q) => p[0] === q[0] && p[1] === q[1];
    // A point in the middle of a straight run waits until nothing else is left, so
    // that it is a corner of the triangles beside it.
    const idle = missed > count;
    if (idle ? Math.abs(turn) <= 1e-9 || missed > 2 * count : turn > 1e-9 && !left.some((k) => {
      const p = ring[k];
      return !same(p, a) && !same(p, b) && !same(p, c) && inside(p, a, b, c);
    })) {
      if (turn > 1e-9) triangles.push([a, b, c]);
      left.splice(i % count, 1);
      missed = 0;
      i = Math.max(0, i % count - 1);
    } else {
      i = (i + 1) % count;
      missed++;
    }
  }
  if (left.length === 3) triangles.push(left.map((k) => ring[k]));
  return triangles;
}

// `plain` lists the faces whose edges get no ink.
// Collects faces, sharing every point. Each face is turned so that (b - a) x (c - a),
// in these axes, points along `out`, which is a direction or a function of the middle.
export function builder() {
  const points = [], faces = [], plain = [], level = [], lip = [], bare = [], columns = new Map();
  const add = ([x, y, z]) => {
    const key = Math.round(x * 500) * 2 ** 24 + Math.round(y * 500), at = Math.round(z * 500);
    let column = columns.get(key);
    if (!column) columns.set(key, column = new Map());
    let k = column.get(at);
    if (k === undefined) {
      column.set(at, k = points.length);
      points.push([n(x), n(y), n(z)]);
    }
    return k;
  };
  // `unlined` leaves out all its ink, or with "level" only the lines that run back,
  // and with "bare" those of everything it touches as well. The top
  // edge of a `wall` is inked along the underside of a console lying square on.
  function face(corners, out, unlined = false, wall = false) {
    const at = corners.map(add).filter((v, i, all) => v !== all[(i + 1) % all.length]);
    if (at.length < 3) return;
    const normal = [0, 0, 0];
    at.forEach((k, i) => {
      const [a, b] = [points[k], points[at[(i + 1) % at.length]]];
      normal[0] += (a[1] - b[1]) * (a[2] + b[2]);
      normal[1] += (a[2] - b[2]) * (a[0] + b[0]);
      normal[2] += (a[0] - b[0]) * (a[1] + b[1]);
    });
    if (Math.hypot(...normal) < 1e-6) return;
    if (unlined) ({ level, bare }[unlined] ?? plain).push(faces.length);
    if (wall) lip.push(faces.length);
    faces.push(normal[0] * out[0] + normal[1] * out[1] + normal[2] * out[2] < 0 ? [at[0], ...at.slice(1).reverse()] : at);
  }
  return { face, mesh: () => ({ points, faces, plain, level, lip, bare }) };
}

const middleOf = (corners) => [0, 1, 2].map((axis) => corners.reduce((sum, p) => sum + p[axis], 0) / corners.length);
const minus = (a, b) => a.map((v, i) => v - b[i]);

// Add a point wherever a ring crosses a crease, so the crease is an edge.
const crossing = (ring, past) => ring.flatMap((a, i) => {
  const b = ring[(i + 1) % ring.length], [p, q] = [past(...a), past(...b)];
  return p * q < -1e-6 ? [a, a.map((v, axis) => v + (b[axis] - v) * p / (p - q))] : [a];
});
function split([a, b, c], past) {
  const at = [a, b, c].map((p) => past(...p));
  if (at.every((v) => v <= 1e-6) || at.every((v) => v >= -1e-6)) return [[a, b, c]];
  const cut = [1, -1].map((way) => crossing([a, b, c], past).filter((p) => past(...p) * way >= -1e-6));
  return cut.filter((part) => part.length > 2);
}

// Move a ring in by `by`, along the way each corner faces. The points in a groove in the
// sides only move sideways, so it keeps its shape.
function inset(ring, by, inGroove = () => false) {
  const way = Math.sign(area(ring)), middle = Math.max(...ring.map(([x]) => x)) / 2;
  const moved = ring.map((p, i) => {
    if (inGroove(p)) return [p[0] + (p[0] < middle ? by : -by), p[1]];
    const a = ring.at(i - 1), b = ring[(i + 1) % ring.length];
    const [ux, uy] = [p[0] - a[0], p[1] - a[1]], [vx, vy] = [b[0] - p[0], b[1] - p[1]];
    const u = Math.hypot(ux, uy), v = Math.hypot(vx, vy);
    const nx = -uy / u - vy / v, ny = ux / u + vx / v, reach = 2 / Math.max(.5, nx * nx + ny * ny);
    return [p[0] + way * nx * reach * by, p[1] + way * ny * reach * by];
  });
  // A nick narrower than the move closes up: a side that would turn round becomes a point.
  for (let pass = 0, folded = true; folded && pass < 40; pass++) {
    folded = false;
    moved.forEach((p, i) => {
      const j = (i + 1) % ring.length, q = moved[j], run = [0, 1].map((k) => ring[j][k] - ring[i][k]);
      if ((q[0] - p[0]) * run[0] + (q[1] - p[1]) * run[1] > -1e-6) return;
      folded = true;
      moved[i] = moved[j] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    });
  }
  return moved;
}

// The case's straight walls, which can have holes: sockets, wheels and switches.
const WALLS = {
  left: { on: ([x]) => x < .01, u: 1, out: [-1, 0, 0], at: (u, z) => [0, u, z] },
  right: { on: ([x], width) => x > width - .01, u: 1, out: [1, 0, 0], at: (u, z, width) => [width, u, z] },
  top: { on: ([, y]) => y < .01, u: 0, out: [0, -1, 0], at: (u, z) => [u, 0, z] },
  bottom: { on: ([, y], width, height) => y > height - .01, u: 0, out: [0, 1, 0], at: (u, z, width, height) => [u, height, z] },
};
const THICK = 8;
// Fill one flat wall, `ring` being its edge as [along the wall, z], and line its holes.
function wall(make, name, ring, holes, width, height) {
  const { out, at } = WALLS[name];
  const mine = holes.filter((hole) => hole.wall === name).map(({ path }) => rings(path)[0]);
  for (const part of fill(ring, mine)) make.face(part.map(([u, z]) => at(u, z, width, height)), out, false, true);
  for (const hole of mine) {
    hole.forEach((a, i) => {
      const b = hole[(i + 1) % hole.length];
      const near = [a, b].map(([u, z]) => at(u, z, width, height));
      const far = near.map((p) => p.map((v, axis) => v - out[axis] * THICK)).reverse();
      const centre = at(...middleOf(hole.map(([u, z]) => [u, z, 0])).slice(0, 2), width, height);
      make.face([...near, ...far], minus(centre, middleOf(near)), "level", true);
    });
  }
}

// Sockets in the underside are round, {x, z, r}. One on the parting line is half in each
// half of the case: `way` is 1 for the part in front of the line and -1 for the part behind.
const socketRing = ({ x, z, r }) => rings(circle(x, z, r), .06)[0];
const halfRing = (socket, way) => {
  const ring = socketRing(socket).filter(([, z]) => (z - socket.z) * way > 1e-6);
  return [[socket.x + socket.r, socket.z], ...ring.sort(([a], [b]) => b - a), [socket.x - socket.r, socket.z]];
};
function lineSocket(make, points, { x, z }, height, closed) {
  points.forEach(([u, v], i) => {
    if (!closed && i === points.length - 1) return;
    const [p, q] = points[(i + 1) % points.length], [a, b] = [[u, height(u, v), v], [p, height(p, q), q]];
    make.face([a, b, [p, b[1] - THICK, q], [u, a[1] - THICK, v]], [2 * x - u - p, 0, 2 * z - v - q], "level", true);
  });
}

// The outline follows the groove round the case at `nick`, two heights: in, along its floor
// and back out. Its two ledges are only shaded, as their lines would fill it in.
const onLedge = (nick, corners) => !!nick && nick.some((y) => corners.every((p) => Math.abs(p[1] - y) < .51)) && "bare";

// The front half of a case: its face, with a rounded edge and holes, and the walls back
// to the parting line. `past` is how far a point is beyond a crease, and `fall` how much
// the face drops from there.
export function caseFront({ path, holes, sideHoles = [], sockets = [], nick, seam, round, past, fall = 0, width, height }) {
  const make = builder();
  const lift = past ? ([x, y]) => -fall * Math.max(0, past(x, y)) : () => 0;
  const mark = (ring) => (past ? crossing(ring, past) : ring);
  const ring = mark(rings(path)[0]);
  const cuts = holes.map((hole) => mark(rings(hole.path ?? hole)[0]));
  const steps = 3;
  const edges = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps * Math.PI / 2;
    const at = i === steps ? ring : inset(ring, round * (1 - Math.sin(t)), (p) => onLedge(nick, [p]));
    // Moved in, the ends of the crease slide along it.
    if (past && i < steps) ring.forEach((p, k) => {
      if (Math.abs(past(...p)) > 1e-6) return;
      const near = [at.at(k - 1), at[k], at[(k + 1) % at.length]];
      const over = [near.slice(0, 2), near.slice(1)].map(([a, b]) => [a, b, past(...a), past(...b)]).find(([, , a, b]) => a * b < 0);
      if (over) at[k] = over[0].map((v, axis) => v + (over[1][axis] - v) * over[2] / (over[2] - over[3]));
    });
    return at.map((p) => [...p, lift(p) - round * (1 - Math.cos(t))]);
  });
  const face = edges[0].map(([x, y]) => [x, y]);
  for (const triangle of fill(face, cuts)) {
    for (const part of past ? split(triangle, past) : [triangle]) make.face(part.map((p) => [...p, lift(p)]), [0, 0, 1]);
  }
  const centre = [width / 2, height / 2, -seam];
  ring.forEach((_, i) => {
    const j = (i + 1) % ring.length;
    for (let k = 1; k <= steps; k++) {
      const corners = [edges[k - 1][i], edges[k - 1][j], edges[k][j], edges[k][i]];
      make.face(corners, minus(middleOf(corners), centre), onLedge(nick, corners));
    }
    const [a, b] = [edges[steps][i], edges[steps][j]];
    const name = Object.keys(WALLS).find((key) => WALLS[key].on(a, width, height) && WALLS[key].on(b, width, height));
    const { u } = WALLS[name] ?? {};
    const mine = name ? sideHoles.filter((hole) => hole.wall === name && rings(hole.path)[0].every((p) => p[0] > Math.min(a[u], b[u]) && p[0] < Math.max(a[u], b[u]))) : [];
    const under = name === "bottom" ? sockets.filter((socket) => Math.abs(socket.z + seam) < .01 && Math.abs(socket.x - (a[0] + b[0]) / 2) < Math.abs(a[0] - b[0]) / 2) : [];
    if (under.length) {
      const arcs = under.map((socket) => halfRing(socket, 1)), [from, to] = a[0] < b[0] ? [a, b] : [b, a];
      for (const part of fill([[from[0], from[2]], [to[0], to[2]], [to[0], -seam], ...arcs.flat(), [from[0], -seam]])) make.face(part.map(([x, z]) => [x, height, z]), [0, 1, 0], false, true);
      under.forEach((socket, k) => lineSocket(make, arcs[k], socket, () => height));
    } else if (mine.length) wall(make, name, [[a[u], a[2]], [b[u], b[2]], [b[u], -seam], [a[u], -seam]], mine, width, height);
    else {
      const corners = [a, b, [b[0], b[1], -seam], [a[0], a[1], -seam]];
      make.face(corners, [...minus(middleOf(corners), centre).slice(0, 2), 0], onLedge(nick, corners), true);
    }
  });
  cuts.forEach((cut, which) => {
    const middle = middleOf(cut.map((p) => [...p, 0]));
    cut.forEach((a, i) => {
      const b = cut[(i + 1) % cut.length];
      const corners = [[...a, lift(a)], [...b, lift(b)], [...b, lift(b) - THICK], [...a, lift(a) - THICK]];
      make.face(corners, [...minus(middle, middleOf(corners)).slice(0, 2), 0], holes[which].plain);
    });
  });
  return make.mesh();
}

// A smooth curve through the measured profile that never swings past it.
function depthOf(profile) {
  const pitch = profile.slice(1).map(([y, z], i) => (z - profile[i][1]) / (y - profile[i][0]));
  const slopes = profile.map((_, i) => {
    const a = pitch[i - 1] ?? pitch[i], b = pitch[i] ?? a;
    return a * b > 0 ? 2 * a * b / (a + b) : 0;
  });
  return (y) => {
    if (y >= profile.at(-1)[0]) return profile.at(-1)[1];
    const i = Math.max(1, profile.findIndex((point) => point[0] >= y));
    const [y0, z0] = profile[i - 1], [y1, z1] = profile[i];
    const span = y1 - y0, t = (y - y0) / span, rise = z1 - z0;
    const a = slopes[i - 1] * span, b = slopes[i] * span;
    return z0 + t * (a + t * (3 * rise - 2 * a - b + t * (a + b - 2 * rise)));
  };
}

// The back half of a case: walls from the parting line, rounded shoulders, and a back
// that follows `profile`, a list of [height, depth]. `slot` is the notch the cartridge
// drops into: its two sides, its foot, and how deep its floor is. `wells` are the holes
// the screws sit at the bottom of: {x, y, r, floor}, `floor` being how far behind the face they end. `door` is the opening for the battery door and the finger
// notch beside it, each {x: [from, to], y: [from, to]}. Below the height `foot` a rounded
// underside is flat from front to back.
// Also gives where the back is at any height, for what lies on it.
export function caseBack({ profile, ...how }) {
  const depth = depthOf(profile);
  return { depth, mesh: () => backMesh({ profile, depth, ...how }) };
}
function backMesh({ path, profile, depth, nick, seam, round, slot, sideHoles = [], sockets = [], foot, wells = [], door, width, height }) {
  const make = builder();
  const ring = rings(path)[0];
  const heights = new Set([slot.foot, ...ring.map(([, y]) => n(y)), ...(door ? [...door.y, ...door.notch.y, Math.min(door.y[0], door.notch.y[0]) - 6] : [])]);
  profile.slice(1).forEach(([y1, z1], i) => {
    const [y0, z0] = profile[i];
    const count = Math.abs(z1 - z0) < 1.5 ? 1 : 3;
    for (let k = 0; k <= count; k++) heights.add(n(y0 + (y1 - y0) * k / count));
  });
  // A curve made of short lines stops just above its real lowest point, and so does the back.
  const lowest = Math.max(...ring.map(([, y]) => y));
  const ys = [...heights].sort((a, b) => a - b).filter((y, i, all) => lowest - y > .3 && (!i || y - all[i - 1] > .3)).concat(lowest);
  const extent = (y) => {
    const hits = ring.flatMap((a, i) => {
      const b = ring[(i + 1) % ring.length];
      if (Math.abs(a[1] - y) < .01) return [a[0]];
      return (a[1] - y) * (b[1] - y) < 0 ? [a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])] : [];
    });
    return [Math.min(...hits), Math.max(...hits)];
  };
  // Down to a flat underside, the shoulder runs out as the outline curves away.
  const upright = (y, way) => {
    if (!foot || y > foot - .01) return foot ? 0 : 1;
    const mine = ring.map((a, i) => [a, ring[(i + 1) % ring.length]]).filter(([a, b]) => ((a[0] + b[0]) / 2 - width / 2) * way > 0 && Math.min(a[1], b[1]) < y + .01 && Math.max(a[1], b[1]) > y - .01);
    const slopes = mine.map(([a, b]) => Math.abs(b[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]));
    return slopes.reduce((sum, slope) => sum + slope, 0) / slopes.length;
  };
  const steps = 4;
  const rows = ys.map((y) => {
    const [l, r] = extent(y), z = depth(y), [left, right] = [-1, 1].map((way) => upright(y, way));
    const arc = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps * Math.PI / 2;
      return [round * (1 - Math.cos(t)), -(z - round + round * Math.sin(t))];
    });
    const within = (x) => Math.min(r - round, Math.max(l + round, x));
    // Two lines down the back on each side: what is cut out of it starts and stops on them.
    const low = door && y > Math.min(door.y[0], door.notch.y[0]) - 7;
    const inner = low ? door.notch.x : [slot.from, slot.to], wide = low ? door.x : [slot.from - 1, slot.to + 1];
    return [[l, y, -seam], ...arc.map(([x, at]) => [l + x * left, y, at]), ...[wide[0], inner[0], inner[1], wide[1]].map((x) => [within(x), y, -z]),
      ...arc.reverse().map(([x, at]) => [r - x * right, y, at]), [r, y, -seam]];
  });
  const notch = steps + 3, last = rows[0].length - 1;
  const centre = [width / 2, height / 2, -seam];
  // The straight part of each side is one wall, so that it can have holes.
  const straight = [[0, 0], [last, width]].map(([, x]) => rows.map((row, i) => i).filter((i) => Math.abs(rows[i][x ? last : 0][0] - x) < .01));
  // A panel with a well in it is made in one piece.
  const sunk = wells.map((well) => {
    const from = rows.findLastIndex((row) => row[0][1] <= well.y - well.r + .01), to = rows.findIndex((row) => row[0][1] >= well.y + well.r - .01);
    return { ...well, from, to, column: well.x < width / 2 ? notch - 2 : notch + 2 };
  });
  const footed = foot ? rows.findIndex((row) => row[0][1] > foot - .01) : rows.length - 1;
  const taken = (i, k) => i >= footed || sunk.some(({ from, to, column }) => i >= from && i < to && k === column);
  rows.slice(1).forEach((row, i) => {
    const above = rows[i];
    for (let k = 0; k < last; k++) {
      if (taken(i, k)) continue;
      const cut = door && [[door.notch, notch, notch], [door, notch - 1, notch + 1]].find(([gap, from, to]) => k >= from && k <= to
        && above[0][1] > gap.y[0] - .01 && row[0][1] < gap.y[1] + .01);
      if (cut) continue;
      if (k === notch && row[0][1] <= slot.foot + .01) continue;
      const whole = k === 0 ? straight[0] : k === last - 1 ? straight[1] : [];
      if (whole.includes(i) && whole.includes(i + 1)) continue;
      const corners = [above[k], above[k + 1], row[k + 1], row[k]];
      make.face(corners, minus(middleOf(corners), centre), onLedge(nick, corners));
    }
  });
  for (const [name, which, a, b] of [["left", straight[0], 0, 1], ["right", straight[1], last, last - 1]]) {
    // A nick at the parting line leaves more than one.
    const runs = which.reduce((all, i) => (all.at(-1)?.at(-1) === i - 1 ? all.at(-1).push(i) : all.push([i]), all), []);
    for (const run of runs.filter((one) => one.length > 1)) {
      const on = run.map((i) => rows[i]);
      const holes = sideHoles.filter((hole) => rings(hole.path)[0].every(([y]) => y > on[0][0][1] && y < on.at(-1)[0][1]));
      wall(make, name, [...on.map((row) => [row[a][1], row[a][2]]), ...on.map((row) => [row[b][1], row[b][2]]).reverse()], holes, width, height);
    }
  }
  for (const { x, y, r, floor: down, from, to, column } of sunk) {
    const band = rows.slice(from, to + 1), z = -depth(y), floor = -down;
    const round = rings(circle(x, y, r))[0];
    const edge = [...band.map((row) => row[column]), ...band.map((row) => row[column + 1]).reverse()].map(([u, v]) => [u, v]);
    for (const part of fill(edge, [round])) make.face(part.map((p) => [...p, z]), [0, 0, -1]);
    for (const part of fill(round)) make.face(part.map((p) => [...p, floor]), [0, 0, -1], true);
    round.forEach((a, i) => {
      const b = round[(i + 1) % round.length];
      make.face([[...a, z], [...b, z], [...b, floor], [...a, floor]], [2 * x - a[0] - b[0], 2 * y - a[1] - b[1], 0], true);
    });
  }
  // The walls of what is cut out for the battery door.
  if (door) {
    const lining = (a, b, out) => make.face([a, b, [b[0], b[1], b[2] + THICK], [a[0], a[1], a[2] + THICK]], out);
    const rowAt = (y) => rows.find((row) => Math.abs(row[0][1] - y) < .4);
    for (const [gap, from, to] of [[door.notch, notch, notch + 1], [door, notch - 1, notch + 2]]) {
      rows.slice(1).forEach((row, i) => {
        if (rows[i][0][1] < gap.y[0] - .01 || row[0][1] > gap.y[1] + .01) return;
        lining(rows[i][from], row[from], [1, 0, 0]);
        lining(rows[i][to], row[to], [-1, 0, 0]);
      });
      const other = gap === door ? door.notch : door;
      for (const [y, way] of [[gap.y[0], 1], [gap.y[1], -1]]) {
        const row = rowAt(y);
        for (let k = from; k < to; k++) if (!(k === notch && other.y.some((edge) => Math.abs(edge - y) < .01))) lining(row[k], row[k + 1], [0, way, 0]);
      }
    }
  }
  // The top, with the notch cut out of it.
  const top = rows[0].slice(0, notch + 1).concat([[slot.from, 0, -slot.floor], [slot.to, 0, -slot.floor]], rows[0].slice(notch + 1));
  const lid = top.map(([x, , z]) => [x, z]);
  if (sideHoles.some((hole) => hole.wall === "top")) wall(make, "top", lid, sideHoles, width, height);
  else for (const part of fill(lid)) make.face(part.map(([x, z]) => [x, 0, z]), [0, -1, 0]);
  // Below `foot`, or at the very bottom, the underside runs straight back from the parting
  // line to a flat back. It is made in bands, those that share a socket in one piece.
  const heel = rows[footed], rise = heel[0][1], deep = depth(rise);
  const line = [heel[0], ...ring.filter(([, y]) => y > rise + .01).sort(([a], [b]) => a - b), heel[last]].map(([x, y]) => [x, y]);
  const [near, far] = [heel[steps + 1][0], heel[last - steps - 1][0]];
  // The case above has a point wherever the battery door starts or ends, and so must this, or neither edge is the other's.
  const between = heel.slice(steps + 2, last - steps - 1);
  const corner = (x, z) => z < -seam - .01 && (x < near + .01 || x > far - .01);
  const under = (x, z) => {
    if (corner(x, z)) return rise;
    const i = Math.min(line.length - 1, Math.max(1, line.findIndex(([at]) => at >= x - .001)));
    return line[i - 1][1] + (line[i][1] - line[i - 1][1]) * (x - line[i - 1][0]) / (line[i][0] - line[i - 1][0]);
  };
  const joints = line.map((_, i) => i).filter((i) => !sockets.some(({ x, r }) => Math.abs(line[i][0] - x) < r + .5));
  joints.slice(1).forEach((to, i) => {
    const from = joints[i], [low, high] = [line[from][0], line[to][0]];
    const mine = sockets.filter(({ x }) => x > low && x < high), split = mine.filter(({ z }) => Math.abs(z + seam) < .01), whole = mine.filter((socket) => !split.includes(socket));
    const arcs = split.map((socket) => halfRing(socket, -1));
    const front = [...line.slice(from, to + 1).map(([x]) => [x, -seam]), ...arcs.flat()].sort(([a], [b]) => b - a);
    const back = [...(from ? [] : heel.slice(1, steps + 2)), ...line.slice(from, to + 1).filter(([x]) => !corner(x, -deep)).map(([x, y]) => [x, y, -deep]), ...(line.length > 2 ? [] : between), ...(to < line.length - 1 ? [] : heel.slice(-steps - 2, -1))].map(([x, , z]) => [x, z]);
    for (const part of fill([...back, ...front], whole.map(socketRing))) make.face(part.map(([x, z]) => [x, under(x, z), z]), [0, 1, 0], mine.length > 0 && "level");
    split.forEach((socket, k) => lineSocket(make, arcs[k], socket, under));
    whole.forEach((socket) => lineSocket(make, socketRing(socket), socket, under, true));
  });
  if (line.length > 2) {
    const flat = [[near, rise], ...line.filter(([x]) => !corner(x, -deep)), [far, rise], ...between.toReversed()];
    for (const part of fill(flat)) make.face(part.map(([x, y]) => [x, y, -deep]), [0, 0, -1]);
  }
  // The notch: two sides, its foot and its floor.
  rows.slice(1).forEach((row, i) => {
    if (row[0][1] > slot.foot + .01) return;
    for (const [k, way] of [[notch, 1], [notch + 1, -1]]) {
      const [a, b] = [rows[i][k], row[k]];
      make.face([a, b, [b[0], b[1], -slot.floor], [a[0], a[1], -slot.floor]], [way, 0, 0]);
    }
  });
  const z = -depth(slot.foot);
  make.face([[slot.from, slot.foot, z], [slot.to, slot.foot, z], [slot.to, slot.foot, -slot.floor], [slot.from, slot.foot, -slot.floor]], [0, -1, 0]);
  // A floor in front of the parting line belongs to a part of its own.
  if (slot.floor > seam) make.face([[slot.from, 0, -slot.floor], [slot.to, 0, -slot.floor], [slot.to, slot.foot, -slot.floor], [slot.from, slot.foot, -slot.floor]], [0, 0, -1]);
  return make.mesh();
}

// Which way each view of the case looks: `u` and `v` lie on that side and `w` comes out
// of it. On the sides `v` is z, so a depth of 40 is -40.
export const facing = {
  front: (u, v, w) => [u, v, w],
  top: (u, v, w) => [u, -w, v],
  bottom: (height) => (u, v, w) => [u, height + w, v],
  left: (u, v, w) => [-w, u, v],
  right: (width) => (u, v, w) => [width + w, u, v],
};
// One or more blocks as one part, each an outline drawn on one side of the case and
// carried from `w[0]` out to `w[1]`.
export function blocks(view, list) {
  const make = builder();
  const [zero, out] = [view(0, 0, 0), view(0, 0, 1)], away = minus(out, zero);
  for (const { path, holes = [], w: [low, high] } of list) {
    const outline = rings(path)[0], cuts = holes.map((hole) => rings(hole)[0]);
    for (const part of fill(outline, cuts)) {
      make.face(part.map(([u, v]) => view(u, v, high)), away);
      make.face(part.map(([u, v]) => view(u, v, low)), away.map((value) => -value));
    }
    [outline, ...cuts].forEach((ring, hole) => {
      const way = Math.sign(area(ring)) * (hole ? -1 : 1);
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length];
        const side = minus(view(way * (b[1] - a[1]), way * (a[0] - b[0]), 0), zero);
        make.face([view(...a, low), view(...b, low), view(...b, high), view(...a, high)], side);
      });
    });
  }
  return make.mesh();
}

// A panel that follows the back: `x` and `y` are its edges, and it runs from `inner` to
// `outer` units out from the surface. `cut` takes {x, y} out of its edge.
export function panel(depth, { x, y, inner, outer, cut }) {
  const make = builder();
  const steps = (from, to) => {
    const count = Math.max(1, Math.round((to - from) / 9));
    return Array.from({ length: count }, (_, i) => from + (to - from) * i / count);
  };
  const xs = cut ? [x[0], ...cut.x, x[1]] : x;
  const stops = [...new Set([y[0], ...(cut?.y ?? []), y[1]])].sort((a, b) => a - b);
  const ys = [...stops.slice(1).flatMap((to, i) => steps(stops[i], to)), y[1]];
  const there = (i, j) => i >= 0 && i < xs.length - 1 && j >= 0 && j < ys.length - 1 && !(cut && i === 1 && ys[j] > cut.y[0] - .01 && ys[j] < cut.y[1] - .01);
  const at = (i, j, out) => [xs[i], ys[j], -depth(ys[j]) - out];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
    if (!there(i, j)) continue;
    const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    make.face(corners.map(([a, b]) => at(a, b, outer)), [0, 0, -1]);
    make.face(corners.map(([a, b]) => at(a, b, inner)), [0, 0, 1]);
    [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([di, dj], side) => {
      if (there(i + di, j + dj)) return;
      const [a, b] = [corners[side], corners[(side + 1) % 4]];
      make.face([at(...a, outer), at(...b, outer), at(...b, inner), at(...a, inner)], [di, dj, 0]);
    });
  }
  return make.mesh();
}

// One outline carried through a list of steps [z, x, y], back to front, so that it can
// lean. Its ends are filled in. What is `plain` only has ink while the part is loose.
export function carried(list) {
  const make = builder();
  for (const { path, steps, plain } of list) {
    const ring = rings(path)[0], way = Math.sign(area(ring));
    const at = ([z, dx = 0, dy = 0], [x, y]) => [x + dx, y + dy, z];
    for (const part of fill(ring)) {
      make.face(part.map((p) => at(steps.at(-1), p)), [0, 0, 1], plain);
      make.face(part.map((p) => at(steps[0], p)), [0, 0, -1], plain);
    }
    for (let k = 1; k < steps.length; k++) ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      make.face([at(steps[k - 1], a), at(steps[k - 1], b), at(steps[k], b), at(steps[k], a)], [way * (b[1] - a[1]), way * (a[0] - b[0]), 0], plain);
    });
  }
  return { ...make.mesh(), loose: true };
}

export { polygon, turned };
