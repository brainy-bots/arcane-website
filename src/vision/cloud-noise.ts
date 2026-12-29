/** A block of noise that repeats without a seam: red is round and puffy, green is smooth. */
import { seeded } from "../motion/math";
import type { GL } from "./gl";

const SIZE = 48;

export function cloudNoise(gl: GL) {
  const random = seeded(4711);
  const smoothAt = (cells: number) => {
    const values = Float32Array.from({ length: cells ** 3 }, random);
    const get = (x: number, y: number, z: number) => values[(x % cells) + (y % cells) * cells + (z % cells) * cells * cells];
    return (x: number, y: number, z: number) => {
      const [fx, fy, fz] = [x, y, z].map((v) => v * cells);
      const [i, j, k] = [Math.floor(fx), Math.floor(fy), Math.floor(fz)];
      const [u, v, w] = [fx - i, fy - j, fz - k].map((t) => t * t * (3 - 2 * t));
      const line = (b: number, c: number) => get(i, b, c) * (1 - u) + get(i + 1, b, c) * u;
      const plane = (c: number) => line(j, c) * (1 - v) + line(j + 1, c) * v;
      return plane(k) * (1 - w) + plane(k + 1) * w;
    };
  };
  /** How near the closest of some scattered points is. */
  const puffAt = (cells: number) => {
    const points = Float32Array.from({ length: cells ** 3 * 3 }, random);
    return (x: number, y: number, z: number) => {
      const [fx, fy, fz] = [x * cells, y * cells, z * cells];
      const [i, j, k] = [Math.floor(fx), Math.floor(fy), Math.floor(fz)];
      let best = 9;
      for (let c = k - 1; c <= k + 1; c++) for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
        const at = (((a + cells) % cells) + ((b + cells) % cells) * cells + ((c + cells) % cells) * cells * cells) * 3;
        const d = (a + points[at] - fx) ** 2 + (b + points[at + 1] - fy) ** 2 + (c + points[at + 2] - fz) ** 2;
        if (d < best) best = d;
      }
      return 1 - Math.min(1, Math.sqrt(best));
    };
  };
  const [s1, s2, s3, p1, p2] = [smoothAt(4), smoothAt(8), smoothAt(16), puffAt(4), puffAt(9)];
  const red = new Float32Array(SIZE ** 3);
  const green = new Float32Array(SIZE ** 3);
  let n = 0;
  for (let z = 0; z < SIZE; z++) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, n++) {
    const p = [x / SIZE, y / SIZE, z / SIZE] as const;
    green[n] = s1(...p) * 0.55 + s2(...p) * 0.3 + s3(...p) * 0.15;
    red[n] = p1(...p) * 0.5 + p2(...p) * 0.22 + green[n] * 0.45;
  }
  const data = new Uint8Array(SIZE ** 3 * 2);
  [red, green].forEach((values, channel) => {
    let [low, high] = [9, -9];
    for (const v of values) (low = Math.min(low, v)), (high = Math.max(high, v));
    values.forEach((v, i) => (data[i * 2 + channel] = ((v - low) / (high - low)) * 255));
  });
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, SIZE, SIZE, SIZE, 0, gl.RG, gl.UNSIGNED_BYTE, data);
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, filter, gl.LINEAR);
  return texture;
}
