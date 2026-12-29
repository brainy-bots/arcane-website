/** The shapes of the painted side, made from the same place as the rough blocks. */
import { seeded, TAU } from "../motion/math";
import type { World } from "../places/world/land";
import type { Pen, Point3 } from "../places/world/types";
import type { Tree } from "./trees";

const LAND = 0;
const BUILDING = 1;
const TREE = 2;
const GRASS = 3;
const GATE = 4;
const WOOD = 5;
const BANNER = 6;
const FLAG = 7;
const FLOWER = 8;

/** Position, direction, and what it is, how much the wind moves it, and its tint. */
export const LAYOUT = [3, 3, 3];
const NUMBERS = 9;

type V = readonly number[];
const minus = (a: V, b: V) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: V, b: V) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (a: V) => a.map((v) => v / (Math.hypot(...a) || 1));

function makeMesh() {
  const data: number[] = [];
  const index: number[] = [];
  const corner = (p: V, n: V, kind: number, sway = 0, tint = 0) =>
    data.push(p[0], p[1], p[2], n[0], n[1], n[2], kind, sway, tint) / NUMBERS - 1;
  return { data, index, corner };
}
type Mesh = ReturnType<typeof makeMesh>;

/** A flat surface that looks towards the viewer. */
function addFace(mesh: Mesh, points: Point3[], kind: number, eye: V) {
  let n = [0, 0, 0];
  for (let i = 1; i < points.length - 1; i++) {
    n = cross(minus(points[i], points[0]), minus(points[i + 1], points[0])).map((v, k) => v + n[k]);
  }
  n = unit(n);
  if (dot(n, minus(eye, points[0])) < 0) n = n.map((v) => -v);
  const first = points.map((p) => mesh.corner(p, n, kind))[0];
  for (let i = 1; i < points.length - 1; i++) mesh.index.push(first, first + i, first + i + 1);
}

function addLand({ corner, index }: Mesh, { place, camera }: World) {
  const step = 0.8;
  const [x0, x1] = camera.visible(150);
  const z0 = place.view.z + 10;
  const columns = Math.ceil((x1 - x0) / step);
  const rows = Math.ceil((165 - z0) / step);
  const heights = new Float32Array((columns + 3) * (rows + 3));
  const at = (i: number, r: number) => heights[(r + 1) * (columns + 3) + i + 1];
  for (let r = -1; r <= rows + 1; r++) {
    for (let i = -1; i <= columns + 1; i++) heights[(r + 1) * (columns + 3) + i + 1] = place.ground(x0 + i * step, z0 + r * step);
  }
  for (let r = 0; r <= rows; r++) {
    for (let i = 0; i <= columns; i++) {
      const n = unit([at(i - 1, r) - at(i + 1, r), 2 * step, at(i, r - 1) - at(i, r + 1)]);
      const k = corner([x0 + i * step, at(i, r), z0 + r * step], n, LAND);
      if (r && i) index.push(k, k - 1, k - columns - 1, k - 1, k - columns - 2, k - columns - 1);
    }
  }
}

