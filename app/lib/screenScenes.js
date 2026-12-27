import { GAMEBOY_HEIGHT, GAMEBOY_WIDTH } from "./gameboy.js";
import { drawIdleScene } from "./idleScene.js";

export const PIXEL_FONT = {
  " ": "00000/00000/00000/00000/00000/00000/00000",
  "!": "00100/00100/00100/00100/00100/00000/00100",
  "'": "00100/00100/01000/00000/00000/00000/00000",
  "?": "01110/10001/00010/00100/00100/00000/00100",
  ".": "00000/00000/00000/00000/00000/00110/00110",
  "-": "00000/00000/00000/11111/00000/00000/00000",
  "/": "00001/00010/00100/01000/10000/00000/00000",
  ":": "00000/00100/00100/00000/00100/00100/00000",
  "0": "01110/10001/10011/10101/11001/10001/01110",
  "1": "00100/01100/00100/00100/00100/00100/01110",
  "2": "01110/10001/00001/00010/00100/01000/11111",
  "3": "11110/00001/00001/01110/00001/00001/11110",
  "4": "00010/00110/01010/10010/11111/00010/00010",
  "5": "11111/10000/10000/11110/00001/00001/11110",
  "6": "01110/10000/10000/11110/10001/10001/01110",
  "7": "11111/00001/00010/00100/01000/01000/01000",
  "8": "01110/10001/10001/01110/10001/10001/01110",
  "9": "01110/10001/10001/01111/00001/00001/01110",
  A: "01110/10001/10001/11111/10001/10001/10001",
  B: "11110/10001/10001/11110/10001/10001/11110",
  C: "01111/10000/10000/10000/10000/10000/01111",
  D: "11110/10001/10001/10001/10001/10001/11110",
  E: "11111/10000/10000/11110/10000/10000/11111",
  F: "11111/10000/10000/11110/10000/10000/10000",
  G: "01111/10000/10000/10111/10001/10001/01111",
  H: "10001/10001/10001/11111/10001/10001/10001",
  I: "01110/00100/00100/00100/00100/00100/01110",
  J: "00111/00010/00010/00010/00010/10010/01100",
  K: "10001/10010/10100/11000/10100/10010/10001",
  L: "10000/10000/10000/10000/10000/10000/11111",
  M: "10001/11011/10101/10101/10001/10001/10001",
  N: "10001/11001/10101/10011/10001/10001/10001",
  O: "01110/10001/10001/10001/10001/10001/01110",
  P: "11110/10001/10001/11110/10000/10000/10000",
  Q: "01110/10001/10001/10001/10101/10010/01101",
  R: "11110/10001/10001/11110/10100/10010/10001",
  S: "01111/10000/10000/01110/00001/00001/11110",
  T: "11111/00100/00100/00100/00100/00100/00100",
  U: "10001/10001/10001/10001/10001/10001/01110",
  V: "10001/10001/10001/10001/10001/01010/00100",
  W: "10001/10001/10001/10101/10101/10101/01010",
  X: "10001/10001/01010/00100/01010/10001/10001",
  Y: "10001/10001/01010/00100/00100/00100/00100",
  Z: "11111/00001/00010/00100/01000/10000/11111",
};

function fillPixelRect(image, x, y, width, height, color) {
  const rawX = Math.round(x);
  const rawY = Math.round(y);
  const startX = Math.max(0, rawX);
  const startY = Math.max(0, rawY);
  const endX = Math.min(GAMEBOY_WIDTH, rawX + Math.round(width));
  const endY = Math.min(GAMEBOY_HEIGHT, rawY + Math.round(height));
  for (let py = startY; py < endY; py += 1) {
    for (let px = startX; px < endX; px += 1) {
      const offset = (py * GAMEBOY_WIDTH + px) * 4;
      image.data[offset] = color[0];
      image.data[offset + 1] = color[1];
      image.data[offset + 2] = color[2];
      image.data[offset + 3] = color[3] ?? 255;
    }
  }
}

function fillPixelScreen(image, color) {
  fillPixelRect(image, 0, 0, GAMEBOY_WIDTH, GAMEBOY_HEIGHT, color);
}

function drawPixelText(image, text, anchorX, y, color, scale = 1, align = "left") {
  const normalized = String(text).toUpperCase();
  const width = Math.max(0, (normalized.length * 6 - 1) * scale);
  let x = Math.round(anchorX);
  if (align === "center") x -= Math.floor(width / 2);
  if (align === "right") x -= width;
  for (const character of normalized) {
    const rows = (PIXEL_FONT[character] ?? PIXEL_FONT["?"]).split("/");
    rows.forEach((row, rowIndex) => {
      [...row].forEach((pixel, columnIndex) => {
        if (pixel === "1") {
          fillPixelRect(
            image,
            x + columnIndex * scale,
            y + rowIndex * scale,
            scale,
            scale,
            color,
          );
        }
      });
    });
    x += 6 * scale;
  }
}

