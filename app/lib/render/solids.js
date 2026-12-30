import { SHOULDER } from "./camera";
import { facing, fill, inset, loopsOf } from "./outline";

// Every solid is a list of triangles: nine numbers for the corners and nine for the
// way each corner faces. The ink is worked out from the triangles, so all shapes share it.
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crossed = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

function builder() {
  const points = [], normals = [], plain = new Set(), level = new Set(), lip = new Set(), bare = new Set();
  // Corners are put in order by the way they face, so callers needn't mind the winding.
  function triangle(a, b, c, na, nb, nc) {
    const flat = crossed(minus(b, a), minus(c, a));
    if (Math.hypot(flat[0], flat[1], flat[2]) < 1e-7) return;
    if (!na) na = nb = nc = unit(flat);
    else if (dot(flat, na) + dot(flat, nb) + dot(flat, nc) < 0) [b, c, nb, nc] = [c, b, nc, nb];
    points.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    normals.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
  }
  return {
    points, normals, plain, level, lip, bare, triangle,
    quad(a, b, c, d, na, nb, nc, nd) {
      triangle(a, b, c, na, nb, nc);
      triangle(a, c, d, na, nc, nd);
    },
  };
}

const QUARTER = 5;
// A quarter round of radius r, as steps of [inwards, along, how far the face has turned].
const quarter = (r) => Array.from({ length: QUARTER + 1 }, (_, i) => {
  const angle = i / QUARTER * Math.PI / 2;
  return [r * (1 - Math.cos(angle)), r * (1 - Math.sin(angle)), angle];
});

// A `pocket` is a hollow in one face, down to its floor.
function plate({ path, z: [back, front], holes = [], round = 0, dish = 0, pocket }) {
  const out = builder();
  const [frontRound, backRound] = [round, 0].flat();
  const [first] = loopsOf(path);
  // A hole can be a path, or { path, plain } for one with no ink round it.
  const inner = [...loopsOf(path).slice(1).map((loop) => [loop, false]), ...holes.flatMap((hole) => loopsOf(hole.path ?? hole).map((loop) => [loop, hole.plain]))];
  const outer = facing(first, false);
  const cut = inner.map(([loop]) => facing(loop, true));
  const wall = [
    ...(backRound ? quarter(backRound).reverse().map(([by, along, angle]) => [by, back + along, -angle]) : [[0, back, 0]]),
    ...(frontRound ? quarter(frontRound).map(([by, along, angle]) => [by, front - along, angle]) : [[0, front, 0]]),
  ];
  function walls(loop, steps) {
    for (let s = 1; s < steps.length; s++) {
      const [lower, upper] = [steps[s - 1], steps[s]];
      if (upper[1] - lower[1] < 1e-6) continue;
      const [a, b] = [inset(loop, lower[0]), inset(loop, upper[0])];
      const way = (n, angle) => [n[0] * Math.cos(angle), n[1] * Math.cos(angle), Math.sin(angle)];
      loop.forEach((p, i) => {
        const j = (i + 1) % loop.length, q = loop[j];
        out.quad([a[i].x, a[i].y, lower[1]], [a[j].x, a[j].y, lower[1]], [b[j].x, b[j].y, upper[1]], [b[i].x, b[i].y, upper[1]],
          way(p.after, lower[2]), way(q.before, lower[2]), way(q.before, upper[2]), way(p.after, upper[2]));
      });
    }
  }
  walls(outer, wall);
  cut.forEach((loop, i) => {
    const from = out.points.length / 9;
    walls(loop, [[0, back, 0], [0, front, 0]]);
    if (inner[i][1]) for (let t = from; t < out.points.length / 9; t++) out.plain.add(t);
  });
  const hollow = pocket && facing(loopsOf(pocket.path)[0], true);
  if (pocket) walls(hollow, pocket.face === "back" ? [[0, back, 0], [0, pocket.floor, 0]] : [[0, pocket.floor, 0], [0, front, 0]]);
  function cap(loop, z, way, bowl, gaps = cut) {
    if (!bowl) {
      const n = [0, 0, way];
      for (const [a, b, c] of fillOf(loop, gaps)) out.triangle([a.x, a.y, z], [b.x, b.y, z], [c.x, c.y, z], n, n, n);
      return;
    }
    // Hollowed or domed: rings that close on the middle.
    const cx = (Math.min(...loop.map((p) => p.x)) + Math.max(...loop.map((p) => p.x))) / 2;
    const cy = (Math.min(...loop.map((p) => p.y)) + Math.max(...loop.map((p) => p.y))) / 2;
    const at = (p, k) => [cx + (p.x - cx) * k, cy + (p.y - cy) * k, z - bowl * (1 - k * k)];
    const lean = (p, k) => {
      const reach = Math.hypot(p.x - cx, p.y - cy) || 1;
      const slope = 2 * k * bowl / reach;
      return unit([-slope * (p.x - cx) / reach, -slope * (p.y - cy) / reach, way]);
    };
    const rings = [1, 0.8, 0.6, 0.4, 0.2, 0];
    for (let r = 1; r < rings.length; r++) loop.forEach((p, i) => {
      const q = loop[(i + 1) % loop.length], [k, l] = [rings[r - 1], rings[r]];
      out.quad(at(p, k), at(q, k), at(q, l), at(p, l), lean(p, k), lean(q, k), lean(q, l), lean(p, l));
    });
  }
  // Straight walls have the same shape at both ends.
  const filled = new Map();
  const fillOf = (loop, gaps) => {
    const known = filled.get(loop);
    if (known?.gaps === gaps) return known.triangles;
    const triangles = fill(loop, gaps);
    filled.set(loop, { gaps, triangles });
    return triangles;
  };
  const rim = (face) => pocket?.face === face ? [...cut, hollow] : cut;
  cap(inset(outer, backRound), back, -1, 0, rim("back"));
  cap(inset(outer, frontRound), front, 1, dish, rim("front"));
  if (pocket) cap(facing(hollow, false), pocket.floor, pocket.face === "back" ? -1 : 1, 0);
  return out;
}

