import { GAMEBOY_HEIGHT, GAMEBOY_WIDTH } from "./gameboy.js";
import { safeFileStem } from "./download.js";

export const PICTURE_SCALE = 6;
export const CLIP_SCALE = 4;
export const CLIP_LIMIT_MS = 30_000;

// MP4 opens in the most places, so use it wherever the browser can write it.
const CLIP_FORMATS = [
  ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "mp4"],
  ["video/mp4;codecs=avc1.42E01F,opus", "mp4"],
  ["video/webm;codecs=vp9,opus", "webm"],
  ["video/webm;codecs=vp8,opus", "webm"],
  ["video/webm", "webm"],
  ["video/mp4", "mp4"],
];

export function clipFormat(Recorder = globalThis.MediaRecorder) {
  if (!Recorder?.isTypeSupported) return null;
  const format = CLIP_FORMATS.find(([type]) => Recorder.isTypeSupported(type));
  return format ? { type: format[0], extension: format[1] } : null;
}

export function captureName(game, extension, when = new Date()) {
  const two = (value) => String(value).padStart(2, "0");
  const day = [when.getFullYear(), two(when.getMonth() + 1), two(when.getDate())].join("-");
  const time = [when.getHours(), when.getMinutes(), when.getSeconds()].map(two).join("");
  return `${safeFileStem(game).replace(/-+/g, "-")}-${day}-${time}.${extension}`;
}

export function formatClipTime(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// The same contrast the LCD shader applies in Sharp mode.
export function applyDmgContrast(frame, contrast, output) {
  const pivot = [0.65 * 255, 0.72 * 255, 0.455 * 255];
  for (let i = 0; i < frame.length; i += 4) {
    for (let channel = 0; channel < 3; channel += 1) {
      output[i + channel] = (frame[i + channel] - pivot[channel]) * contrast + pivot[channel];
    }
    output[i + 3] = 255;
  }
}

// Draws game frames at a whole-number scale, without the LCD grid, ghosting or
// the console around them.
export class CleanScreen {
  constructor(scale) {
    this.native = document.createElement("canvas");
    this.native.width = GAMEBOY_WIDTH;
    this.native.height = GAMEBOY_HEIGHT;
    this.nativeContext = this.native.getContext("2d", { alpha: false });
    this.image = this.nativeContext.createImageData(GAMEBOY_WIDTH, GAMEBOY_HEIGHT);
    this.canvas = document.createElement("canvas");
    this.canvas.width = GAMEBOY_WIDTH * scale;
    this.canvas.height = GAMEBOY_HEIGHT * scale;
    this.context = this.canvas.getContext("2d", { alpha: false });
    this.context.imageSmoothingEnabled = false;
  }

  draw(frame, model, dmgContrast) {
    if (model === "dmg") applyDmgContrast(frame, dmgContrast, this.image.data);
    else this.image.data.set(frame);
    this.nativeContext.putImageData(this.image, 0, 0);
    this.context.drawImage(this.native, 0, 0, this.canvas.width, this.canvas.height);
  }

  toPicture() {
    return new Promise((resolve, reject) => {
      this.canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("No picture")), "image/png");
    });
  }
}
