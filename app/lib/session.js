import { getEmbeddedBootROM } from "virtual:gameboy-lab-firmware";
import { GameBoy } from "./gameboy";

export const EMPTY_DIAGNOSTICS = {
  fps: "—",
  presentedFps: "—",
  skippedFps: "0.0",
  frame: 0,
  pc: "0100",
  ly: 0,
  ppu: 0,
  runs: 0,
  audioBuffered: 0,
  audioPeak: 0,
  audioUnderruns: 0,
  audioOverruns: 0,
  audioMode: "off",
  audioSampleRate: 48000,
  audioPlaybackRate: 1,
};

export const EMPTY_INFO = {
  title: "NO CARTRIDGE",
  mapper: "—",
  romSize: 0,
  ramSize: 0,
  checksumValid: false,
  logoValid: false,
  cgb: false,
  battery: false,
  rtc: false,
};

export function createEmulator(model, compatibilityPalette = "auto", audioRate = 48000) {
  const emulator = new GameBoy(model);
  emulator.setCompatibilityPalette(compatibilityPalette);
  emulator.setBootROM(getEmbeddedBootROM(model));
  emulator.setAudioSampleRate(audioRate);
  return emulator;
}