// Pausing plays once in whole LCD dots. The picture washes out one group of
// 8x8 blocks at a time, then the caption falls in and bounces to rest.
export const PAUSE_STEP_MS = 30;
const PAUSE_BLOCK = 8;
const PAUSE_BLOCK_ORDER = [
  [0, 4, 1, 5],
  [6, 2, 7, 3],
  [1, 5, 0, 4],
  [7, 3, 6, 2],
];
const CAPTION_START = 4;
const CAPTION_HEIGHTS = [86, 68, 44, 14, 0, -5, -7, -5, 0, 2, 0];
export const PAUSE_STEPS = CAPTION_START + CAPTION_HEIGHTS.length - 1;

// Compose at LCD resolution so the caption shares the game's dot grid,
// contrast and subpixels. The unmodified frame remains available for saves.
export function drawPausedFrame(frame, model, showHint, covered, step = PAUSE_STEPS) {
  const data = new Uint8ClampedArray(frame);
  const image = { data };
  const color = model === "cgb";
  const paper = color ? [250, 248, 233] : [211, 227, 162];
  const ink = color ? [35, 31, 58] : [23, 50, 41];
  if (covered) {
    fillPixelScreen(image, paper);
  } else {
    for (let i = 0; i < data.length; i += 4) {
      const column = Math.floor(((i / 4) % GAMEBOY_WIDTH) / PAUSE_BLOCK);
      const row = Math.floor(i / 4 / GAMEBOY_WIDTH / PAUSE_BLOCK);
      if (PAUSE_BLOCK_ORDER[row % 4][column % 4] > step) continue;
      for (let channel = 0; channel < 3; channel += 1) {
        const light = paper[channel] - data[i + channel];
        if (light > 0) data[i + channel] += light * .62;
      }
    }
  }
  if (step < CAPTION_START) return data;
  const rise = CAPTION_HEIGHTS[Math.min(step - CAPTION_START, CAPTION_HEIGHTS.length - 1)];
  const top = (showHint ? 58 : 65) - rise;
  // A one-dot keyline keeps the lettering readable over detailed backgrounds.
  for (const offset of [1, 0]) {
    const shade = offset ? paper : ink;
    fillPixelRect(image, 35 + offset, top + offset, 4, 14, shade);
    fillPixelRect(image, 43 + offset, top + offset, 4, 14, shade);
    drawPixelText(image, "PAUSED", 55 + offset, top + offset, shade, 2);
    if (showHint) drawPixelText(image, "CLOSE MENU TO RESUME", 80 + offset, top + 22 + offset, shade, 1, "center");
  }
  return data;
}

const RESUME_MENU_HEIGHT = 46;

// A text box in the style of the games, over the picture the player left.
// `reveal` runs from 0 to 1 as the box rises from the bottom edge.
export function drawResumeMenu(frame, model, { choice, model: savedModel, away }, reveal) {
  const data = new Uint8ClampedArray(frame);
  const image = { data };
  const color = model === "cgb";
  const paper = color ? [250, 248, 233] : [211, 227, 162];
  const ink = color ? [35, 31, 58] : [23, 50, 41];
  if (!color && savedModel === "cgb") {
    // This LCD only has four shades.
    for (let i = 0; i < data.length; i += 4) {
      const light = Math.round((data[i] * .3 + data[i + 1] * .59 + data[i + 2] * .11) / 85) / 3;
      for (let channel = 0; channel < 3; channel += 1) {
        data[i + channel] = ink[channel] + (paper[channel] - ink[channel]) * light;
      }
    }
  }
  const top = GAMEBOY_HEIGHT - Math.round(RESUME_MENU_HEIGHT * reveal);
  fillPixelRect(image, 0, top, GAMEBOY_WIDTH, RESUME_MENU_HEIGHT, paper);
  fillPixelRect(image, 1, top + 1, GAMEBOY_WIDTH - 2, RESUME_MENU_HEIGHT - 2, ink);
  fillPixelRect(image, 3, top + 3, GAMEBOY_WIDTH - 6, RESUME_MENU_HEIGHT - 6, paper);
  const elsewhere = savedModel !== model;
  drawPixelText(image, elsewhere ? `RESUME ON ${savedModel === "cgb" ? "GBC" : "DMG"}` : "RESUME", 20, top + 11, ink);
  if (!elsewhere) drawPixelText(image, away, 150, top + 11, ink, 1, "right");
  drawPixelText(image, "POWER ON", 20, top + 28, ink);
  const row = top + (choice === "resume" ? 11 : 28);
  for (let x = 0; x < 4; x += 1) fillPixelRect(image, 10 + x, row + x, 1, 7 - x * 2, ink);
  return data;
}

