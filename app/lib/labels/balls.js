import { ballLight, shade } from "./pixels.js";

const RADIUS = 18;

// Where the marks on each kind of ball go. `mark` ignores dots off the ball.
const golf = (mark, { tone }) => {
  for (let row = -3; row <= 3; row += 1) {
    for (let column = -3; column <= 3; column += 1) {
      const [x, y] = [column * 5 + (row & 1) * 2, row * 5];
      if (Math.hypot(x, y) >= 14) continue;
      mark(x, y, tone(2, "#9fb2c8"));
      mark(x + 1, y, tone(2, "#9fb2c8"));
    }
  }
};

const seams = (mark, colour, width) => {
  for (const side of [-1, 1]) {
    for (let angle = -1.3; angle < 1.3; angle += 0.03) {
      for (let i = 0; i < width; i += 1) mark(side * (22 - Math.cos(angle) * 13) + i, Math.sin(angle) * 17, colour);
    }
  }
};

const tennis = (mark, { white }) => seams(mark, white, 2);

const basketball = (mark, { ink }) => {
  for (let i = -RADIUS; i <= RADIUS; i += 1) {
    mark(i, 0, ink);
    mark(0, i, ink);
  }
  seams(mark, ink, 1);
};

const football = (mark, { ink }) => {
  const patch = (cx, cy, size) => {
    for (let y = -5; y <= 5; y += 1) for (let x = -5; x <= 5; x += 1) if (Math.hypot(x, y) < size) mark(cx + x, cy + y, ink);
  };
  patch(0, 0, 5);
  for (let i = 0; i < 5; i += 1) {
    const [across, down] = [Math.cos(i * Math.PI * 0.4 - Math.PI / 2), Math.sin(i * Math.PI * 0.4 - Math.PI / 2)];
    patch(across * 16, down * 16, 4.2);
    for (let along = 4; along < 13; along += 1) mark(across * along, down * along, ink);
  }
};

const BALLS = {
  golf: { marks: golf, colours: ({ sky, white, tone }) => [tone(2, sky[3]), white, white] },
  tennis: { marks: tennis, colours: ({ tone }) => [tone(1, "#8dbb2a"), tone(2, "#cfe84a"), tone(3, "#f2ffb0")] },
  basketball: { marks: basketball, colours: ({ tone }) => [tone(1, "#c2521f"), tone(2, "#ee7a2c"), tone(3, "#ffb35c")] },
  football: { marks: football, colours: ({ white, tone }) => [tone(2, "#c5cbe0"), white, white] },
};

export function drawBall(picture, palette, kind, cx, cy) {
  const { marks, colours } = BALLS[kind];
  const ramp = colours(palette);
  picture.disc(cx, cy, RADIUS + 1, palette.ink);
  picture.disc(cx, cy, RADIUS, (x, y) => shade(x, y, ballLight(x - cx, y - cy, RADIUS) + 0.15, ramp, 1.9));
  marks((x, y, colour) => {
    if (Math.hypot(Math.round(x), Math.round(y)) < RADIUS - 0.5) picture.set(cx + x, cy + y, colour);
  }, palette);
}
