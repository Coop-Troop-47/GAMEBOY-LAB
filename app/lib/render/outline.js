// SVG paths as closed loops of points. Every point has the way the edge faces just
// before and just after it, so a curve shades smoothly and a corner stays a corner.
const ROUND = 0.04;

const outward = (dx, dy) => {
  const length = Math.hypot(dx, dy) || 1;
  return [dy / length, -dx / length];
};

function tracer() {
  const loops = [];
  let loop = null, x = 0, y = 0;
  // `ways` are the tangents at both ends of a piece of curve. A straight run has one.
  function to(nx, ny, from, before = from) {
    if (Math.hypot(nx - x, ny - y) < 1e-3) return;
    from ??= [nx - x, ny - y];
    before ??= from;
    loop.at(-1).after = outward(...from);
    loop.push({ x: nx, y: ny, before: outward(...before) });
    [x, y] = [nx, ny];
  }
  function curve(at, slope, count) {
    for (let i = 1; i <= count; i++) to(...at(i / count), slope((i - 1) / count), slope(i / count));
  }
  return {
    loops,
    get at() { return [x, y]; },
    move(nx, ny) {
      [x, y] = [nx, ny];
      loop = [{ x, y }];
      loops.push(loop);
    },
    to,
    close() {
      const [first] = loop;
      to(first.x, first.y);
      const last = loop.pop();
      if (loop.length) loop[0].before = last.before;
      [x, y] = [first.x, first.y];
    },
    bezier(points) {
      const all = [[x, y], ...points];
      const mix = (list, t) => {
        while (list.length > 1) list = list.slice(1).map((p, i) => [0, 1].map((k) => list[i][k] + (p[k] - list[i][k]) * t));
        return list[0];
      };
      const legs = all.slice(1).map((p, i) => [p[0] - all[i][0], p[1] - all[i][1]]);
      const bend = Math.max(...legs.slice(1).map((leg, i) => Math.hypot(leg[0] - legs[i][0], leg[1] - legs[i][1])));
      const count = Math.max(1, Math.ceil(Math.sqrt(bend * (points.length === 3 ? 0.75 : 0.25) / ROUND)));
      curve((t) => mix(all, t), (t) => {
        const way = mix(legs, t);
        return Math.hypot(...way) > 1e-6 ? way : mix(legs, t < 0.5 ? 0.01 : 0.99);
      }, count);
    },
    arc(rx, ry, turn, large, sweep, nx, ny) {
      if (!rx || !ry) return to(nx, ny);
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const local = (px, py) => [(px * cos + py * sin) / rx, (py * cos - px * sin) / ry];
      const [ax, ay] = local(x, y), [bx, by] = local(nx, ny);
      const half = Math.hypot(bx - ax, by - ay) / 2;
      if (half < 1e-6) return undefined;
      const grow = Math.max(1, half);
      const rise = Math.sqrt(Math.max(0, 1 - (half / grow) ** 2)) * grow / half / 2 * (large === sweep ? -1 : 1);
      const cx = (ax + bx) / 2 - (by - ay) * rise, cy = (ay + by) / 2 + (bx - ax) * rise;
      const start = Math.atan2(ay - cy, ax - cx);
      let span = Math.atan2(by - cy, bx - cx) - start;
      if (sweep && span < 0) span += 2 * Math.PI;
      if (!sweep && span > 0) span -= 2 * Math.PI;
      const world = (u, v) => [u * rx * cos - v * ry * sin, u * rx * sin + v * ry * cos];
      const count = Math.max(1, Math.ceil(Math.abs(span) / (2 * Math.acos(1 - Math.min(0.5, ROUND / Math.max(rx, ry) / grow)))));
      const angle = (t) => start + span * t;
      const hand = Math.sign(span);
      return curve((t) => t === 1 ? [nx, ny] : world(cx + Math.cos(angle(t)) * grow, cy + Math.sin(angle(t)) * grow),
        (t) => world(-Math.sin(angle(t)) * hand, Math.cos(angle(t)) * hand), count);
    },
  };
}

const COUNTS = { M: 2, L: 2, H: 1, V: 1, A: 7, Q: 4, C: 6, Z: 0 };

