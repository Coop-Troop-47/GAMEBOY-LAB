// Runs in the page, after installDrawing. Looks straight through the console every few pixels
// and lists the parts that fill the same space there, hidden or not.
export function installClipping() {
  const REACH = 1500, SPOT = 3;
  // Closer than this is touching. Deeper is one part inside another.
  const TOUCH = 1;
  const COVERS = /^(face|lens|dpad|a|b|select|start)$/;
  const CORNERS = [[0, 0, 0, 1], [390, 0, 0, 1], [0, 600, 0, 1], [390, 600, -100, 1]];

  // How each pair of groups lies together at rest, so that parts that nest there may.
  let home = null;
  const viewsOf = ({ parts }) => new Map(parts.map(({ group, view }) => [group, new window.DOMMatrix(view)]));
  const between = (views, one, other) => {
    const from = views.get(one).inverse().multiply(views.get(other));
    return CORNERS.map((corner) => from.transformPoint(new window.DOMPoint(...corner))).map(({ x, y, z, w }) => [x / w, y / w, z / w]);
  };
  const isTogether = (views, one, other) => {
    if (![views, home].every((all) => all?.has(one) && all.has(other))) return false;
    const [now, then] = [views, home].map((all) => between(all, one, other));
    return now.every((spot, i) => Math.hypot(...spot.map((value, axis) => value - then[i][axis])) < 0.05);
  };
  window.takeHome = () => { home = viewsOf(window.drawingIn()); };

  function cross([a, b, c], columns, rows, hit) {
    const turn = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(turn) < 1e-9) return;
    const [[left, right], [top, bottom]] = [0, 1].map((axis) => {
      const along = [a[axis], b[axis], c[axis]];
      return [Math.max(0, Math.ceil(Math.min(...along) / SPOT - 0.5)), Math.min(axis ? rows : columns, Math.floor(Math.max(...along) / SPOT + 0.5))];
    });
    for (let row = top; row < bottom; row += 1) {
      for (let column = left; column < right; column += 1) {
        // A little off the grid, so that no ray runs along an edge.
        const [x, y] = [(column + 0.5) * SPOT + 1.3e-4, (row + 0.5) * SPOT + 2.7e-4];
        const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / turn;
        const v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / turn;
        if (u >= 0 && v >= 0 && u + v <= 1) hit(row * columns + column, a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]), Math.sign(turn));
      }
    }
  }

  // The stretches of each ray that a solid fills, from where it enters to where it leaves.
  function stretches(hits) {
    hits.sort((a, b) => a[0] - b[0]);
    const found = [];
    let inside = 0, from = 0;
    for (const [depth, side] of hits) {
      if (!inside) from = depth;
      inside += side;
      if (!inside && depth - from > 0.05) found.push([from, depth]);
    }
    return inside ? [] : found;
  }

  window.clippingNow = () => {
    const drawing = window.drawingIn(), { parts, land, viewOf, hole } = drawing, views = viewsOf(drawing);
    const columns = Math.ceil(window.innerWidth / SPOT), rows = Math.ceil(window.innerHeight / SPOT);
    const rays = new Map(), cut = new Set();
    const at = (view, spot) => {
      const [x, y, depth] = land(view, spot);
      return [x, y, depth * REACH];
    };
    const fill = (ray, stretch) => rays.has(ray) ? rays.get(ray).push(stretch) : rays.set(ray, [stretch]);
    for (const part of parts) {
      if (part.item.hidden) continue;
      const { points } = part.item.shape, view = viewOf(part), hits = new Map();
      for (let i = 0; i < points.length; i += 9) {
        const spots = [0, 3, 6].map((k) => at(view, points.slice(i + k, i + k + 3)));
        if (spots.some((spot) => Math.abs(spot[2]) > REACH)) cut.add(part.id);
        cross(spots, columns, rows, (ray, depth, side) => hits.has(ray) ? hits.get(ray).push([depth, side]) : hits.set(ray, [[depth, side]]));
      }
      for (const [ray, list] of hits) for (const [from, to] of stretches(list)) fill(ray, [part.group, from, to, part.id]);
    }
    if (hole) {
      const [w, h] = hole.size.map((side) => side / 2);
      const [a, b, c, d] = [[-w, -h], [w, -h], [w, h], [-w, h]].map((corner) => at(hole.view, corner));
      for (const half of [[a, b, c], [a, c, d]]) cross(half, columns, rows, (ray, depth) => fill(ray, ["lcd", depth, depth, "lcd"]));
    }
    const pairs = new Map(), rest = new Map();
    for (const [ray, list] of rays) {
      for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) {
          const [one, other] = [list[i], list[j]];
          if (one[0] === other[0]) continue;
          // The boards behind the LCD are drawn first, so it always covers them.
          if ([one, other].some(([group], k) => group === "lcd" && !COVERS.test([other, one][k][0]))) continue;
          const deep = Math.min(one[2] - other[1], other[2] - one[1]);
          if (deep <= TOUCH) continue;
          const name = [one[0], other[0]].sort().join(" and ");
          if (!rest.has(name)) rest.set(name, isTogether(views, one[0], other[0]));
          if (rest.get(name)) continue;
          const worst = pairs.get(name) ?? { spots: 0, deep: 0 };
          pairs.set(name, deep > worst.deep
            ? { spots: worst.spots + 1, deep, parts: `${one[3]} and ${other[3]}`, at: [ray % columns * SPOT, Math.floor(ray / columns) * SPOT] }
            : { ...worst, spots: worst.spots + 1 });
        }
      }
    }
    return { cut: [...cut], pairs: [...pairs].filter(([, { spots }]) => spots > 2).map(([name, found]) => ({ name, ...found })) };
  };
}