function addPole({ corner, index }: Mesh, from: V, to: V, r: number, sides = 5) {
  const way = unit(minus(to, from));
  const a = unit(cross(way, Math.abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const b = cross(way, a);
  let first = 0;
  for (let i = 0; i <= sides; i++) {
    const w = (i / sides) * TAU;
    const n = a.map((v, k) => v * Math.cos(w) + b[k] * Math.sin(w));
    const c = corner(from.map((v, k) => v + n[k] * r), n, WOOD);
    corner(to.map((v, k) => v + n[k] * r), n, WOOD);
    if (!i) first = c;
    else index.push(c - 2, c - 1, c, c - 1, c, c + 1);
  }
  return first;
}

function addTree({ corner, index }: Mesh, { x, y, z, size }: Tree, random: () => number) {
  const layers = 12;
  const lean = (random() - 0.5) * size * 0.06;
  const tint = random();
  for (let l = 0; l < layers; l++) {
    const u = l / layers;
    const base = y + size * (0.09 + u * 0.85);
    const r = size * 0.31 * (1 - u) ** 0.85 * (0.85 + random() * 0.3) + size * 0.012;
    const cx = x + lean * u;
    const top = corner([cx, base + size * 0.17, z], [0, 1, 0], TREE, (u + 0.17) * size * 0.4, tint);
    const spikes = 12;
    const turned = random() * TAU;
    // Branches: long and short points that hang a little.
    const rim = Array.from({ length: spikes * 2 }, (_, i) => {
      const a = turned + (i / (spikes * 2)) * TAU;
      const long = i % 2 ? 0.55 + random() * 0.12 : 0.85 + random() * 0.35;
      const hang = i % 2 ? 0.03 : -0.035 - random() * 0.03;
      return corner([cx + Math.cos(a) * r * long, base + size * hang, z + Math.sin(a) * r * long], unit([Math.cos(a), 0.55, Math.sin(a)]), TREE, u * size * 0.4 + (i % 2 ? 0 : 0.3), tint);
    });
    rim.forEach((c, i) => index.push(top, c, rim[(i + 1) % rim.length]));
  }
}

/** A round bush of many single leaves. */
function addBush({ corner, index }: Mesh, x: number, y: number, z: number, size: number, random: () => number) {
  const tint = 0.6 + random() * 0.4;
  for (let i = 0; i < 90; i++) {
    const a = random() * TAU;
    const h = random();
    const out = Math.sqrt(1 - h * h) * (0.75 + random() * 0.35);
    const n = unit([Math.cos(a) * out, h + 0.15, Math.sin(a) * out]);
    const p = [x + Math.cos(a) * out * size, y + h * size * 0.85, z + Math.sin(a) * out * size];
    const s = size * (0.16 + random() * 0.14);
    const w = random() * TAU;
    const c = [0, 2.3, 4.1].map((k) => corner([p[0] + Math.cos(w + k) * s, p[1] + Math.sin(w + k) * s, p[2] + (random() - 0.5) * s], n, TREE, h * size * 1.1, tint));
    index.push(...c);
  }
}

/** Cloth as a grid. `at` places a corner by its part along and across; the wind moves it by the part along. */
function addCloth({ corner, index }: Mesh, kind: number, tint: number, along: number, across: number, at: (u: number, v: number) => V) {
  for (let i = 0; i <= along; i++) {
    for (let j = 0; j <= across; j++) {
      const c = corner(at(i / along, j / across), [0, 0.3, -1], kind, i / along, tint);
      if (i && j) index.push(c, c - 1, c - across - 1, c - 1, c - across - 2, c - across - 1);
    }
  }
}

function addGrass({ corner, index }: Mesh, { place, camera, noise }: World, random: () => number, count: number) {
  for (let i = 0; i < count; i++) {
    const z = place.view.z + 14 + random() ** 1.35 * 62;
    const [x0, x1] = camera.visible(z);
    const x = x0 + random() * (x1 - x0);
    const thick = noise(x * 0.22 + 20, z * 0.22);
    if (random() > thick * 1.7 - 0.25 || Math.abs(x) < 3.2 + thick) continue;
    if (z > 56 && z < 78 && Math.abs(x) < 24) continue; // inside the walls
    const y = place.ground(x, z);
    const width = Math.max(0.045, (z - place.view.z) * 0.0012);
    const flower = noise(x * 0.11 + 70, z * 0.11 + 5) > 0.6 && random() < 0.13;
    const tint = random();
    for (let b = 0; b < 5; b++) {
      const bx = x + (random() - 0.5) * 0.8;
      const bz = z + (random() - 0.5) * 0.8;
      const h = (0.35 + random() * 0.65) * (0.6 + thick * 0.8);
      const n = unit([random() - 0.4, 0.9, -0.5]);
      const [dx, dz] = [(random() - 0.5) * 0.5, (random() - 0.5) * 0.3];
      const own = (tint + random() * 0.5) % 1;
      const c = [
        corner([bx - width, y - 0.05, bz], n, GRASS, 0, own),
        corner([bx + width, y - 0.05, bz], n, GRASS, 0, own),
        corner([bx + dx, y + h, bz + dz], n, GRASS, h, own),
      ];
      index.push(...c);
      if (!flower || b > 1) continue;
      const s = width * 2.1 + 0.03;
      const [fx, fy, fz] = [bx + dx, y + h, bz + dz];
      const f = [[-s, 0], [0, s], [s, 0], [0, -s]].map(([a, u]) => corner([fx + a, fy + u, fz - 0.05], [0.2, 0.7, -0.6], FLOWER, h, tint));
      index.push(f[0], f[1], f[2], f[0], f[2], f[3]);
    }
  }
}

export interface Shapes {
  /** What stands still, and what the wind moves. */
  still: Shape;
  moving: Shape;
  /** How many corners of `moving` come before the grass. */
  beforeGrass: number;
  /** The gate: x, ground, z. */
  door: Point3;
}
interface Shape {
  data: Float32Array<ArrayBuffer>;
  index: Uint32Array<ArrayBuffer>;
}

export function buildShapes(world: World, trees: Tree[], camps: Point3[]): Shapes {
  const { place, camera, seed, stage } = world;
  const random = seeded(seed + 77);
  const still = makeMesh();
  const moving = makeMesh();
  const eye = [0, place.view.y, place.view.z];
  let door: Point3 = [0, 0, 1e4];
  let box: [V, V] = [[], []];
  const pen: Pen = {
    g: undefined as never, // solids only use the pen itself
    drawing: false,
    project: camera.project,
    face(points) {
      addFace(still, points, BUILDING, eye);
      for (const p of points) {
        box[0] = p.map((v, i) => Math.min(v, box[0][i] ?? v));
        box[1] = p.map((v, i) => Math.max(v, box[1][i] ?? v));
      }
    },
    line() {},
    lamp(points) {
      addFace(still, points, GATE, eye);
      door = [(points[0][0] + points[1][0]) / 2, points[0][1], points[0][2]];
    },
  };
  addLand(still, world);
  const boxes = place.solids.map((solid) => {
    box = [[], []];
    solid.draw(pen);
    return box;
  }).filter(([low]) => low.length);

  // Banners on the front walls, flags on everything high and narrow.
  const poles: Point3[] = [];
  for (const [low, high] of boxes) {
    const [w, middle] = [high[0] - low[0], (low[0] + high[0]) / 2];
    if (low[2] < 60 && high[1] - low[1] > 6 && (w < 3.1 || w > 7)) {
      const [wide, from, to] = w < 3.1 ? [1.7, high[1] - 1.7, low[1] + 5.6] : [2.1, high[1] - 1.5, low[1] + 2.4];
      addCloth(moving, BANNER, w < 3.1 ? 0.1 : middle < 0 ? 0.6 : 0.3, 12, 4, (u, v) => {
        const point = Math.max(0, u - 0.8) * (1 - Math.abs(v - 0.5) * 2) * 2.4; // it ends in a tip
        return [middle + (v - 0.5) * wide, from + (to - from) * u * 0.92 - point, low[2] - 0.14];
      });
    }
    const top: Point3 = [middle, high[1], (low[2] + high[2]) / 2];
    if (w > 7.2 || high[1] < door[1] + 11) continue;
    const same = poles.findIndex((p) => Math.hypot(p[0] - top[0], p[2] - top[2]) < 1.5);
    if (same < 0) poles.push(top);
    else if (poles[same][1] < top[1]) poles[same] = top;
  }
  poles.forEach(([x, y, z], i) => {
    addPole(still, [x, y - 0.6, z], [x, y + 3.2, z], 0.09);
    addCloth(moving, FLAG, [0.1, 0.35, 0.1, 0.85][i % 4], 14, 4, (u, v) => [x + 0.1 + u * 3.6, y + 3 - v * 1.5 * (1 - u * 0.55) - u * 0.4, z]);
  });

  for (const [x, y, z] of camps) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + random();
      addPole(still, [x + Math.cos(a) * 0.75, y + 0.05, z + Math.sin(a) * 0.75], [x - Math.cos(a) * 0.15, y + 0.65, z - Math.sin(a) * 0.15], 0.11);
    }
  }
  for (const tree of trees) {
    addPole(still, [tree.x, tree.y - 0.4, tree.z], [tree.x, tree.y + tree.size * 0.35, tree.z], tree.size * 0.035);
    addTree(moving, tree, random);
  }
  for (let i = 0; i < (stage.narrow ? 45 : 110); i++) {
    const z = place.view.z + 22 + random() * 60;
    const [x0, x1] = camera.visible(z);
    const x = x0 + random() * (x1 - x0);
    const near = place.spots.some((s) => Math.hypot(s.x - x, s.z - z) < 6.5);
    if (near || Math.abs(x) < 6 || (z > 54 && Math.abs(x) < 26) || world.noise(x * 0.09 + 30, z * 0.09) < 0.48) continue;
    addBush(moving, x, place.ground(x, z) - 0.1, z, 0.6 + random() * 0.8, random);
  }
  const beforeGrass = moving.index.length;
  addGrass(moving, world, random, stage.narrow ? 11000 : 30000);

  const pack = ({ data, index }: Mesh): Shape => ({ data: new Float32Array(data), index: new Uint32Array(index) });
  return { still: pack(still), moving: pack(moving), beforeGrass, door };
}
