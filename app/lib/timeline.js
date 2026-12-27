import { clamp, mix } from "./numbers.js";

// Only wait for motion that can actually finish. A paused effect or a
// decorative loop on the console must never hold up a queued view change.
export function isActiveMotion(animation) {
  const end = animation.effect?.getComputedTiming().endTime;
  return animation.playState === "running" && animation.playbackRate !== 0 && Number.isFinite(end) && end > 1;
}

// Keyframes read as a timeline: [milliseconds, values, easing to the next].
// The same steps drive a Web Animation and can be read back at any moment, so
// one object can follow another without measuring the page on every frame.
export const EASE = {
  linear: [0, 0, 1, 1],
  in: [0.42, 0, 1, 1],
  inOut: [0.42, 0, 0.58, 1],
  out: [0.15, 0.75, 0.35, 1],
  fall: [0.5, 0, 0.9, 0.6],
  land: [0.12, 0.8, 0.3, 1],
  swing: [0.45, 0, 0.2, 1],
  slam: [0.6, 0, 0.9, 0.6],
  rise: [0.2, 0.5, 0.55, 0.8],
  brake: [0.26, 0.61, 0.36, 1],
};

function ease(name, progress) {
  const [x1, y1, x2, y2] = EASE[name];
  if (progress <= 0 || progress >= 1) return clamp(progress, 0, 1);
  const curve = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 20; i += 1) {
    const middle = (low + high) / 2;
    if (curve(x1, x2, middle) < progress) low = middle;
    else high = middle;
  }
  return curve(y1, y2, (low + high) / 2);
}

export function segmentAt(steps, time) {
  let index = steps.findLastIndex(([start]) => start <= time);
  index = Math.max(0, Math.min(index, steps.length - 2));
  const [start, , easing = "linear"] = steps[index];
  const [end] = steps[index + 1];
  return { from: steps[index], to: steps[index + 1], progress: ease(easing, (time - start) / (end - start)) };
}

export function valuesAt(steps, time) {
  const { from, to, progress } = segmentAt(steps, time);
  return Object.fromEntries(
    Object.entries(from[1]).map(([key, value]) => [key, mix(value, to[1][key], progress)]),
  );
}

// Hold the first and last values for the rest of the duration.
export function keyframes(steps, duration, style) {
  const padded = [...steps];
  if (padded[0][0] > 0) padded.unshift([0, padded[0][1]]);
  if (padded.at(-1)[0] < duration) padded.push([duration, padded.at(-1)[1]]);
  return padded.map(([time, values, easing = "linear"]) => ({
    ...style(values), offset: time / duration, easing: `cubic-bezier(${EASE[easing]})`,
  }));
}
