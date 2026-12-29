import type { Stage } from "../../split/scene";
import type { Point, View } from "./types";

// On a narrow screen the text takes the upper half, so the place stands below and beside it.
const NARROW_AT: Point = [0.66, 0.59];

export function makeCamera(stage: Stage, view: View, focusHeight: number) {
  const { width, height, narrow } = stage;
  const zoom = narrow ? Math.max(width * 0.78, height * 0.6) : Math.max(width * 0.78, height * 0.86);
  const [atX, atY] = narrow ? NARROW_AT : view.at;
  const cos = Math.cos(view.tilt);
  const sin = Math.sin(view.tilt);

  const turn = (y: number, z: number) => {
    const ry = y - view.y;
    const rz = z - view.z;
    return { up: ry * cos + rz * sin, depth: Math.max(0.5, rz * cos - ry * sin) };
  };
  const focus = turn(focusHeight, view.focus.z);
  const left = width * atX - (zoom * view.focus.x) / focus.depth;
  const top = height * atY + (zoom * focus.up) / focus.depth;

  return {
    project(x: number, y: number, z: number): [number, number, number] {
      const { up, depth } = turn(y, z);
      return [left + (zoom * x) / depth, top - (zoom * up) / depth, zoom / depth];
    },
    /** The part of the land that is on the screen at this distance, with some room. */
    visible(z: number): Point {
      const unit = ((z - view.z) * 1.2) / zoom;
      return [Math.max(-130, -left * unit - 14), Math.min(130, (width - left) * unit + 14)];
    },
    /** What it takes to project the same way elsewhere. */
    lens: { left, top, zoom, cos, sin, y: view.y, z: view.z },
    /** Where the land ends and the sky begins, about. */
    horizon: top - (zoom * turn(4, 138).up) / turn(4, 138).depth,
  };
}

export type Camera = ReturnType<typeof makeCamera>;
