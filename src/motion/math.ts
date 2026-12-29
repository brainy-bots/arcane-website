export const TAU = Math.PI * 2;

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

/** 0 below `from`, 1 above `to`, and a soft curve in between. */
export const smooth = (from: number, to: number, v: number) => {
  const u = clamp((v - from) / (to - from));
  return u * u * (3 - 2 * u);
};

/** A bell-shaped random number around 0. */
export const spread = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;

/** Random numbers that repeat for the same seed. */
export const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
