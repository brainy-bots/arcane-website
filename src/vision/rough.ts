/** The place as a game calculates it: coarse facets and plain grey blocks. */
import { gray, trace, type Painter } from "../motion/canvas";
import { TAU, clamp } from "../motion/math";
import type { World } from "../places/world/land";
import type { Pen, Point, Point3, Walker } from "../places/world/types";
import type { Tree } from "./trees";

const CELL = 6;
const FAR = 138;
const LIGHT = [-0.45, 0.75, -0.48];

/** The two sides of a block that stands for a tree. */
function pyramid({ x, y, z, size: s }: Tree): Point3[][] {
  const w = s * 0.3;
  const top: Point3 = [x, y + s, z];
  return [
    [[x - w, y, z - w * 0.3], [x + w * 0.35, y, z - w], top],
    [[x + w * 0.35, y, z - w], [x + w, y, z + w * 0.3], top],
  ];
}

/** Only the direction of a surface decides its grey. */
function facet(points: Point3[]) {
  const [a, b, c] = points;
  const u = b.map((v, i) => v - a[i]);
  const v = c.map((w, i) => w - a[i]);
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const size = Math.hypot(...n) || 1;
  const toViewer = n[0] * -a[0] + n[1] * (22 - a[1]) + n[2] * (-20 - a[2]) < 0 ? -1 : 1;
  const lit = (toViewer * (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2])) / size;
  return clamp(0.56 + lit * 0.34, 0.3, 0.92);
}

function drawFace(g: Painter, project: Pen["project"], points: Point3[], edge = 0.42) {
  trace(g, points.map((p): Point => project(...p).slice(0, 2) as Point));
  g.fillStyle = gray(facet(points));
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = gray(edge);
  g.stroke();
}

export const drawPyramid = (g: Painter, project: Pen["project"], tree: Tree) => {
  for (const side of pyramid(tree)) drawFace(g, project, side);
};

export function paintRough(world: World, trees: Tree[], fires: Point3[]) {
  const { stage, place, camera } = world;
  const canvas = document.createElement("canvas");
  canvas.width = stage.width * stage.ratio;
  canvas.height = stage.height * stage.ratio;
  const g = canvas.getContext("2d")!;
  g.scale(stage.ratio, stage.ratio);
  g.lineJoin = "round";
  g.fillStyle = gray(0.93);
  g.fillRect(0, 0, stage.width, stage.height);

  const { project } = camera;
  const face = (points: Point3[], edge?: number) => drawFace(g, project, points, edge);
  const pen: Pen = { g, drawing: true, project, face, line() {}, lamp: (points) => face(points) };

  const solids = [...place.solids].sort((a, b) => b.z - a.z);
  const small = [
    ...trees.map((tree) => ({ z: tree.z, draw: () => drawPyramid(g, project, tree) })),
    ...fires.map(([x, y, z]) => ({
      z,
      draw() {
        face([[x - 0.6, y + 0.8, z - 0.6], [x + 0.6, y + 0.8, z - 0.6], [x + 0.6, y + 0.8, z + 0.6], [x - 0.6, y + 0.8, z + 0.6]]);
        face([[x - 0.6, y, z - 0.6], [x + 0.6, y, z - 0.6], [x + 0.6, y + 0.8, z - 0.6], [x - 0.6, y + 0.8, z - 0.6]]);
      },
    })),
  ].sort((a, b) => b.z - a.z);

  const start = Math.floor(FAR / CELL) * CELL;
  for (let z = start; z > place.view.z + 14; z -= CELL) {
    // What stands inside this strip comes after it: the coarse land must not cover it.
    const [x0, x1] = camera.visible(z + CELL);
    for (let i = Math.floor(x0 / CELL); i * CELL <= x1; i++) {
      const x = i * CELL;
      const at = (dx: number, dz: number): Point3 => [x + dx, place.ground(x + dx, z + dz), z + dz];
      const [a, b, c, d] = [at(0, 0), at(CELL, 0), at(CELL, CELL), at(0, CELL)];
      const edge = 0.62 + (z / FAR) * 0.12;
      face([a, b, c], edge);
      face([a, c, d], edge);
    }
    while (solids.length && solids[0].z >= z) solids.shift()!.draw(pen);
    while (small.length && small[0].z >= z) small.shift()!.draw();
  }
  return canvas;
}

/** A player as the game knows them: a block with a ball on top. */
export function drawBlock(g: Painter, { sx: x, sy: y, scale: s }: Walker) {
  const w = s * 0.42;
  const h = s * 1.65;
  g.lineWidth = Math.max(0.7, s * 0.05);
  g.strokeStyle = gray(0.12);
  g.fillStyle = gray(0.36);
  g.beginPath();
  g.rect(x - w, y - h, w * 2, h);
  g.fill();
  g.stroke();
  g.fillStyle = gray(0.5);
  g.beginPath();
  g.arc(x, y - h - s * 0.36, s * 0.36, 0, TAU);
  g.fill();
  g.stroke();
}
