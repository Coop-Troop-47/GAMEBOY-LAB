// Every desk sound is built in code from the Game Boy's own voices: a pulse
// wave, a 32-step wave and a noise shift register, each with 16 volume levels.
// They are put together the way a real mechanism is. A contact is a burst of
// noise, the part it hits rings briefly at a few unrelated pitches, and loose
// pieces rattle afterwards. Nothing plays a tune, and there are no recordings.
// Nothing in this file touches the browser.
export const RECIPE_RATE = 44100;
// Average several points for each sample, or the hard edges would whistle.
const OVERSAMPLE = 8;
// The hardware fades 64 times a second, but a real snap is over before the
// first of those steps. This is the one place the voices are faster than it.
const FADE_STEPS = 1024;

// How much faster a sound plays when it moves up this many semitones.
export const pitchRatio = (semitones) => 2 ** (semitones / 12);

// The pulse and wave voices can only hold some pitches. Use the nearest one.
const pitch = (hertz) => 131072 / Math.max(1, Math.round(131072 / hertz));

const pulse = (duty) => () => (phase) => phase % 1 < duty ? 1 : -1;
// A triangle in 32 steps of 16 levels, for weight.
const wave = () => (phase) => {
  const step = Math.floor(phase % 1 * 32);
  return (step < 16 ? step : 31 - step) / 7.5 - 1;
};
// A long register hisses. A short one repeats quickly and rings like metal.
const noise = (short) => () => {
  let register = 0x7fff;
  let clock = 0;
  return (phase) => {
    for (; clock < phase; clock += 1) {
      const bit = (register ^ (register >> 1)) & 1;
      register = (register >> 1) | (bit << 14);
      if (short) register = (register & ~0x40) | (bit << 6);
    }
    return register & 1 ? -1 : 1;
  };
};

const WEIGHT = wave;
const PLASTIC = pulse(0.5);
const THIN = pulse(0.125);
const CONTACT = noise(false);
const METAL = noise(true);

// One voice, struck once. Times are in milliseconds and `fade` is how long it
// takes to lose about two thirds of its loudness. `speed` is a pitch in hertz,
// or steps a second for noise. `bend` moves it, in octaves a second.
function strike(out, voice, at, speed, volume, fade = Infinity, bend = 0) {
  const sound = voice();
  const start = Math.round(at / 1000 * RECIPE_RATE);
  const base = voice === CONTACT || voice === METAL ? speed : pitch(speed);
  let phase = 0;
  for (let i = start; i < out.length; i += 1) {
    const time = (i - start) / RECIPE_RATE;
    const level = Math.round(volume * Math.exp(-Math.floor(time * FADE_STEPS) / FADE_STEPS * 1000 / fade));
    if (!level) break;
    const move = base * 2 ** (bend * time) / RECIPE_RATE / OVERSAMPLE;
    let sum = 0;
    for (let n = 0; n < OVERSAMPLE; n += 1) {
      sum += sound(phase);
      phase += move;
    }
    out[i] += sum / OVERSAMPLE * level / 15;
  }
}

// Something hitting something else, as a list of voices struck together.
const hit = (at, ...parts) => (out) => parts.forEach(([voice, ...rest]) => strike(out, voice, at, ...rest));

