import { seeded, smooth } from "../../motion/math";

/** Smooth random values between 0 and 1, always the same for the same seed. */
export function makeNoise(seed: number) {
  const values = Float32Array.from({ length: 4096 }, seeded(seed * 7919));
  const at = (i: number, j: number) => values[(i & 63) * 64 + (j & 63)];
  return (x: number, z: number) => {
    const i = Math.floor(x);
    const j = Math.floor(z);
    const a = smooth(0, 1, x - i);
    const b = smooth(0, 1, z - j);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}