function drawPixelCartridge(image, model, y = 20) {
  const isColor = model === "cgb";
  const dark = isColor ? [47, 45, 61] : [24, 58, 52];
  const mid = isColor ? [112, 108, 128] : [92, 119, 87];
  const light = isColor ? [232, 232, 224] : [202, 220, 159];
  fillPixelRect(image, 59, y, 42, 30, dark);
  fillPixelRect(image, 61, y + 2, 38, 25, mid);
  fillPixelRect(image, 65, y + 6, 30, 13, light);
  fillPixelRect(image, 70, y + 22, 20, 3, dark);
  fillPixelRect(image, 77, y + 27, 6, 3, dark);
  if (isColor) {
    const colors = [
      [227, 72, 104],
      [117, 91, 176],
      [78, 170, 115],
      [211, 167, 57],
      [63, 125, 180],
    ];
    colors.forEach((color, index) => fillPixelRect(image, 68 + index * 5, y + 10, 3, 5, color));
  } else {
    drawPixelText(image, "GB", 80, y + 9, dark, 1, "center");
  }
}

export function drawWaitingScreen(context, model, tick = 0, glance = undefined) {
  const image = context.createImageData(GAMEBOY_WIDTH, GAMEBOY_HEIGHT);
  drawIdleScene(image, model, fillPixelRect, drawPixelText, tick, glance);
  context.putImageData(image, 0, 0);
}

export function drawBlankScreen(context, model) {
  const image = context.createImageData(GAMEBOY_WIDTH, GAMEBOY_HEIGHT);
  fillPixelScreen(
    image,
    model === "cgb" ? [232, 232, 224] : [202, 220, 159],
  );
  context.putImageData(image, 0, 0);
}

export function drawDropScreen(context, model) {
  const image = context.createImageData(GAMEBOY_WIDTH, GAMEBOY_HEIGHT);
  const isColor = model === "cgb";
  const background = isColor ? [47, 45, 61] : [24, 58, 52];
  const foreground = isColor ? [244, 241, 233] : [202, 220, 159];
  const accent = isColor ? [227, 72, 104] : [111, 142, 94];
  fillPixelScreen(image, background);
  fillPixelRect(image, 5, 5, 150, 2, accent);
  fillPixelRect(image, 5, 137, 150, 2, accent);
  fillPixelRect(image, 5, 5, 2, 134, accent);
  fillPixelRect(image, 153, 5, 2, 134, accent);
  drawPixelCartridge(image, model, 21);
  drawPixelText(image, "RELEASE", 80, 61, foreground, 2, "center");
  drawPixelText(image, "TO LOAD", 80, 82, foreground, 1, "center");
  drawPixelText(image, ".GB / .GBC", 80, 101, accent, 1, "center");
  fillPixelRect(image, 53, 117, 54, 2, foreground);
  context.putImageData(image, 0, 0);
}

export function drawBootScreen(context, model, progress, title) {
  const cgb = model === "cgb";
  const image = context.createImageData(GAMEBOY_WIDTH, GAMEBOY_HEIGHT);
  const background = cgb ? [244, 241, 233] : [202, 220, 159];
  const dark = cgb ? [47, 45, 61] : [28, 68, 60];
  fillPixelScreen(image, background);
  const eased = 1 - Math.pow(1 - Math.min(1, progress / 0.62), 3);
  const y = Math.round(-24 + eased * 86);
  if (cgb) {
    drawPixelText(image, "GAME BOY", 80, y, [77, 100, 180], 2, "center");
    const colorWord = "COLOR";
    const colorPalette = [
      [227, 72, 104],
      [117, 91, 176],
      [78, 170, 115],
      [211, 167, 57],
      [63, 125, 180],
    ];
    [...colorWord].forEach((letter, index) => {
      drawPixelText(image, letter, 65 + index * 6, y + 18, colorPalette[index]);
    });
  } else {
    drawPixelText(image, "GAME BOY", 80, y, dark, 2, "center");
    drawPixelText(image, "DOT MATRIX STEREO", 80, y + 18, dark, 1, "center");
  }
  if (progress > 0.62) {
    drawPixelText(image, "NINTENDO", 80, 99, dark, 1, "center");
    drawPixelText(image, title.slice(0, 18), 80, 116, dark, 1, "center");
  }
  if (progress > 0.9) {
    const fade = Math.min(1, (progress - 0.9) * 10);
    for (let py = 0; py < GAMEBOY_HEIGHT; py += 1) {
      for (let px = 0; px < GAMEBOY_WIDTH; px += 1) {
        if (((px * 3 + py * 5) % 16) / 16 < fade) {
          fillPixelRect(image, px, py, 1, 1, background);
        }
      }
    }
  }
  context.putImageData(image, 0, 0);
}

export function framebufferHasVisibleDetail(frame) {
  if (!frame || frame.length < 16) return false;
  const red = frame[0];
  const green = frame[1];
  const blue = frame[2];
  let detailedSamples = 0;
  // A newly reset core commonly exposes one uniform, uninitialized frame.
  // Sampling a prime pixel stride catches real boot-logo detail without
  // inspecting or changing any emulated state.
  for (let index = 37 * 4; index < frame.length; index += 37 * 4) {
    if (
      Math.abs(frame[index] - red)
      + Math.abs(frame[index + 1] - green)
      + Math.abs(frame[index + 2] - blue)
      > 12
    ) {
      detailedSamples += 1;
      if (detailedSamples >= 8) return true;
    }
  }
  return false;
}