const TURN = { x: ([u, v, w]) => [w, u, v], y: ([u, v, w]) => [v, w, u], z: (p) => p };

function lathe({ profile, axis = "z", notches = 0, smooth = false }) {
  const out = builder();
  const widest = Math.max(...profile.map(([radius]) => radius));
  const count = notches ? notches * 4 : Math.max(12, Math.ceil(Math.PI / Math.acos(1 - Math.min(0.3, 0.05 / Math.max(widest, 0.2)))));
  const swing = TURN[axis];
  const slopes = profile.slice(1).map(([r, z], i) => {
    const [r0, z0] = profile[i];
    return unit([z - z0, r0 - r, 0]);
  });
  const joined = (i, own) => {
    const [a, b] = [slopes[i - 1] ?? own, slopes[i] ?? own];
    return smooth || dot(a, b) > 0.9 ? unit([a[0] + b[0], a[1] + b[1], 0]) : own;
  };
  // Four steps to a notch: two along the tooth, two down in the gap.
  const depth = (i) => notches && i % 4 > 1 ? 0.95 : 1;
  const at = ([r, z], i) => {
    const angle = i / count * Math.PI * 2, reach = r === widest ? r * depth(i % count) : r;
    return swing([Math.cos(angle) * reach, Math.sin(angle) * reach, z]);
  };
  const way = ([nr, nz], i) => {
    const angle = i / count * Math.PI * 2;
    return swing([Math.cos(angle) * nr, Math.sin(angle) * nr, nz]);
  };
  const middle = (z, n, ring) => {
    if (ring[0] < 1e-6) return;
    const normal = swing([0, 0, n]);
    for (let i = 0; i < count; i++) out.triangle(swing([0, 0, z]), at(ring, i), at(ring, i + 1), normal, normal, normal);
  };
  slopes.forEach((own, s) => {
    const [a, b] = [profile[s], profile[s + 1]];
    const [na, nb] = [joined(s, own), joined(s + 1, own)];
    for (let i = 0; i < count; i++) {
      const toothed = notches && (a[0] === widest || b[0] === widest);
      const ways = toothed ? [] : [way(na, i), way(na, i + 1), way(nb, i + 1), way(nb, i)];
      // A tooth is flat on each side, so it takes its own way from its corners.
      if (toothed) {
        const mid = way(own, i + 0.5);
        const [p, q, r, t] = [at(a, i), at(a, i + 1), at(b, i + 1), at(b, i)];
        let flat = unit(crossed(minus(q, p), minus(r, p)));
        if (dot(flat, mid) < 0) flat = flat.map((n) => -n);
        out.quad(p, q, r, t, flat, flat, flat, flat);
      } else out.quad(at(a, i), at(a, i + 1), at(b, i + 1), at(b, i), ...ways);
    }
  });
  middle(profile[0][1], -1, profile[0]);
  middle(profile.at(-1)[1], 1, profile.at(-1));
  return out;
}

