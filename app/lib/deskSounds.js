import { clamp } from "./numbers";
import { RECIPE_RATE, SOUND_NAMES, isLoop, renderSound, pitchRatio } from "./soundRecipes";

// Desk sounds have their own audio context. The game's one is suspended while
// a drawer holds the game paused, which is when most of these are heard.
const REST_AFTER = 20;
const SIDE = 0.55;

const samples = new Map();
const buffers = new Map();
let context = null;
let output = null;
let volume = 0;
let restTimer = 0;
let busyUntil = 0;

function samplesFor(name) {
  if (!samples.has(name)) samples.set(name, renderSound(name));
  return samples.get(name);
}

// Build the sounds in idle moments so that the first tap costs nothing.
export function prepareDeskSounds() {
  const waiting = [...SOUND_NAMES];
  const later = window.requestIdleCallback ?? ((step) => window.setTimeout(step, 60));
  const step = () => {
    samplesFor(waiting.shift());
    if (waiting.length) later(step);
  };
  later(step);
}

function rest() {
  window.clearTimeout(restTimer);
  if (!context || context.state !== "running") return;
  const wait = busyUntil + REST_AFTER - context.currentTime;
  if (wait <= 0) context.suspend().catch(() => {});
  else restTimer = window.setTimeout(rest, wait * 1000);
}

// Returns null while sounds are off or the browser would refuse to play them.
function wake() {
  if (!volume || document.hidden || window.navigator.userActivation?.hasBeenActive === false) return null;
  if (!context) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    try {
      context = new AudioContext({ latencyHint: "interactive" });
    } catch {
      return null;
    }
    // Several parts can land together. Hold the total below clipping.
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.08;
    output = context.createGain();
    output.gain.value = volume;
    output.connect(limiter).connect(context.destination);
  }
  if (context.state !== "running") context.resume().then(rest, () => {});
  return context;
}

export function setDeskVolume(next) {
  // About 4 dB more gain for short effects against sustained game audio.
  volume = next * 1.6;
  if (output) output.gain.setTargetAtTime(volume, context.currentTime, 0.01);
}

function sideOf(at) {
  const rect = at?.getBoundingClientRect?.();
  const x = rect ? rect.left + rect.width / 2 : at?.x;
  if (!Number.isFinite(x)) return 0;
  return Math.max(-1, Math.min(1, x / window.innerWidth * 2 - 1)) * SIDE;
}

function voice(name, { at, note = 0 }) {
  if (!buffers.has(name)) {
    const data = samplesFor(name);
    const buffer = context.createBuffer(1, data.length, RECIPE_RATE);
    buffer.copyToChannel(data, 0);
    buffers.set(name, buffer);
  }
  const source = context.createBufferSource();
  source.buffer = buffers.get(name);
  source.loop = isLoop(name);
  source.playbackRate.value = pitchRatio(note);
  const gain = context.createGain();
  source.connect(gain);
  if (context.createStereoPanner) {
    const side = context.createStereoPanner();
    side.pan.value = sideOf(at);
    gain.connect(side).connect(output);
  } else {
    gain.connect(output);
  }
  source.onended = () => gain.disconnect();
  return { source, gain: gain.gain };
}

function busyFor(seconds) {
  busyUntil = Math.max(busyUntil, context.currentTime + seconds);
}

// Ends a sound early, including one that has not started yet.
function stopper({ source, gain }) {
  return () => {
    const now = context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0, now, 0.008);
    source.stop(now + 0.05);
  };
}

// `at` is an element or point on the page, `delay` is in milliseconds and `note`
// moves the sound up or down in semitones. No two taps of a real thing are quite
// the same, so neither are these.
export function playSound(name, { at, delay = 0, note = 0, loudness = 1 } = {}) {
  if (!wake()) return () => {};
  const sound = voice(name, { at, note: note + Math.random() * 1.4 - 0.7 });
  const { source, gain } = sound;
  gain.value = loudness * (0.82 + Math.random() * 0.18);
  source.start(context.currentTime + delay / 1000);
  busyFor(delay / 1000 + source.buffer.duration / source.playbackRate.value);
  return stopper(sound);
}

// Play a held sound through `steps` of [loudness from 0 to 1, note], spread
// evenly over `duration` milliseconds, after `delay`. It glides, as anything with weight does.
export function playAlong(name, steps, duration, { at, delay = 0, loudness = 1 } = {}) {
  if (duration < 20 || !wake()) return () => {};
  const sound = voice(name, { at });
  const { source, gain } = sound;
  const start = context.currentTime + delay / 1000;
  const seconds = duration / 1000;
  steps.forEach(([level, note], i) => {
    const time = start + seconds * i / steps.length;
    const how = i ? "linearRampToValueAtTime" : "setValueAtTime";
    gain[how](clamp(level, 0, 1) * loudness, time);
    source.playbackRate[how](pitchRatio(note), time);
  });
  // The end fades for a moment, so it never ends in a pop.
  gain.setTargetAtTime(0, start + seconds - 0.012, 0.003);
  source.start(start);
  source.stop(start + seconds);
  busyFor(delay / 1000 + seconds);
  return stopper(sound);
}

// A drawer runs over this many joints between shut and open, and its runners
// sing higher the faster it goes.
const JOINTS = 8;
export const jointAt = (opened) => Math.floor(opened * JOINTS);
export const runnerNote = (speed) => clamp(speed, 0, 1) * 4;

// Something being dragged by hand. It is only heard while it moves.
export function holdSound(name, { at, loudness = 1 } = {}) {
  let held = null;
  return {
    move(speed, note) {
      if (!wake()) return;
      if (!held) {
        held = voice(name, { at });
        held.gain.value = 0;
        held.source.start();
      }
      const now = context.currentTime;
      held.gain.cancelScheduledValues(now);
      held.gain.setTargetAtTime(clamp(speed, 0, 1) * loudness, now, 0.004);
      held.gain.setTargetAtTime(0, now + 0.05, 0.02);
      held.source.playbackRate.setTargetAtTime(pitchRatio(note), now, 0.015);
      busyFor(1);
    },
    stop() {
      if (held) stopper(held)();
      held = null;
    },
  };
}
