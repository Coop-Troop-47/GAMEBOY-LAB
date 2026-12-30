// Runs in the page, after installDrawing. Looks straight through the console every few pixels
// and lists the parts that fill the same space there, hidden or not. It also lists the parts that
// look wrong: hidden while they fly, or there one moment and gone the next.
export function installClipping() {
  const REACH = 1500, SPOT = 3;
  // Closer than this is touching. Deeper is one part inside another.
  const TOUCH = 1;
  const COVERS = /^(face|lens|dpad|a|b|select|start)$/;
  const CORNERS = [[0, 0, 0, 1], [390, 0, 0, 1], [0, 600, 0, 1], [390, 600, -100, 1]];

  // How each pair of groups lies together at rest, so that parts that nest there may.
  let home = null, nested = new Map();
  // The boards rattle by up to this much in the closed case. A post in its hole, or a screw, then
  // shares about as much space with them as it does at rest, and no more.
  const RATTLE = 4;
  // The buttons and their rubber, which lie on the first board.
  const SMALL = /^(dpad|a|b|select|start|mat-.*)$/;
  const bed = (views) => ["front-board", "main-board"].find((group) => views.has(group));
  const CONTACT = /battery-\d-(spring|plate)/;
  const viewsOf = ({ parts }) => new Map(parts.map(({ group, view }) => [group, new window.DOMMatrix(view)]));
  const between = (views, one, other) => {
    const from = views.get(one).inverse().multiply(views.get(other));
    return CORNERS.map((corner) => from.transformPoint(new window.DOMPoint(...corner))).map(({ x, y, z, w }) => [x / w, y / w, z / w]);
  };
  const apart = (views, one, other, onPage = false) => {
    if (![views, home].every((all) => all?.has(one) && all.has(other))) return Infinity;
    const [now, then] = [views, home].map((all) => between(all, one, other));
    return Math.max(...now.map((spot, i) => Math.hypot(...spot.map((value, axis) => (onPage && axis > 1 ? 0 : value - then[i][axis])))));
  };
  const isNested = (name, away, { spots, deep }) => {
    // Wires that only touch at rest may press in a hair, and a board may catch the edge of a post.
    const rest = nested.get(name)?.spots ?? 0;
    return away < RATTLE && spots <= rest * 1.7 + 12 && (rest > 0 || deep < TOUCH * 2 || spots < 5);
  };
  window.takeHome = () => {
    [home, nested] = [null, new Map()];
    nested = new Map(window.clippingNow(false, true).pairs.map((pair) => [pair.name, pair]));
    home = viewsOf(window.drawingIn());
    [before, sides, sizes] = [null, new Map(), sizesOf(window.drawingIn())];
  };

  // Parts come and go over the edge of the page or from behind others, and keep their size.
  let before = null, sizes = new Map();
  const EDGE = 40, MANY = 12;
  // How large a part is drawn, whichever way it is turned: the cube root of its view's volume.
  const volume = (m) => {
    const minor = (rows, columns) => (rows.length < 1 ? 1 : columns.reduce((sum, column, i) =>
      sum + (i % 2 ? -1 : 1) * m[column * 4 + rows[0]] * minor(rows.slice(1), columns.filter((each) => each !== column)), 0));
    return minor([0, 1, 2, 3], [0, 1, 2, 3]);
  };
  const sizesOf = ({ parts, viewOf }) => new Map(parts.map((part) => [part.group, Math.cbrt(Math.abs(volume(viewOf(part))))]));
  function popping(drawing, views, rays, columns) {
    const now = new Map();
    for (const [ray, list] of rays) {
      const [group] = list.reduce((best, each) => (each[2] > best[2] ? each : best));
      const [x, y] = [ray % columns * SPOT, Math.floor(ray / columns) * SPOT];
      const seen = now.get(group) ?? { spots: 0, inside: 0 };
      const isInside = x > EDGE && y > EDGE && x < window.innerWidth - EDGE && y < window.innerHeight - EDGE;
      now.set(group, { spots: seen.spots + 1, inside: seen.inside + isInside });
    }
    // What is in place behind the front of the case is only left out once nobody can see it.
    const isShutIn = (group) => apart(views, group, "face") < RATTLE;
    const found = [], was = before;
    // Drawn, so if it fills nothing it is off the page.
    const drawn = new Set(drawing.parts.filter(({ item }) => !item.hidden).map(({ group }) => group));
    before = { now, drawn };
    for (const [one, other, how] of was ? [[was, before, "vanishes"], [before, was, "appears"]] : []) {
      for (const [group, { inside }] of one.now) if (inside > MANY && group !== "lcd" && !isShutIn(group) && !other.drawn.has(group)) found.push(`${group} ${how}, ${inside} spots`);
    }
    for (const [group, size] of sizesOf(drawing)) {
      const times = size / sizes.get(group);
      if (now.has(group) && (times < 0.8 || times > 1.45)) found.push(`${group} is ${times.toFixed(2)} times its size`);
    }
    return found;
  }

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
        if (u >= 0 && v >= 0 && u + v <= 1) hit(row * columns + column, a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]), Math.sign(turn), [u, v]);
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

  // Where each hand goes through a part. A hand is in front of a part or, but for its rear jaw,
  // it has no business there. That one is behind what the hand holds the edge of, so the stop
  // between the jaws is off that part. Both pass under the LCD while it is in the air.
  const pixels = new WeakMap();
  const inkOf = (sheet) => {
    if (!pixels.has(sheet)) pixels.set(sheet, sheet.getContext("2d").getImageData(0, 0, sheet.width, sheet.height));
    return pixels.get(sheet);
  };
  // It also says which side of each part each piece of an arm is on, which may only change while
  // the two are apart, or for the rear jaw as it takes a part or lets it go.
  let sides = new Map();
  function handClips({ cards, land }, rays, [columns, rows], at, isLcdInAir) {
    const last = sides, swaps = [];
    sides = new Map();
    const found = new Map(), rayAt = ([x, y]) => Math.floor(y / SPOT) * columns + Math.floor(x / SPOT);
    const under = new Map(cards.filter(({ name }) => name === "palm").map(({ hand, view }) => [
      hand, new Set((rays.get(rayAt(land(view, [46, 0]))) ?? []).map(([group]) => group)),
    ]));
    for (const { name, hand, view, area, of, holds } of cards) {
      // It isn't painted until it is about to come into view.
      if (!of?.sheet) continue;
      if (!hand) continue;
      const ink = inkOf(of.sheet), [x, y, w, h] = area;
      const [a, b, c, d] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map((corner) => at(view, corner));
      const check = (place) => (ray, depth, _, uv) => {
        const [across, down] = place(uv);
        const column = Math.min(ink.width - 1, Math.floor(across * ink.width)), row = Math.min(ink.height - 1, Math.floor(down * ink.height));
        if (ink.data[(row * ink.width + column) * 4 + 3] < 200) return;
        // Only the nearest part can cover the arm, or be covered by it where anyone sees it.
        const nearest = Math.max(...(rays.get(ray) ?? []).map(([, , to]) => to));
        for (const [group, from, to, id] of rays.get(ray) ?? []) {
          const place = `${hand < 0 ? "left" : "right"} ${name} and ${group}`;
          if (!sides.has(place)) sides.set(place, { over: 0, under: 0, holds: holds ?? null });
          const side = depth > (from + to) / 2 ? "over" : "under";
          if (to === nearest) sides.get(place)[side] += 1;
          // What the claw holds is between its jaws, and hides the rear one.
          const isHidden = holds === "deep" || (holds === "face" && group === "lens") || (rays.get(ray) ?? []).some(([one, , top]) => one === holds && top > depth);
          if (to === nearest && side === "under" && name === "rear" && !isHidden) sides.get(place).cut = (sides.get(place).cut ?? 0) + 1;
          if (depth >= to - TOUCH || (group === "lcd" && isLcdInAir)) continue;
          if (depth <= from + TOUCH && name === "rear" && !under.get(hand).has(group)) continue;
          const key = `${hand < 0 ? "left" : "right"} ${name} and ${id}`;
          found.set(key, (found.get(key) ?? 0) + 1);
        }
      };
      cross([a, b, c], columns, rows, check(([u, v]) => [u + v, v]));
      cross([a, c, d], columns, rows, check(([u, v]) => [u, u + v]));
    }
    for (const [place, now] of sides) {
      const was = last.get(place);
      // A rear jaw that takes or lets go of something may pass behind what lies with it.
      if (!was || (was.holds !== now.holds && (!place.endsWith("lcd") || [was.holds, now.holds].includes("lcd")))) continue;
      for (const [one, other] of [["over", "under"], ["under", "over"]]) {
        if (was[one] > was[other] && now[other] > now[one] && Math.min(was[one], now[other]) > 2) swaps.push(`${place}, ${one} then ${other}, ${now[other]} spots`);
      }
    }
    // A claw is all on one side of whatever it isn't holding.
    const splits = [...sides].filter(([place, { cut }]) => cut > 2 && ["palm", "jaw"].some((piece) => {
      const other = sides.get(place.replace("rear", piece));
      return other && other.over > 2 && other.over > other.under;
    })).map(([place, { cut }]) => `${place}, ${cut} spots`);
    return { swaps, splits, hands: [...found].filter(([, spots]) => spots > 2).map(([name, spots]) => `${name}, ${spots} spots`) };
  }

  // A shut claw that isn't on what it holds. Along the middle of the hand the rubber stop is at
  // 56 and the finger tips just past 90, so the part has to start well before those.
  const SHUT = 3 * Math.PI / 180, STOP = 56, GRASP = 74;
  function emptyClaws({ cards, hole, land, find, nearness, angleOf }) {
    const isOnLcd = ([x, y]) => {
      const [w, h] = hole.size.map((side) => side / 2);
      const corners = [[-w, -h], [w, -h], [w, h], [-w, h]].map((corner) => land(hole.view, corner));
      const turns = corners.map(([ax, ay], i) => {
        const [bx, by] = corners[(i + 1) % 4];
        return Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
      });
      return Math.abs(turns.reduce((sum, turn) => sum + turn)) === 4;
    };
    return cards.filter(({ name, holds }) => name === "rear" && holds).flatMap(({ hand, view, holds }) => {
      const palm = cards.find((card) => card.name === "palm" && card.hand === hand);
      if (Math.abs(Math.sin(angleOf(view) - angleOf(palm.view))) > Math.sin(SHUT)) return [];
      const group = holds === "deep" ? "face" : holds, held = find(group).filter(({ item }) => !item.hidden);
      for (let along = STOP - 30; along <= GRASP; along += 2) {
        const spot = land(palm.view, [along, 0]);
        if (group === "lcd" ? isOnLcd(spot) : held.some((part) => nearness(part, spot) > -Infinity)) return [];
      }
      return [`${hand < 0 ? "left" : "right"} claw misses ${group}`];
    });
  }

  window.clippingNow = (isLcdInAir = false, withHidden = false) => {
    const drawing = window.drawingIn(), { parts, land, viewOf, hole } = drawing, views = viewsOf(drawing);
    const columns = Math.ceil(window.innerWidth / SPOT), rows = Math.ceil(window.innerHeight / SPOT);
    const rays = new Map(), cut = new Set();
    const at = (view, spot) => {
      const [x, y, depth] = land(view, spot);
      return [x, y, depth * REACH];
    };
    const fill = (ray, stretch) => rays.has(ray) ? rays.get(ray).push(stretch) : rays.set(ray, [stretch]);
    for (const part of parts) {
      if (part.item.hidden && !withHidden) continue;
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
    // A small part in flight is over everything, or it looks as if it cuts through whatever
    // hides it. Clear of the hands, and of the LCD while that is in the air.
    const flying = new Set([...views.keys()].filter((group) => SMALL.test(group) && !(apart(views, group, bed(views), true) < RATTLE)));
    const covered = new Map();
    for (const list of rays.values()) {
      for (const [group, , near] of list) {
        if (!flying.has(group)) continue;
        for (const [other, from] of list) {
          if (from < near - TOUCH || SMALL.test(other) || (other === "lcd" && isLcdInAir)) continue;
          covered.set(`${group} behind ${other}`, (covered.get(`${group} behind ${other}`) ?? 0) + 1);
        }
      }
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
          if (!rest.has(name)) rest.set(name, apart(views, one[0], other[0]));
          if (rest.get(name) < 0.05) continue;
          // The battery contacts press on the batteries.
          if (rest.get(name) < RATTLE && CONTACT.test(`${one[3]} ${other[3]}`)) continue;
          const worst = pairs.get(name) ?? { spots: 0, deep: 0 };
          pairs.set(name, deep > worst.deep
            ? { spots: worst.spots + 1, deep, parts: `${one[3]} and ${other[3]}`, at: [ray % columns * SPOT, Math.floor(ray / columns) * SPOT] }
            : { ...worst, spots: worst.spots + 1 });
        }
      }
    }
    return { empty: emptyClaws(drawing), pops: popping(drawing, views, rays, columns), covered: [...covered].filter(([, spots]) => spots > 2).map(([name, spots]) => `${name}, ${spots} spots`), ...handClips(drawing, rays, [columns, rows], at, isLcdInAir), cut: [...cut], pairs: [...pairs].filter(([name, found]) => (withHidden || found.spots > 2) && !isNested(name, rest.get(name), found)).map(([name, found]) => ({ name, ...found })) };
  };
}
