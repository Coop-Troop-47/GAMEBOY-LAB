import { GAMEBOY_HEIGHT, GAMEBOY_WIDTH } from "./gameboy";
import { keepPicture } from "./render/art";

let last = 0;

async function pixelsOf(source) {
  const picture = new window.Image();
  picture.src = source;
  await picture.decode();
  const sheet = Object.assign(document.createElement("canvas"), { width: GAMEBOY_WIDTH, height: GAMEBOY_HEIGHT });
  const ink = sheet.getContext("2d", { willReadFrequently: true });
  ink.drawImage(picture, 0, 0);
  return ink.getImageData(0, 0, GAMEBOY_WIDTH, GAMEBOY_HEIGHT).data;
}

// The plain pictures saves are kept with, as the console's screen `lcd` shows them:
// dots and all when it has them. `width` is how many pixels across they are seen.
export function screenPictures(lcd, width) {
  const shown = new Map();
  const asked = new Set(), coming = new Map();
  const show = (sources, frames) => {
    const sheets = lcd?.develop(frames, width);
    sources.forEach((source, i) => shown.set(source, sheets ? keepPicture(`screen-${last += 1}`, sheets[i]) : source));
  };
  return {
    of: (source) => shown.get(source),
    // The moment that is on the screen now, ready in the next frame. Resolves then, or is
    // null if it is ready already.
    now(source) {
      if (!source || shown.has(source)) return null;
      if (!coming.has(source)) {
        const frames = lcd?.lastFrame ? [{ pixels: lcd.lastFrame.slice(), model: lcd.model }] : [];
        coming.set(source, new Promise((resolve) => {
          window.requestAnimationFrame(() => {
            show([source], frames);
            resolve();
          });
        }));
      }
      return coming.get(source);
    },
    // Resolves once there is something new to show, or is null if there won't be.
    load(saves) {
      const missing = saves.filter(({ preview }) => preview && !shown.has(preview) && !asked.has(preview));
      if (!missing.length) return null;
      for (const { preview } of missing) asked.add(preview);
      return Promise.all(missing.map(({ preview, model }) => pixelsOf(preview)
        .then((pixels) => ({ preview, pixels: lcd ? lcd.corrected(pixels, model) : pixels, model }), () => null)))
        .then((frames) => {
          const good = frames.filter(Boolean);
          show(good.map(({ preview }) => preview), good);
        });
    },
  };
}