export function loopsOf(path) {
  const pen = tracer();
  for (const [, letter, text] of path.matchAll(/([MLHVAQCZ])([^MLHVAQCZ]*)/gi)) {
    let kind = letter.toUpperCase();
    // An arc's two flags may run straight on into the next number.
    const values = kind === "A"
      ? [...text.matchAll(/([-\d.e]+)[\s,]+([-\d.e]+)[\s,]+([-\d.e]+)[\s,]+([01])[\s,]*([01])[\s,]*(-?[\d.]+)[\s,]*(-?[\d.]+)/g)].flatMap((m) => m.slice(1).map(Number))
      : (text.match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? []).map(Number);
    if (kind === "Z") pen.close();
    for (let i = 0; i + COUNTS[kind] <= values.length && COUNTS[kind]; i += COUNTS[letter.toUpperCase()]) {
      const n = values.slice(i, i + COUNTS[kind]);
      const [ox, oy] = letter === kind ? [0, 0] : pen.at;
      if (kind === "M") {
        pen.move(n[0] + ox, n[1] + oy);
        // Any more pairs are lines.
        kind = "L";
      } else if (kind === "L") pen.to(n[0] + ox, n[1] + oy);
      else if (kind === "H") pen.to(n[0] + ox, pen.at[1]);
      else if (kind === "V") pen.to(pen.at[0], n[0] + oy);
      else if (kind === "A") pen.arc(n[0], n[1], n[2] * Math.PI / 180, n[3], n[4], n[5] + ox, n[6] + oy);
      else pen.bezier(n.reduce((all, v, k) => (k % 2 ? all.at(-1).push(v + oy) : all.push([v + ox]), all), []));
    }
  }
  for (const loop of pen.loops) if (!loop[0].before) throw new Error(`An outline has to be closed: ${path.slice(0, 60)}`);
  return pen.loops;
}

const areaOf = (loop) => loop.reduce((sum, p, i) => {
  const q = loop[(i + 1) % loop.length];
  return sum + p.x * q.y - q.x * p.y;
}, 0) / 2;

const flip = (n) => [-n[0], -n[1]];
// Clockwise on the page for an outer edge, the other way for a hole, so that every
// edge faces out of the solid.
export function facing(loop, hole) {
  if ((areaOf(loop) > 0) !== hole) return loop;
  return loop.map((p) => ({ x: p.x, y: p.y, before: flip(p.after), after: flip(p.before) })).reverse();
}

// The loop moved in from its edges by `by`, with square corners kept square. A curve
// too tight to follow closes up into the corner its two neighbours make.
export function inset(loop, by) {
  if (!by) return loop;
  const moved = loop.map((p) => {
    const [a, b] = [p.before, p.after];
    const grow = by / Math.max(0.2, 1 + a[0] * b[0] + a[1] * b[1]);
    return { ...p, x: p.x - (a[0] + b[0]) * grow, y: p.y - (a[1] + b[1]) * grow };
  });
  const count = loop.length;
  const step = (list, i) => [list[(i + 1) % count].x - list[i].x, list[(i + 1) % count].y - list[i].y];
  const good = loop.map((_, i) => {
    const [a, b] = [step(loop, i), step(moved, i)];
    return a[0] * b[0] + a[1] * b[1] > 0;
  });
  const first = good.findIndex((ok, i) => ok && !good[(i + 1) % count]);
  if (first < 0) return moved;
  for (let k = 0; k < count;) {
    const i = (first + k) % count;
    let gap = 1;
    while (!good[(i + gap) % count] && gap < count) gap++;
    if (gap > 1) {
      const j = (i + gap) % count;
      const [p, u, q, v] = [moved[i], step(loop, i), moved[j], step(loop, j)];
      const lean = u[0] * v[1] - u[1] * v[0];
      const t = Math.abs(lean) > 1e-6 ? ((q.x - p.x) * v[1] - (q.y - p.y) * v[0]) / lean : 0.5;
      const meet = { x: p.x + u[0] * t, y: p.y + u[1] * t };
      for (let m = 1; m <= gap; m++) Object.assign(moved[(i + m) % count], meet);
    }
    k += gap;
  }
  return moved;
}

