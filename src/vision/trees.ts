import { seeded } from "../motion/math";
import type { World } from "../places/world/land";

export interface Tree {
  x: number;
  y: number;
  z: number;
  size: number;
}

/** The trees of a place, by the same rule as in the opening picture. From far to near. */
export function plant({ place, camera, seed }: World): Tree[] {
  const random = seeded(seed);
  const trees: Tree[] = [];
  if (!place.trees) return trees;
  for (let z = 138; z > place.view.z + 18; z--) {
    const [x0, x1] = camera.visible(z);
    const x = x0 + random() * (x1 - x0);
    const tz = z + random();
    const size = 2.8 + random() * 3.6;
    const near = place.spots.some((s) => Math.hypot(s.x - x, s.z - tz) < 8.5);
    if (random() < place.trees(x, tz) && !near) trees.push({ x, z: tz, y: place.ground(x, tz), size });
  }
  return trees;
}
