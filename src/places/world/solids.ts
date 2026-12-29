/** Things to build a place from. */
import { TAU } from "../../motion/math";
import type { Pen, Point3, Solid } from "./types";

interface Box {
  x: number;
  z: number;
  w: number;
  d: number;
  y: number;
  h: number;
  battlements?: boolean;
  /** Rows of stone on the front. */
  rows?: boolean;
  tone?: number;
}

/** A box with its front to the viewer. x and z are its middle. */
export function box({ x, z, w, d, y, h, battlements, rows = true, tone = 0.27 }: Box): Solid {
  const x0 = x - w / 2;
  const x1 = x + w / 2;
  const z0 = z - d / 2;
  const z1 = z + d / 2;
  const top = y + h;
  return {
    z,
    draw(pen) {
      const side = x > 0 ? x0 : x1;
      pen.face([[side, y, z0], [side, y, z1], [side, top, z1], [side, top, z0]], tone * 0.48);
      pen.face([[x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1]], tone * 1.22);
      pen.face([[x0, y, z0], [x1, y, z0], [x1, top, z0], [x0, top, z0]], tone);
      if (rows && !pen.drawing) for (let r = y + 1; r < top; r++) pen.line([[x0, r, z0], [x1, r, z0]], tone * 0.6);
      if (!battlements) return;
      const teeth = Math.max(2, Math.round(w / 1.5));
      for (let i = 0; i < teeth; i++) {
        const a = x0 + (w * (i + 0.12)) / teeth;
        const c = x0 + (w * (i + 0.62)) / teeth;
        pen.face([[a, top, z0], [c, top, z0], [c, top + 0.9, z0], [a, top + 0.9, z0]], tone * 1.22);
      }
    },
  };
}

interface Tower {
  x: number;
  z: number;
  y: number;
  h: number;
  /** Radius at the bottom, and at the top if it is another one. A top of 0 makes a cone. */
  r: number;
  top?: number;
  sides?: number;
  tone?: number;
  rows?: number;
  /** For each corner, what is left of the height, 0 to 1. For broken towers. */
  left?: (corner: number) => number;
  /** Stone all through, so that a break shows no inside. */
  full?: boolean;
}

/** A round tower or column with flat sides, lit from the left. */
export function tower({ x, z, y, h, r, top = r, sides = 12, tone = 0.3, rows = 0, left = () => 1, full }: Tower): Solid {
  const corner = (i: number, u: number): Point3 => {
    const a = (i / sides) * TAU;
    const radius = r + (top - r) * u;
    return [x + Math.cos(a) * radius, y + h * u, z + Math.sin(a) * radius];
  };
  const faces = Array.from({ length: sides }, (_, i) => {
    const a = ((i + 0.5) / sides) * TAU;
    const facing = Math.cos(a) * -x + Math.sin(a) * -(z + 20); // the viewer stands at about 0, -20
    return { i, facing, lit: 0.35 + 0.65 * Math.max(0, -Math.cos(a) * 0.75 - Math.sin(a) * 0.5) };
  }).sort((a, b) => a.facing - b.facing);
  return {
    z,
    draw(pen) {
      const last = faces.findIndex(({ facing }) => facing > 0);
      for (const [n, { i, facing, lit }] of faces.entries()) {
        if (full && n === last) pen.face(faces.map((_, k) => corner(k, left(k))), tone * 1.35);
        if (full && facing <= 0) continue;
        const a = left(i);
        const b = left((i + 1) % sides);
        if (facing <= 0 && a === 1 && b === 1) continue; // only a broken tower shows its inside
        const middle = corner(i + 0.5, (a + b) / 2 - (a === b ? 0 : 0.04));
        pen.face([corner(i, 0), corner(i + 1, 0), corner(i + 1, b), middle, corner(i, a)], facing > 0 ? tone * lit * 1.5 : tone * 0.3);
        if (facing <= 0 || pen.drawing) continue;
        for (let k = 1; k < rows; k++) {
          const u = k / rows;
          if (u < Math.min(a, b)) pen.line([corner(i, u), corner(i + 1, u)], tone * 0.35);
        }
      }
    },
  };
}