function sweep({ points, radius, width, thick }) {
  const out = builder();
  const section = radius
    ? Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * radius, Math.sin(i * Math.PI / 4) * radius])
    : [[-width / 2, -thick / 2], [width / 2, -thick / 2], [width / 2, thick / 2], [-width / 2, thick / 2]];
  let side = null;
  const rings = points.map((p, i) => {
    const along = unit(minus(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]));
    // Carry the last ring's sideways on, so a wire never twists. A ribbon starts level.
    side ??= Math.abs(along[2]) < 0.9 || !radius ? unit(crossed(along, Math.abs(along[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0])) : [1, 0, 0];
    side = unit(minus(side, along.map((n) => n * dot(side, along))));
    const up = crossed(side, along);
    return section.map(([u, v]) => {
      const reach = side.map((n, k) => n * u + up[k] * v);
      return { p: p.map((n, k) => n + reach[k]), n: unit(reach) };
    });
  });
  for (let i = 1; i < rings.length; i++) section.forEach((_, j) => {
    const k = (j + 1) % section.length;
    const [a, b, c, d] = [rings[i - 1][j], rings[i - 1][k], rings[i][k], rings[i][j]];
    if (radius) out.quad(a.p, b.p, c.p, d.p, a.n, b.n, c.n, d.n);
    else {
      const flat = unit([a, b, c, d].reduce((sum, { n }) => sum.map((v, m) => v + n[m]), [0, 0, 0]));
      out.quad(a.p, b.p, c.p, d.p, flat, flat, flat, flat);
    }
  });
  for (const [ring, from] of [[rings[0], rings[1]], [rings.at(-1), rings.at(-2)]]) {
    const n = unit(minus(ring[0].p, from[0].p));
    for (let i = 2; i < ring.length; i++) out.triangle(ring[0].p, ring[i - 1].p, ring[i].p, n, n, n);
  }
  return out;
}

// Faces are lists of points, wound clockwise as seen from outside. `ways` gives each
// point its own facing where the surface is curved. The faces numbered in `plain` get no
// ink along any of their edges, and those in `level` none where they meet each other.
// Those in `bare` take it off whatever they touch, too.
// Those in `lip` are the walls of a case, which keep theirs.
function mesh({ points, faces, ways, plain = [], level = [], lip = [], bare = [], loose = false }) {
  const out = Object.assign(builder(), { loose });
  const marks = [[plain, out.plain], [level, out.level], [lip, out.lip], [bare, out.bare]].filter(([list]) => list.length).map(([list, own]) => [new Set(list), own]);
  faces.forEach((face, number) => {
    const from = out.points.length / 9;
    for (let i = 2; i < face.length; i++) {
      const [a, b, c] = [face[0], face[i - 1], face[i]];
      out.triangle(points[a], points[b], points[c], ways?.[a], ways?.[b], ways?.[c]);
    }
    for (const [marked, list] of marks) if (marked.has(number)) for (let t = from; t < out.points.length / 9; t++) list.add(t);
  });
  return out;
}

const SHAPES = { plate, lathe, sweep, mesh };

// Which walls look down at all.
const UNDER = 0.02;

