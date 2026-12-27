import { drawBall } from "./balls.js";
import { ballLight, hash, shade, SIZE } from "./pixels.js";
import {
  BLOCK, drawBats, drawBlock, drawCactus, drawCar, drawCastle, drawCloud, drawGravestone, drawHauntedHouse, drawHills, drawMoon, drawPeak,
  drawPine, drawRocket, drawShip, drawSun, FLOOR,
} from "./scenery.js";

// Words in a title choose its scene. The first match wins, so "Star Racer" goes
// to space. Scenes only draw between the title and the bottom strip.
const THEMES = [
  ["space", /\b(SPACE|STARS?\b|GALA|PLANET|ASTRO|COSM|ROCKET|MOON|ORBIT|ALIEN|INVADER|METEOR|SOLAR|NOVA|LASER)/],
  ["spooky", /\b(GHOST|HAUNT|VAMPIRE|NIGHTMARE|DARK|SHADOW|DEATH|DEAD|ZOMBIE|SPOOK|HALLOW|WITCH|CURSE|GRAVE|MONSTER|DEVIL|DEMON)/],
  ["race", /\b(RAC(E|ING|ER|ERS)\b|DRAGSTER|CARS?\b|RALLY|TURBO|DRIV|SPEED|KART|MOTO|FORMULA|GRAND PRIX|ROAD)/],
  ["sea", /\b(SEAS?\b|OCEAN|PIRATE|SHIP|FISH|SHARK|SUBMARINE|ISLAND|BOAT|WATER|WAVE|SURF|DOLPHIN|BEACH)/],
  ["castle", /\b(CASTLE|KNIGHT|DRAGON|SWORD|QUEST|LEGEND|KING|QUEEN|PRINC|FANTASY|MAGIC|WIZARD|DUNGEON|TOWER|WARRIOR|HERO|REALM)/],
  ["puzzle", /\b(PUZZL|BLOCK|2048|BRICK|MATCH|LOGIC|CUBE|TILE|GEM|JEWEL|PELMAN|CHESS|SUDOKU|CROSS|COLUMN|GEOMET)|TRIS\b/],
  ["sport", /\b(SOCCER|GOLF|TENNIS|BASEBALL|BASKET|FOOTBALL|HOCKEY|BALL|SPORT|CUP\b|OLYMP|LEAGUE|BOWL)/],
  ["city", /CITY\b|\b(TOWN|STREET|POLICE|CRIME|PALACE|HOTEL|TYCOON|SIM\b|METRO|URBAN|NINJA|SPY|AGENT|MAFIA|GANG|PIZZA|BURGER|SHOP)/],
  ["snow", /\b(SNOW|ICE\b|WINTER|FROZEN|FROST|ARCTIC|PENGUIN|SKI|CHRISTMAS|POLAR)/],
];
const ANY_TITLE = ["mountains", "space", "city", "snow", "desert"];
const NIGHT = new Set(["space", "spooky", "city"]);

export const themeFor = (plainTitle, seed) => (
  THEMES.find(([, words]) => words.test(plainTitle))?.[0] ?? ANY_TITLE[seed % ANY_TITLE.length]
);

// `title` is the traced title, so that no star lands on the lettering.
export function drawSky(picture, { sky, bright, white, tone }, theme, random, title) {
  const night = NIGHT.has(theme);
  const ramp = night ? [tone(0, "#0d1030"), ...sky.slice(0, 3)] : sky;
  const glow = night ? 0.8 : theme === "puzzle" ? 0.5 : 0.92;
  picture.rect(0, 0, SIZE, SIZE, (x, y) => (
    shade(x, y, (night ? 0 : 0.04) + (y / 84) ** (night ? 2 : 1.35) * glow, ramp, 1.9)
  ));
  if (!night || !title) return;
  const nearTitle = (x, y) => {
    for (let row = Math.max(0, y - 4); row <= y + 4; row += 1) {
      for (let column = Math.max(0, x - 4); column <= Math.min(SIZE - 1, x + 4); column += 1) if (title.dots[row * SIZE + column]) return true;
    }
    return false;
  };
  for (let i = 0; i < 44; i += 1) {
    const [x, y] = [Math.floor(random() * SIZE), Math.floor(random() * 78)];
    if (nearTitle(x, y)) continue;
    const colour = random() < 0.6 ? white : bright[2];
    picture.set(x, y, colour);
    if (i % 7 === 0) for (const [across, down] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) picture.set(x + across, y + down, colour);
  }
}