interface House {
  x: number;
  z: number;
  y: number;
  w: number;
  d: number;
  h: number;
  roof: number;
  /** Which windows are lit, by number. */
  lit?: (window: number) => boolean;
  tone?: number;
}

/** A house with its gable to the viewer. */
export function house({ x, z, y, w, d, h, roof, lit = () => false, tone = 0.24 }: House): Solid {
  const x0 = x - w / 2;
  const x1 = x + w / 2;
  const z0 = z - d / 2;
  const z1 = z + d / 2;
  const eaves = y + h;
  const ridge = eaves + roof;
  return {
    z,
    draw(pen) {
      const side = x > 0 ? x0 : x1;
      pen.face([[side, y, z0], [side, y, z1], [side, eaves, z1], [side, eaves, z0]], tone * 0.5);
      const slope = (edge: number, t: number) =>
        pen.face([[edge, eaves, z0], [x, ridge, z0], [x, ridge, z1], [edge, eaves, z1]], t);
      slope(x > 0 ? x1 : x0, tone * 0.75);
      slope(side, tone * (x > 0 ? 1.7 : 0.6));
      pen.face([[x0, y, z0], [x1, y, z0], [x1, eaves, z0], [x, ridge, z0], [x0, eaves, z0]], tone);
      const floors = Math.max(1, Math.floor(h / 2.2));
      for (let i = 0; i < floors * 2; i++) {
        if (!pen.drawing && !lit(i)) continue;
        const a = x + (i % 2 ? w * 0.12 : -w * 0.32);
        const b = y + 1 + Math.floor(i / 2) * 2.2;
        pen.lamp([[a, b, z0], [a + w * 0.2, b, z0], [a + w * 0.2, b + 1.1, z0], [a, b + 1.1, z0]]);
      }
    },
  };
}

/** An opening with a pointed or round top in a wall at depth z, with light behind it. */
export const gate = (x: number, y: number, z: number, w: number, h: number): Solid => ({
  z,
  draw: (pen) =>
    pen.lamp([[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h * 0.8, z], [x, y + h, z], [x - w / 2, y + h * 0.8, z]]),
});

/** A sailing ship seen from its side. `way` is 1 or -1, where its bow points. */
export function ship(x: number, z: number, size: number, way: number, sails: boolean): Solid {
  const at = (u: number, v: number, w = 0): Point3 => [x + u * size * way, v * size, z + w * size];
  return {
    z,
    draw(pen) {
      const rim: [number, number][] = [[-5.4, 2.6], [-3.2, 1.7], [2.6, 1.5], [5.8, 2.6]];
      pen.face([...rim.map(([u, v]) => at(u, v, 1.1)), ...[...rim].reverse().map(([u, v]) => at(u, v, -1.1))], 0.36);
      pen.face([...rim.map(([u, v]) => at(u, v, -1.1)), at(4.2, 0, -0.7), at(-4.6, 0, -0.7)], 0.2);
      pen.line([at(-5, 1.9, -1.1), at(-3, 1.1, -1.1), at(2.6, 0.95, -1.1), at(5.2, 1.8, -1.1)], 0.75, 0.14 * size);
      pen.line([at(5.4, 2.5), at(8.6, 4)], 0.45, 0.2 * size);
      for (const [mast, tall] of [[-3, 9], [0.2, 12], [3.2, 9.6]]) {
        pen.line([at(mast, 1.6), at(mast, tall)], 0.5, 0.24 * size);
        for (const [low, high, half] of [[3.2, 6.2, 1.2], [6.7, tall - 1, 0.95]]) {
          if (sails) {
            pen.face([at(mast - half, high), at(mast + half, high), at(mast + half * 1.25, (low + high) / 2), at(mast + half * 1.1, low), at(mast - half, low), at(mast - half * 0.75, (low + high) / 2)], 0.66);
          } else {
            pen.line([at(mast - half, high), at(mast + half, high)], 0.6, 0.34 * size);
          }
        }
      }
    },
  };
}
