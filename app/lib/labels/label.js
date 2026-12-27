import { drawTiny, drawTitle, plainTitle, tinyWidth, titleOverlay, traceTitle } from "./lettering.js";
import { labelPalette } from "./palettes.js";
import { Picture, pictureToSvg, randomFrom, shade, SIZE } from "./pixels.js";
import { FLOOR } from "./scenery.js";
import { drawScene, drawSky, themeFor } from "./scenes.js";

// Raise this when the drawing changes, so that labels already in a library are
// drawn again.
const DESIGN = ' data-label="2"';
const PREFIX = "data:image/svg+xml;charset=utf-8,";
const MARK = encodeURIComponent(DESIGN);

export const isCurrentLabel = (artwork) => String(artwork).slice(0, 400).includes(MARK);

function seedFrom(hash, title) {
  let seed = Number.parseInt(String(hash).slice(-8), 16) || 0;
  for (const letter of title) seed = Math.imul(seed ^ letter.codePointAt(0), 16777619);
  return seed >>> 0;
}

function drawStrip(picture, { bright, ink, white, tone }, system, seed) {
  const [top, margin] = [FLOOR + 3, 7];
  const serial = `${system === "gbc" ? "CGB" : "DMG"}-${(seed >>> 16).toString(16).toUpperCase().padStart(4, "0")}`;
  const right = SIZE - margin - tinyWidth("GAMEBOY LAB");
  picture.rect(0, FLOOR, SIZE, SIZE - FLOOR, ink);
  picture.rect(0, FLOOR, SIZE, 1, tone(2, bright[1]));
  drawTiny(picture, serial, margin, top, white);
  drawTiny(picture, "GAMEBOY", right, top, tone(2, bright[2]));
  drawTiny(picture, "LAB", SIZE - margin - tinyWidth("LAB"), top, white);
}

// A label for a game with no artwork, as a square picture. The words in its title
// choose the scene, and `hash` settles the rest, so a game keeps its label.
export function createLabel(title, system, hash) {
  const name = String(title);
  const seed = seedFrom(hash, name);
  const random = randomFrom(seed);
  const palette = labelPalette(system, Math.floor(random() * 997));
  const plain = plainTitle(name);
  const theme = themeFor(plain, seed);
  const flipped = random() < 0.5;
  const picture = new Picture();
  const lettering = traceTitle(name);
  const { bright, ink, white, sky, tone } = palette;

  drawSky(picture, palette, theme, random, lettering);
  drawScene(theme, { picture, palette, random, seed, flipped, title: plain });
  drawStrip(picture, palette, system, seed);
  if (lettering) {
    const face = system === "gbc"
      ? (x, y, down) => shade(x, y, 1 - down * 0.62, bright.slice(1), 1.9)
      : (x, y, down) => (down > 0.62 ? shade(x, y, 0.5, [sky[3], sky[2]]) : sky[3]);
    drawTitle(picture, lettering, { ink, side: tone(1, bright[0]), rule: bright[2], face, small: white });
  }
  const overlay = lettering ? "" : titleOverlay(name, { fill: bright[3], ink });
  return PREFIX + encodeURIComponent(pictureToSvg(picture, { attributes: DESIGN, overlay }));
}