const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const same = (a, b) => a.x === b.x && a.y === b.y;
const within = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;

// Joins each hole to the outside with a cut, so that one loop goes round everything.
function bridged(outer, holes) {
  let ring = [...outer];
  const rightmost = (hole) => hole.reduce((best, p, i) => p.x > hole[best].x ? i : best, 0);
  const waiting = holes.map((hole) => ({ hole, at: rightmost(hole) })).sort((a, b) => b.hole[b.at].x - a.hole[a.at].x);
  for (const { hole, at } of waiting) {
    const p = hole[at];
    // The nearest edge straight to the right, then the end of it nothing hides.
    let reach = Infinity, edge = -1;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      if (a.y > p.y || b.y < p.y || a.y === b.y) continue;
      const x = a.x + (p.y - a.y) / (b.y - a.y) * (b.x - a.x);
      if (x >= p.x && x < reach) [reach, edge] = [x, i];
    }
    if (edge < 0) continue;
    const a = ring[edge], b = ring[(edge + 1) % ring.length];
    let best = a.x > b.x ? edge : (edge + 1) % ring.length;
    const hit = { x: reach, y: p.y }, end = ring[best];
    const [t1, t2, t3] = cross(p, hit, end) >= 0 ? [p, hit, end] : [p, end, hit];
    let slope = Infinity;
    ring.forEach((q, i) => {
      if (q.x < p.x || same(q, end) || !within(q, t1, t2, t3)) return;
      const before = ring[(i + ring.length - 1) % ring.length], after = ring[(i + 1) % ring.length];
      if (cross(before, q, after) > 0) return;
      const lean = Math.abs(q.y - p.y) / (q.x - p.x || 1e-9);
      if (lean < slope) [slope, best] = [lean, i];
    });
    ring = [...ring.slice(0, best + 1), ...hole.slice(at), ...hole.slice(0, at + 1), ...ring.slice(best)];
  }
  return ring;
}

// Triangles that fill a loop, less its holes, by cutting off one corner at a time.
export function fill(outer, holes = []) {
  const ring = bridged(outer, holes);
  const out = [];
  const next = ring.map((_, i) => (i + 1) % ring.length), back = ring.map((_, i) => (i + ring.length - 1) % ring.length);
  let left = ring.length, i = 0, idle = 0;
  while (left > 3 && idle <= left) {
    const a = ring[back[i]], b = ring[i], c = ring[next[i]];
    const turn = cross(a, b, c);
    let ear = turn > 1e-9;
    for (let j = next[next[i]]; ear && j !== back[i]; j = next[j]) {
      const q = ring[j];
      if (!same(q, a) && !same(q, b) && !same(q, c) && within(q, a, b, c)) ear = false;
    }
    if (ear || Math.abs(turn) <= 1e-9) {
      if (ear) out.push([a, b, c]);
      [next[back[i]], back[next[i]]] = [next[i], back[i]];
      left--;
      idle = 0;
      i = next[next[i]];
    } else {
      i = next[i];
      idle++;
    }
  }
  if (left === 3) out.push([ring[back[i]], ring[i], ring[next[i]]]);
  return whole(out, ring);
}

// A corner lying part way along another triangle's edge leaves a crack a pixel wide
// between them, so that triangle is split there.
function whole(triangles, corners) {
  const out = [];
  while (triangles.length) {
    const corner = triangles.pop();
    const split = [0, 1, 2].some((k) => {
      const [a, b, c] = [corner[k], corner[(k + 1) % 3], corner[(k + 2) % 3]];
      const [x, y] = [b.x - a.x, b.y - a.y], long = x * x + y * y;
      const least = 1e-6 * long, most = long * (1 - 1e-6), close = 1e-7 * long;
      let p;
      for (let i = 0; i < corners.length && !p; i++) {
        const q = corners[i], dx = q.x - a.x, dy = q.y - a.y, past = dx * y - dy * x;
        if (past >= close || past <= -close) continue;
        const along = dx * x + dy * y;
        if (along > least && along < most && !same(q, a) && !same(q, b)) p = q;
      }
      if (p) triangles.push([a, p, c], [p, b, c]);
      return p;
    });
    if (!split) out.push(corner);
  }
  return out;
}