// Uneven, but the same every time the sound is built.
function createUnevenness(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

// Two surfaces dragging. They stick and slip, so it is really a run of tiny
// contacts. Each pair is a value at the start and at the end.
const scrape = ({ from = 0, to, every, speed, volume, fade = 2.5, seed = 11 }) => (out) => {
  const uneven = createUnevenness(seed);
  const between = ([a, b], t) => a + (b - a) * t;
  for (let at = from; at < to;) {
    const t = (at - from) / (to - from);
    strike(out, CONTACT, at, between(speed, t) * (0.7 + 0.6 * uneven()), between(volume, t) * (0.45 + 0.55 * uneven()), fade);
    at += between(every, t) * (0.6 + 0.8 * uneven());
  }
};

const all = (...parts) => (out) => parts.forEach((part) => part(out));

// A held sound. It runs on a little, and the extra fades into the beginning so
// that it repeats without a seam.
const BLEND = Math.round(0.03 * RECIPE_RATE);
const held = (seconds, ...parts) => ({
  loop: true,
  seconds,
  make: (out) => {
    const longer = new Float32Array(out.length + BLEND);
    all(...parts)(longer);
    out.set(longer.subarray(0, out.length));
    for (let i = 0; i < BLEND; i += 1) out[i] += (longer[out.length + i] - out[i]) * (1 - i / BLEND);
  },
});

// `level` is the loudest point of the finished sound. `soft` is where its top end
// starts to roll off, in hertz, for things that are cushioned.
const RECIPES = {
  // Console buttons play over the game, so they are short and quiet. Each one is a
  // soft rubber dome: it squashes, gives way and pushes back, and never clicks.
  padDown: { seconds: 0.09, level: 0.2, soft: 1100, make: all(
    hit(0, [CONTACT, 5000, 6, 9]),
    hit(11, [WEIGHT, 205, 13, 15, -3], [WEIGHT, 430, 6, 9], [CONTACT, 6000, 5, 6]),
  ) },
  padUp: { seconds: 0.055, level: 0.09, soft: 1200, make: hit(0, [WEIGHT, 330, 9, 10, 3], [CONTACT, 6000, 6, 6]) },
  buttonDown: { seconds: 0.09, level: 0.2, soft: 1400, make: all(
    hit(0, [CONTACT, 7000, 6, 8]),
    hit(10, [WEIGHT, 262, 13, 13, -3], [WEIGHT, 550, 6, 8], [CONTACT, 8000, 5, 5]),
  ) },
  buttonUp: { seconds: 0.05, level: 0.1, soft: 1500, make: hit(0, [WEIGHT, 415, 9, 9, 3], [CONTACT, 8000, 6, 5]) },
  rubberDown: { seconds: 0.1, level: 0.2, soft: 900, make: all(
    hit(0, [CONTACT, 4000, 6, 11]),
    hit(13, [WEIGHT, 160, 14, 17, -3], [WEIGHT, 345, 6, 11], [CONTACT, 5000, 5, 7]),
  ) },
  rubberUp: { seconds: 0.06, level: 0.09, soft: 1000, make: hit(0, [WEIGHT, 255, 9, 12, 3], [CONTACT, 5000, 6, 7]) },

  // The everyday click: a soft key, with a light leaf before it bottoms out.
  key: { seconds: 0.07, level: 0.2, soft: 3200, make: all(
    hit(0, [THIN, 2600, 4, 1.8], [CONTACT, 60000, 7, 1]),
    hit(14, [WEIGHT, 365, 8, 8], [PLASTIC, 730, 6, 5], [CONTACT, 24000, 8, 2.4]),
  ) },
  // A sprung lever: it slides, flips over and settles.
  switchOn: { seconds: 0.11, level: 0.32, make: all(
    scrape({ to: 24, every: [6, 3], speed: [16000, 30000], volume: [3, 6], fade: 1.5 }),
    hit(28, [WEIGHT, 330, 12, 9], [PLASTIC, 880, 9, 6], [THIN, 2750, 7, 3.5], [CONTACT, 70000, 14, 1.8]),
    hit(39, [PLASTIC, 1240, 4, 3], [CONTACT, 50000, 6, 1.2]),
    hit(47, [CONTACT, 50000, 3, 1]),
  ) },
  switchOff: { seconds: 0.11, level: 0.32, make: all(
    scrape({ to: 20, every: [3, 6], speed: [26000, 14000], volume: [6, 3], fade: 1.5, seed: 23 }),
    hit(24, [WEIGHT, 245, 13, 11], [PLASTIC, 590, 9, 8], [THIN, 1980, 6, 3.5], [CONTACT, 34000, 14, 2.2]),
    hit(37, [PLASTIC, 810, 4, 3], [CONTACT, 30000, 6, 1.4]),
  ) },
  // One tooth of a ratchet.
  notch: { seconds: 0.03, level: 0.2, make: hit(0, [THIN, 2430, 7, 2], [PLASTIC, 960, 6, 2.6], [CONTACT, 80000, 13, 0.9]) },
  // A drawer's roller going over a joint.
  tick: { seconds: 0.045, level: 0.09, soft: 2400, make: hit(0, [WEIGHT, 540, 9, 5], [CONTACT, 20000, 7, 2]) },

  // Cartridges are hollow plastic with a loose board inside.
  lift: { seconds: 0.13, level: 0.27, make: all(
    scrape({ to: 40, every: [5, 7], speed: [30000, 40000], volume: [6, 2], fade: 2, seed: 5 }),
    hit(6, [PLASTIC, 870, 9, 8], [PLASTIC, 1430, 6, 5], [CONTACT, 40000, 11, 2.2]),
    hit(38, [PLASTIC, 1060, 5, 5], [CONTACT, 60000, 6, 1.4]),
    hit(61, [CONTACT, 70000, 4, 1]),
  ) },
  drop: { seconds: 0.22, level: 0.45, make: all(
    hit(0, [WEIGHT, 192, 14, 20], [PLASTIC, 645, 8, 11], [PLASTIC, 1135, 5, 7], [CONTACT, 28000, 13, 3.5]),
    hit(58, [PLASTIC, 690, 6, 8], [PLASTIC, 1210, 4, 5], [CONTACT, 34000, 8, 2]),
    hit(94, [PLASTIC, 715, 4, 6], [CONTACT, 36000, 5, 1.6]),
    hit(116, [CONTACT, 40000, 3, 1.4]),
  ) },
  // Down the guides, tighter and tighter, until the contacts grip.
  insert: { seconds: 0.26, level: 0.3, make: all(
    scrape({ to: 236, every: [12, 4.5], speed: [15000, 34000], volume: [4, 11], fade: 3 }),
    hit(238, [PLASTIC, 1480, 7, 4], [CONTACT, 60000, 11, 1.8]),
  ) },
  // Home: the click of the slot, the shell meeting the console, then a rattle.
  seat: { seconds: 0.32, level: 0.72, make: all(
    hit(0, [PLASTIC, 1250, 6, 4], [THIN, 2870, 6, 3], [CONTACT, 90000, 12, 1.4]),
    hit(15, [WEIGHT, 104, 15, 42], [WEIGHT, 187, 10, 26], [PLASTIC, 433, 7, 13], [PLASTIC, 910, 4, 8], [CONTACT, 16000, 13, 5]),
    hit(62, [METAL, 120000, 3, 9], [PLASTIC, 1140, 3, 5], [CONTACT, 50000, 5, 1.5]),
    hit(91, [CONTACT, 60000, 4, 1.2]),
    hit(109, [CONTACT, 60000, 2, 1.2]),
  ) },
  unseat: { seconds: 0.24, level: 0.45, make: all(
    hit(0, [THIN, 2300, 5, 2.5], [CONTACT, 70000, 11, 1.4]),
    hit(13, [WEIGHT, 238, 13, 17], [PLASTIC, 780, 7, 9], [PLASTIC, 1490, 4, 5], [CONTACT, 30000, 12, 3]),
    scrape({ from: 30, to: 205, every: [5, 13], speed: [34000, 16000], volume: [7, 2], fade: 2.5, seed: 31 }),
  ) },
  // A catch lets go of a spring, which throws the cartridge up the guides.
  eject: { seconds: 0.4, level: 0.52, make: all(
    hit(0, [PLASTIC, 1350, 7, 4], [CONTACT, 100000, 13, 1.2]),
    hit(12, [METAL, 150000, 7, 38, -1.5], [WEIGHT, 225, 13, 20], [PLASTIC, 560, 7, 11], [CONTACT, 24000, 12, 3.5]),
    scrape({ from: 34, to: 190, every: [4, 9], speed: [38000, 22000], volume: [9, 4], fade: 2.5, seed: 47 }),
    hit(204, [PLASTIC, 880, 8, 8], [PLASTIC, 1420, 5, 5], [CONTACT, 44000, 10, 2]),
    hit(243, [PLASTIC, 1010, 4, 5], [CONTACT, 50000, 5, 1.4]),
    hit(268, [CONTACT, 50000, 3, 1.2]),
  ) },
  // A hand stamp: the spring gives, the plate lands, the handle comes back.
  saved: { seconds: 0.32, level: 0.5, make: all(
    scrape({ to: 52, every: [7, 4], speed: [24000, 44000], volume: [3, 6], fade: 1.8, seed: 61 }),
    hit(58, [WEIGHT, 132, 15, 28], [PLASTIC, 520, 8, 11], [PLASTIC, 1180, 4, 6], [CONTACT, 15000, 13, 5]),
    hit(168, [METAL, 130000, 5, 16], [PLASTIC, 1520, 6, 4], [CONTACT, 80000, 10, 1.3]),
    hit(187, [PLASTIC, 960, 5, 5], [CONTACT, 40000, 6, 1.5]),
  ) },

  // A whole console, with its batteries, meeting the desk and bouncing.
  land: { seconds: 0.45, level: 0.85, make: all(
    hit(0, [WEIGHT, 88, 15, 60, -1], [WEIGHT, 163, 11, 34], [PLASTIC, 418, 7, 15], [PLASTIC, 955, 4, 8], [CONTACT, 14000, 14, 7]),
    hit(16, [METAL, 110000, 3, 12], [CONTACT, 40000, 6, 2]),
    hit(124, [WEIGHT, 108, 8, 30], [PLASTIC, 455, 5, 11], [CONTACT, 20000, 8, 3.5]),
    hit(181, [PLASTIC, 505, 3, 9], [METAL, 120000, 2, 9], [CONTACT, 28000, 5, 2]),
    hit(211, [CONTACT, 32000, 3, 1.6]),
  ) },
  // A console coming down flat after a flip. The whole back slaps the desk, then it
  // rocks onto one edge and the other.
  slap: { seconds: 0.4, level: 0.8, make: all(
    hit(0, [WEIGHT, 101, 15, 46, -1], [WEIGHT, 196, 12, 24], [PLASTIC, 465, 8, 12], [PLASTIC, 1080, 5, 6], [CONTACT, 22000, 15, 5]),
    hit(9, [METAL, 115000, 3, 10], [CONTACT, 50000, 7, 1.8]),
    hit(140, [WEIGHT, 128, 7, 20], [PLASTIC, 520, 5, 9], [CONTACT, 26000, 8, 2.8]),
    hit(280, [PLASTIC, 575, 3, 7], [CONTACT, 32000, 4, 1.8]),
  ) },
  // Air moving past something flat.
  air: { level: 0.3, soft: 1000, ...held(1, hit(0, [CONTACT, 16000, 12])) },
  // A drawer meeting a cushioned stop.
  stop: { seconds: 0.2, level: 0.38, soft: 1600, make: hit(0, [WEIGHT, 124, 14, 30], [PLASTIC, 310, 6, 15], [CONTACT, 12000, 9, 6]) },
  // Mostly a smooth glide, with a little of the surface left in it.
  rail: { level: 0.075, soft: 2000, ...held(1,
    hit(0, [CONTACT, 9000, 7]),
    scrape({ to: 1030, every: [4, 4], speed: [9000, 9000], volume: [4, 4], fade: 4, seed: 71 }),
  ) },

  // Label plates turning over: a pin lets go, then the plate slaps its stop. One
  // on its own, and a whole board of small ones.
  plate: { seconds: 0.05, level: 0.15, make: all(
    hit(0, [THIN, 1720, 6, 2], [CONTACT, 70000, 9, 1]),
    hit(8, [PLASTIC, 930, 7, 4], [CONTACT, 38000, 8, 1.8]),
  ) },
  plates: { level: 0.17, ...held(0.5,
    scrape({ to: 530, every: [6, 6], speed: [42000, 42000], volume: [13, 13], fade: 1.6, seed: 113 }),
    scrape({ to: 530, every: [17, 17], speed: [16000, 16000], volume: [9, 9], fade: 3, seed: 127 }),
  ) },

  // Taking the console apart. Bigger parts sound lower.
  release: { seconds: 0.09, level: 0.34, make: all(
    scrape({ to: 15, every: [5, 3], speed: [30000, 50000], volume: [4, 7], fade: 1.2, seed: 83 }),
    hit(18, [PLASTIC, 1160, 8, 6], [THIN, 2650, 7, 3], [METAL, 150000, 3, 10], [CONTACT, 90000, 14, 1.4]),
    hit(34, [PLASTIC, 1530, 3, 4], [CONTACT, 70000, 5, 1]),
  ) },
  fit: { seconds: 0.12, level: 0.42, make: all(
    hit(0, [WEIGHT, 262, 13, 15], [PLASTIC, 615, 7, 9], [CONTACT, 24000, 12, 3]),
    hit(17, [PLASTIC, 1390, 6, 4], [THIN, 2920, 6, 2.5], [CONTACT, 90000, 11, 1.2]),
    hit(41, [CONTACT, 60000, 3, 1]),
  ) },
  // Steel jaws, closing on plastic and springing open again.
  grab: { seconds: 0.14, level: 0.38, make: all(
    hit(0, [METAL, 140000, 9, 17], [THIN, 1870, 6, 9], [CONTACT, 60000, 13, 1.8]),
    hit(13, [WEIGHT, 208, 12, 15], [METAL, 118000, 5, 12], [CONTACT, 28000, 10, 2.5]),
    hit(36, [METAL, 140000, 3, 7], [CONTACT, 50000, 4, 1.2]),
  ) },
  letGo: { seconds: 0.11, level: 0.26, make: all(
    hit(0, [PLASTIC, 1240, 6, 5], [CONTACT, 80000, 11, 1.4]),
    hit(9, [METAL, 165000, 7, 20, 1], [CONTACT, 50000, 7, 1.8]),
  ) },
  // A small geared servo: the motor, its gear teeth and a dry bearing. Every
  // pitch fits the loop a whole number of times.
  motor: { level: 0.13, ...held(0.5,
    hit(0, [PLASTIC, 186, 4], [THIN, 1116, 3], [THIN, 1674, 2]),
    scrape({ to: 530, every: [5.4, 5.4], speed: [30000, 30000], volume: [12, 12], fade: 3, seed: 97 }),
  ) },
};

// Round off the top end, twice over. A loop goes around once first, so that its
// beginning follows on from its end.
function cushion(out, soft, loop) {
  const follow = 1 - Math.exp(-2 * Math.PI * soft / RECIPE_RATE);
  let once = 0;
  let twice = 0;
  for (let i = loop ? -out.length : 0; i < out.length; i += 1) {
    once += (out[i < 0 ? i + out.length : i] - once) * follow;
    twice += (once - twice) * follow;
    if (i >= 0) out[i] = twice;
  }
}

export const SOUND_NAMES = Object.keys(RECIPES);
export const isLoop = (name) => Boolean(RECIPES[name].loop);

export function renderSound(name) {
  const { seconds, level, loop, soft, make } = RECIPES[name];
  const out = new Float32Array(Math.round(seconds * RECIPE_RATE));
  make(out);
  if (soft) cushion(out, soft, loop);

  // Centre the wave, the way the console's output does. A repeated sound only
  // needs its average removed, and must not change from one end to the other.
  let peak = 0;
  if (loop) {
    const middle = out.reduce((sum, sample) => sum + sample, 0) / out.length;
    for (let i = 0; i < out.length; i += 1) out[i] -= middle;
  } else {
    let before = 0;
    let centred = 0;
    for (let i = 0; i < out.length; i += 1) {
      centred = 0.996 * (centred + out[i] - before);
      before = out[i];
      out[i] = centred;
    }
  }
  for (const sample of out) peak = Math.max(peak, Math.abs(sample));
  for (let i = 0; i < out.length; i += 1) {
    const edge = loop ? 1 : Math.min(1, i / 8, (out.length - 1 - i) / 130);
    out[i] *= level / peak * edge;
  }
  return out;
}
