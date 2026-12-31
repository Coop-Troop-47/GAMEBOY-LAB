// Runs in the page. A console is one picture, so this says what is in it: which parts
// were drawn last, and where they landed. See draw() in app/lib/render/stage.js.
export function installDrawing() {
  const STILL = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const times = (a, b) => STILL.map((_, i) => {
    const [row, column] = [i % 4, i - i % 4];
    return a[row] * b[column] + a[row + 4] * b[column + 1] + a[row + 8] * b[column + 2] + a[row + 12] * b[column + 3];
  });
  const twoFrames = () => new Promise((resolve) => {
    window.requestAnimationFrame(() => window.requestAnimationFrame(resolve));
  });

  // The picture in `host`, or the console in pieces.
  function drawingIn(host = document) {
    const canvas = [...host.querySelectorAll(".workshop, .solid-console, .catalogue-view")].find((node) => node.drawn);
    if (!canvas) return null;
    const area = canvas.getBoundingClientRect();
    const { models, cards, hole } = canvas.drawn;
    // Where a point lands: x and y on the page, and how near the player it is.
    const land = (view, [x, y, z = 0]) => {
      const [across, up, back, w] = [0, 1, 2, 3].map((i) => view[i] * x + view[i + 4] * y + view[i + 8] * z + view[i + 12]);
      return [area.left + (across / w + 1) / 2 * area.width, area.top + (1 - up / w) / 2 * area.height, -back / w];
    };
    const parts = () => models.flatMap(({ parts: items, view }) => items.map((item) => ({ item, view, id: item.part.id, group: item.part.group })));
    const viewOf = ({ item, view }) => [item.pushed, item.pose, item.seat].reduce((all, next) => next ? times(all, next) : all, view);
    const pointsOf = ({ item: { shape: { points } } }) => Array.from({ length: points.length / 3 }, (_, i) => points.slice(i * 3, i * 3 + 3));
    const find = (name) => parts().filter(({ id, group }) => id === name || group === name);
    // The way a drawing's own x axis points, in radians.
    const angleOf = (view, from = [0, 0]) => {
      const [a, b] = [land(view, from), land(view, [from[0] + 1, from[1]])];
      return Math.atan2(b[1] - a[1], b[0] - a[0]);
    };
    return {
      canvas, area, cards, hole, land, find, angleOf, viewOf,
      parts: parts(),
      groups: [...new Set(parts().map(({ group }) => group))],
      // `top` leaves out its sides and measures only the face of it.
      box(name, { top = false } = {}) {
        const spots = find(name).flatMap((part) => {
          const view = viewOf(part);
          const points = pointsOf(part), near = Math.max(...points.map((point) => point[2]));
          return points.filter((point) => !top || point[2] > near - 0.5).map((point) => land(view, point));
        });
        if (!spots.length) return null;
        const [x, y] = [spots.map((spot) => spot[0]), spots.map((spot) => spot[1])];
        const ends = [x, y].map((list) => [list.reduce((a, b) => Math.min(a, b)), list.reduce((a, b) => Math.max(a, b))]);
        const [[left, right], [upper, lower]] = ends;
        return { left, right, top: upper, bottom: lower, x: left, y: upper, width: right - left, height: lower - upper };
      },
      // How near the player a part's surface is at a spot on the page, or nothing if it misses it.
      nearness(part, [x, y]) {
        const view = viewOf(part), { points } = part.item.shape;
        let best = -Infinity;
        for (let i = 0; i < points.length; i += 9) {
          const [a, b, c] = [0, 3, 6].map((k) => land(view, [points[i + k], points[i + k + 1], points[i + k + 2]]));
          const all = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
          const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / all;
          const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / all;
          if (u >= 0 && v >= 0 && u + v <= 1) best = Math.max(best, u * a[2] + v * b[2] + (1 - u - v) * c[2]);
        }
        return best;
      },
      // The middle of the hole in the lens for the LCD, on the page.
      opening() {
        const [lens] = find("lens");
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", lens.item.part.plate.holes[0]);
        const long = path.getTotalLength();
        const spots = Array.from({ length: 200 }, (_, i) => path.getPointAtLength(long * i / 200));
        const middle = (axis) => (Math.min(...spots.map((spot) => spot[axis])) + Math.max(...spots.map((spot) => spot[axis]))) / 2;
        return land(viewOf(lens), [middle("x"), middle("y")]);
      },
      // The rubber stop between the jaws of each hand, on the page.
      stops: () => cards.filter(({ name }) => name === "palm").map(({ view, hand }) => ({ hand, at: land(view, [56, 0]) })),
      // Where a spot on the page is on one group, in its own units, and how near its back is there.
      under(name, [x, y]) {
        const list = find(name), [{ view }] = list;
        const rear = Math.min(...list.flatMap((part) => pointsOf(part).map(([a, b, c]) => {
          const seat = part.item.seat;
          return seat[2] * a + seat[6] * b + seat[10] * c + seat[14];
        })));
        const [across, up] = [(x - area.left) / area.width * 2 - 1, 1 - (y - area.top) / area.height * 2];
        // Two equations for the point of its face that lands at `across` and `up`.
        const row = (axis, value) => [0, 4, 8, 12].map((i) => view[i + axis] - value * view[i + 3]);
        const [p, q] = [row(0, across), row(1, up)];
        const [c, d] = [p, q].map((each) => -each[3]);
        const by = p[0] * q[1] - p[1] * q[0];
        const at = [(c * q[1] - p[1] * d) / by, (p[0] * d - c * q[0]) / by];
        return { at, rear: land(view, [...at, rear])[2] };
      },
    };
  }
  window.drawingIn = drawingIn;
  // Everything that moves while the arms work.
  window.movingNow = () => document.getAnimations().filter(({ effect }) => effect.target.closest(".workshop, .console-parts, .screen-frame"));
  window.twoFrames = twoFrames;
}

// The arms have finished with the console.
export const settledView = (page) => page.waitForFunction(() => !document.querySelector(".workshop, .console-parts, .view-zoom-in, .view-zoom-out"));
