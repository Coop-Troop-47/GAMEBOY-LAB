export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export const mix = (from, to, t) => from + (to - from) * t;

// Eases in and out between 0 and 1, and stays at the nearer end outside them.
export const smooth = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