// Where two triangles meet, with the way each one faces. An edge is drawn when only one
// of them is towards the player, or where the surface breaks and creases are wanted. Its
// last number says which: 1 for a crease, 3 for the end of a groove, -1 for where the two
// halves of a case meet or a socket opens in its underside, -6 for what only shows on a loose
// part, and 0 for the rest.
function edgesOf({ points, normals, plain, level, lip, bare, loose }) {
  const known = new Map(), columns = new Map(), out = [], steps = [];
  // Corners are the same one if they are within a 500th of a unit.
  let count = 0;
  const id = (i) => {
    const key = Math.round(points[i] * 500) * 2 ** 24 + Math.round(points[i + 1] * 500), z = Math.round(points[i + 2] * 500);
    let column = columns.get(key);
    if (!column) columns.set(key, column = new Map());
    let name = column.get(z);
    if (name === undefined) column.set(z, name = count++);
    return name;
  };
  const take = (list, i) => [list[i], list[i + 1], list[i + 2]];
  for (let t = 0; t < points.length; t += 9) {
    const corners = [t, t + 3, t + 6];
    const flat = unit(crossed(minus(take(points, t + 3), take(points, t)), minus(take(points, t + 6), take(points, t))));
    const names = corners.map(id), face = t / 9;
    const marks = { plain: plain.has(face), level: level.has(face), lip: lip.has(face), bare: bare.has(face) };
    for (let e = 0; e < 3; e++) {
      const f = (e + 1) % 3;
      if (names[e] === names[f]) continue;
      const forward = names[e] < names[f];
      const [p, q] = forward ? [corners[e], corners[f]] : [corners[f], corners[e]];
      const key = Math.min(names[e], names[f]) * 1e6 + Math.max(names[e], names[f]);
      const mine = { a: take(points, p), b: take(points, q), flat, na: take(normals, p), nb: take(normals, q), ...marks };
      const other = known.get(key);
      if (!other) {
        known.set(key, mine);
        continue;
      }
      known.delete(key);
      if (mine.bare || other.bare) {
        if (mine.a[2] === mine.b[2]) steps.push(mine);
        continue;
      }
      if ((mine.plain || other.plain) && !mine.lip && !other.lip) {
        if (loose && dot(other.flat, flat) < 0.99999) out.push(...mine.a, ...mine.b, ...other.flat, ...flat, -6);
        continue;
      }
      const wall = mine.lip ? mine : other;
      const isLevel = mine.level && other.level;
      if ((mine.lip && other.lip || isLevel && wall.lip) && Math.max(flat[1], other.flat[1]) > .9 && dot(other.flat, flat) < .8) {
        out.push(...mine.a, ...mine.b, ...other.flat, ...flat, -1);
        continue;
      }
      if (mine.lip !== other.lip && (wall.level || wall.flat[1] > UNDER)) {
        out.push(...mine.a, ...mine.b, ...other.flat, ...flat, wall.level ? 3 : 0);
        continue;
      }
      if (dot(other.flat, flat) > 0.99999 || isLevel) continue;
      const sharp = dot(other.na, mine.na) < 0.8 && dot(other.nb, mine.nb) < 0.8;
      out.push(...mine.a, ...mine.b, ...other.flat, ...flat, sharp ? 1 : 0);
    }
  }
  // An edge with nothing on its other side always shows.
  for (const { a, b, flat, plain: unlined, bare: ledge, level: groove, lip: wall } of known.values()) {
    if (ledge) steps.push({ a, b });
    else if (!unlined) out.push(...a, ...b, ...flat, ...flat.map((n) => -n), (wall && groove) || (lip.size && flat[1] > UNDER) ? -1 : 0);
  }
  // The short side of a nick shows whenever the outline it joins does. Square on, only the
  // front of a nick has ink: the camera sees a little of its upper side, right to the back.
  const met = (p, i) => Math.abs(p[0] - out[i]) < .01 && Math.hypot(p[0] - out[i], p[1] - out[i + 1], p[2] - out[i + 2]) < .01;
  for (let end = out.length, k = 0; k < steps.length; k++) {
    const { a, b } = steps[k], behind = a[2] < -SHOULDER;
    let joined = false;
    for (let i = 0; i < end; i += EDGE_SIZE) {
      const kind = out[i + 12];
      if ((kind !== 0 && kind !== 1 && kind !== -2) || !(met(a, i) || met(b, i) || met(a, i + 3) || met(b, i + 3))) continue;
      if (!joined) out.push(...a, ...b, ...out.slice(i + 6, i + 12), behind ? -4 : 4);
      joined = true;
      if (behind && !out[i + 12]) out[i + 12] = -2;
    }
  }
  return out;
}
export const EDGE_SIZE = 13;

// Makes `part` solid when something first asks, and shares it with every other by its name.
const shapes = new Map();
export function solidOnce(part, name) {
  Object.defineProperty(part, "solid", { get() {
    if (!shapes.has(name)) shapes.set(name, solidOf(part));
    return shapes.get(name);
  } });
  return part;
}

export function solidOf(part) {
  const kind = Object.keys(SHAPES).find((name) => part[name]);
  if (!kind) throw new Error(`Part ${part.id} has no shape`);
  // A shape that takes a while to work out comes as a function.
  const shape = part[kind], solid = SHAPES[kind](typeof shape === "function" ? shape() : shape);
  return {
    points: new Float32Array(solid.points), normals: new Float32Array(solid.normals),
    edges: new Float32Array(part.ink === false ? [] : edgesOf(solid)),
  };
}