// `at` turns some scenes around, so two games with the same scene can differ.
const SCENES = {
  space({ picture, palette, at, flipped, seed }) {
    const { sky, land, bright, white, tone } = palette;
    const [cx, cy, radius] = [at(80), 80, 20];
    const ramp = [tone(0, bright[0]), tone(1, bright[1]), tone(2, bright[2]), tone(2, bright[2])];
    picture.disc(cx, cy, radius, (x, y) => shade(x, y, ballLight(x - cx, y - cy, radius) * 1.05, ramp));
    for (let angle = 0; angle < Math.PI * 2; angle += 0.007) {
      const [across, down] = [Math.cos(angle), Math.sin(angle)];
      const [x, y] = [cx + across * radius * 1.42, cy + down * radius * 0.26 + across * (flipped ? -4 : 4)];
      const behind = down < 0 && Math.hypot(x - cx, y - cy) <= radius;
      if (behind) continue;
      picture.set(x, y, white);
      picture.set(x, y + 1, tone(2, sky[3]));
    }
    for (let x = 0; x < SIZE; x += 1) {
      const top = 97 - Math.round(Math.sin((x + seed % 60) / 15) * 2.5);
      picture.rect(x, top, 1, FLOOR - top, (column, y) => (y === top ? land[3] : y < top + 4 ? land[1] : land[0]));
    }
    drawRocket(picture, palette, at(24), 62);
  },

  spooky({ picture, palette, at, flipped, seed, sunAt }) {
    const { sky, land, ink, tone } = palette;
    const colours = [tone(0, "#0d1030"), sky[0]];
    drawMoon(picture, palette, sunAt);
    drawPeak(picture, palette, [at(14), 78, 34], { colours });
    drawPeak(picture, palette, [at(52), 82, 30], { colours });
    drawHauntedHouse(picture, palette, at(80), 100, flipped);
    drawHills(picture, [100, 2, 13, seed % 50], ink, tone(1, land[1]));
    for (const x of [10, 24, 38]) drawGravestone(picture, palette, at(x));
    drawBats(picture, palette, [[at(48), 62], [at(56), 71]]);
  },

  race({ picture, palette, at, sunAt }) {
    const { land, bright, white, tone } = palette;
    drawSun(picture, palette, sunAt, 70, 12);
    drawPeak(picture, palette, [at(100), 66, 62]);
    drawPeak(picture, palette, [at(66), 61, 70]);
    for (let y = 78; y < FLOOR; y += 1) {
      const near = y - 76;
      const half = near * 1.9 + 3;
      const stripe = Math.floor(42 / near + 0.3) % 2 === 1;
      picture.rect(0, y, SIZE, 1, (x) => {
        const across = Math.abs(x + 0.5 - SIZE / 2);
        if (across < half) return across < 0.6 + near * 0.05 && stripe ? white : tone(0, "#2b2c3a");
        if (across < half * 1.12 + 1) return stripe ? white : tone(1, bright[1]);
        return land[stripe ? 2 : 1];
      });
    }
    drawCar(picture, palette, SIZE / 2, 77);
  },

  sea({ picture, palette, at, sunAt }) {
    const { bright, tone } = palette;
    drawSun(picture, palette, sunAt);
    drawCloud(picture, palette, at(92) - 9, 62, 18);
    picture.rect(0, 80, SIZE, FLOOR - 80, (x, y) => {
      const glint = y % 2 === 0 && Math.abs(x - sunAt) < 5 + (y - 80) * 0.35 && hash(x >> 2, y) > 0.35;
      if (glint) return tone(3, bright[2]);
      if ((y - 79) % 4 === 0 && (x + y * 7) % 17 < 5 + (y % 3)) return tone(2, "#35b3cf");
      return y < 84 ? tone(1, "#1f6fb8") : tone(0, "#164a94");
    });
    drawShip(picture, palette, at(72), 96);
  },

  castle({ picture, palette, at, flipped, sunAt }) {
    const { land } = palette;
    drawSun(picture, palette, sunAt);
    drawPeak(picture, palette, [at(20), 74, 30], { snow: true });
    drawPeak(picture, palette, [at(100), 70, 30], { snow: true });
    drawHills(picture, [97, 3, 20, flipped ? -5 : 35], land[1], land[2]);
    drawCastle(picture, palette, at(72), 99);
    for (const [x, height] of [[8, 15], [20, 12], [33, 14], [104, 14]]) drawPine(picture, palette, at(x), height);
  },

  puzzle({ picture, palette, at, flipped, seed }) {
    const { sky, land, bright, white, tone } = palette;
    const left = (column) => at(column * BLOCK + (flipped ? BLOCK - 1 : 0));
    const colours = [
      bright,
      [land[0], tone(0, land[1]), tone(1, land[2]), tone(2, land[3])],
      [sky[0], tone(2, sky[1]), tone(3, sky[2]), white],
    ];
    picture.rect(0, 54, SIZE, FLOOR - 54, (x, y) => (x % BLOCK === 0 || (FLOOR - y) % BLOCK === 0 ? sky[1] : null));
    [2, 1, 2, 1, 0, 1, 2].forEach((height, column) => {
      for (let row = 0; row < height; row += 1) {
        drawBlock(picture, palette, left(column), FLOOR - BLOCK * (row + 1), colours[(column + row * 2 + seed) % colours.length]);
      }
    });
    for (const [column, y] of [[3, 55], [4, 55], [4, 71]]) drawBlock(picture, palette, left(column), y, bright);
  },

  sport({ picture, palette, at, flipped, seed, title }) {
    const { sky, bright, white, ink, tone } = palette;
    const grass = [tone(0, "#17403d"), tone(1, "#2a7d46"), tone(2, "#6cc04a")];
    const kind = /GOLF/.test(title) ? "golf" : /TENNIS/.test(title) ? "tennis" : /BASKET|HOOP/.test(title) ? "basketball" : "football";
    if (kind === "golf") {
      const hole = at(28);
      drawPeak(picture, palette, [at(20), 76, 40]);
      drawHills(picture, [90, 3, 18, seed % 50], grass[1], grass[2]);
      drawHills(picture, [98, 2, 15, seed % 30], grass[0], grass[1]);
      picture.rect(hole, 62, 2, 36, white);
      picture.polygon(flipped ? [[hole, 62], [hole - 15, 67], [hole, 73]] : [[hole + 2, 62], [hole + 17, 67], [hole + 2, 73]], tone(3, bright[1]));
      picture.rect(hole - 5, 98, 12, 2, ink);
    } else {
      const floor = kind === "basketball" ? [tone(2, "#cf7d3a"), tone(1, "#b5652c")] : [grass[2], grass[1]];
      const crowd = [sky[1], tone(3, bright[2]), sky[1]];
      picture.rect(0, 67, SIZE, 13, (x, y) => {
        const seat = x >> 2;
        return x % 4 < 2 && (y + (seat % 2) * 2) % 4 < 2 ? crowd[seat % 3] : sky[0];
      });
      picture.rect(0, 66, SIZE, 1, white);
      picture.rect(0, 80, SIZE, 2, white);
      picture.rect(0, 82, SIZE, FLOOR - 82, (x) => floor[(x >> 4) % 2]);
    }
    drawBall(picture, palette, kind, at(76), 83);
  },

  city({ picture, palette, flipped, random, sunAt }) {
    const { sky, bright, white, ink, tone } = palette;
    drawMoon(picture, palette, sunAt);
    // Each building as its left edge, width and top.
    const build = ([left, width, top], colour) => {
      const [x, y] = [flipped ? SIZE - left - width : left, top + Math.floor(random() * 5) - 2];
      picture.rect(x, y, width, FLOOR - y, colour);
      return [x, y, width];
    };
    for (const building of [[0, 12, 82], [13, 9, 76], [24, 13, 84], [39, 10, 78], [52, 12, 70], [66, 9, 75], [77, 14, 68], [93, 9, 76], [103, 9, 82]]) {
      build(building, sky[0]);
    }
    for (const building of [[0, 15, 90], [17, 11, 84], [30, 14, 92], [46, 15, 80], [61, 18, 63], [79, 15, 77], [94, 18, 86]]) {
      const [x, y, width] = build(building, ink);
      if (building[2] < 70) {
        picture.rect(x + 4, y - 3, width - 8, 3, ink);
        picture.rect(x + width / 2, y - 7, 1, 5, ink);
      }
      const columns = Math.floor((width - 3) / 4);
      const margin = Math.round((width - (columns * 4 - 2)) / 2);
      for (let column = 0; column < columns; column += 1) {
        for (let top = y + 4; top < FLOOR - 3; top += 5) {
          const pick = random();
          picture.rect(x + margin + column * 4, top, 2, 3, pick < 0.5 ? tone(2, bright[2]) : pick < 0.58 ? white : tone(1, "#2d2a52"));
        }
      }
    }
  },

  snow({ picture, palette, at, seed, sunAt }) {
    const { white } = palette;
    drawSun(picture, palette, sunAt);
    drawPeak(picture, palette, [at(104), 72, 30], { snow: true });
    drawPeak(picture, palette, [at(74), 57, 42], { snow: true });
    drawHills(picture, [96, 3, 22, seed % 60], white, white);
    for (const [x, height] of [[9, 19], [22, 14], [35, 17], [96, 16], [106, 20]]) drawPine(picture, palette, at(x), height);
  },

  desert({ picture, palette, at, flipped, seed, sunAt }) {
    const { bright, tone } = palette;
    const [cx, top] = [at(76), 57];
    const sand = [tone(1, bright[1]), tone(2, bright[2]), bright[3]];
    drawSun(picture, palette, sunAt);
    for (let y = top; y < FLOOR; y += 1) {
      const down = y - top;
      const left = Math.ceil(cx - down * 0.92);
      picture.rect(left, y, Math.floor(cx + down * 0.92) - left + 1, 1, (x) => {
        if (down % 7 === 6) return tone(1, bright[0]);
        const facesSun = (x < cx - down * 0.05) !== flipped;
        return facesSun ? tone(3, bright[2]) : tone(1, bright[1]);
      });
    }
    for (let x = 0; x < SIZE; x += 1) {
      const dune = Math.round(95 - Math.sin((x + seed % 50) / 17) * 3);
      picture.rect(x, dune, 1, FLOOR - dune, (column, y) => (y === dune ? sand[2] : y < dune + 4 ? sand[1] : sand[0]));
    }
    drawCactus(picture, palette, at(18));
  },

  mountains({ picture, palette, at, seed, sunAt }) {
    const { land } = palette;
    drawSun(picture, palette, sunAt);
    drawCloud(picture, palette, at(40) - 6, 58, 16);
    drawPeak(picture, palette, [at(102), 70, 30], { snow: true });
    drawPeak(picture, palette, [at(76), 58, 40], { snow: true });
    drawHills(picture, [92, 3, 17, seed % 60], land[1], land[2]);
    drawHills(picture, [99, 2, 14, seed % 40], land[0], land[1]);
    for (const [x, height] of [[10, 17], [22, 13], [98, 15]]) drawPine(picture, palette, at(x), height);
  },
};

export function drawScene(theme, scene) {
  const at = (x) => (scene.flipped ? SIZE - 1 - x : x);
  SCENES[theme]({ ...scene, at, sunAt: at(30 + Math.round(scene.random() * 8)) });
}
