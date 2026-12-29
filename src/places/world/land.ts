/** Paints a place without its people, once, from back to front. */
import { gray, trace, type Painter } from "../../motion/canvas";
import { TAU, clamp, seeded, smooth } from "../../motion/math";
import type { Stage } from "../../split/scene";
import type { Camera } from "./camera";
import type { Mood } from "./moods";
import type { Pen, Place, Point, Point3 } from "./types";

const FAR = 138;
const NAVIGATION = 116; // no sun behind the links at the top

export interface World {
  stage: Stage;
  place: Place;
  mood: Mood;
  camera: Camera;
  noise(x: number, z: number): number;
  seed: number;
}

function shape(g: Painter, points: Point[], fill: string, line?: string) {
  trace(g, points);
  g.fillStyle = fill;
  g.fill();
  if (!line) return;
  g.strokeStyle = line;
  g.stroke();
}

function makePen(g: Painter, { camera, mood }: World, drawing: boolean): Pen {
  const { project } = camera;
  const flat = (points: Point3[]) => points.map((p): Point => project(...p).slice(0, 2) as Point);
  // Buildings stay clearer than the land around them.
  const tone = (v: number, z: number) => {
    const far = smooth(40, 150, z) * mood.fade * 0.5;
    return gray(v * mood.light * (1 - far) + mood.haze * far);
  };
  return {
    g,
    drawing,
    project,
    face(points, v) {
      g.lineWidth = drawing ? 1.1 : 0.6;
      const fill = drawing ? "#fff" : tone(v, points[0][2]);
      shape(g, flat(points), fill, drawing ? gray(0, 0.8) : fill);
    },
    line(points, v, width) {
      g.lineWidth = width ? Math.max(0.8, width * project(...points[0])[2]) : 0.7;
      g.strokeStyle = drawing ? gray(0, 0.8) : tone(v, points[0][2]);
      if (drawing) g.lineWidth = Math.min(1.6, g.lineWidth);
      g.beginPath();
      for (const p of flat(points)) g.lineTo(...p);
      g.stroke();
    },
    lamp(points) {
      g.lineWidth = 1;
      shape(g, flat(points), drawing ? "#fff" : gray(0.96), drawing ? gray(0, 0.8) : undefined);
    },
  };
}

/** Sun or moon on the screen. */
function disc({ stage: { width: w, height: h, narrow }, mood, camera }: World) {
  if (!mood.disc) return undefined;
  const r = Math.min(w, h) * mood.disc.size;
  const y = camera.horizon - h * mood.disc.up * (narrow ? 0.45 : 1);
  return { x: w * (narrow ? 0.84 : 0.76), y: Math.max(y, NAVIGATION + r), r };
}

function drawSky(g: Painter, world: World) {
  const { stage, mood, camera } = world;
  const { width: w, height: h } = stage;
  const sky = g.createLinearGradient(0, 0, 0, Math.max(camera.horizon, h * 0.2));
  sky.addColorStop(0, gray(mood.top));
  sky.addColorStop(0.45, gray(mood.top + (mood.horizon - mood.top) * 0.3));
  sky.addColorStop(1, gray(mood.horizon));
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  if (mood.stars) {
    const random = seeded(5);
    g.fillStyle = "#fff";
    for (let i = 0; i < 150; i++) {
      g.globalAlpha = 0.2 + random() * 0.7;
      g.beginPath();
      g.arc(random() * w, random() * h * 0.4, 0.5 + random() * 1.1, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  const d = disc(world);
  if (!d) return;
  const shine = g.createRadialGradient(d.x, d.y, d.r * 0.6, d.x, d.y, d.r * 6);
  shine.addColorStop(0, gray(1, mood.disc!.shine));
  shine.addColorStop(0.25, gray(1, mood.disc!.shine * 0.3));
  shine.addColorStop(1, gray(1, 0));
  g.fillStyle = shine;
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#fff";
  g.beginPath();
  g.arc(d.x, d.y, d.r, 0, TAU);
  g.fill();
}

function drawTree(g: Painter, { camera, mood }: World, [x, ground, z]: Point3, size: number, drawing: boolean) {
  const [sx, sy, scale] = camera.project(x, ground, z);
  const far = smooth(30, 130, z);
  const s = scale * size;
  g.lineWidth = 0.8;
  for (let k = 0; k < 3; k++) {
    const half = s * (0.27 - 0.065 * k);
    const y = sy - s * (0.12 + k * 0.25);
    const snow = mood.snow ? 0.12 * k : 0;
    const night = gray((0.03 + 0.035 * k + snow) * (1 - far * 0.75) + mood.haze * 0.8 * far * 0.75);
    const outline = drawing ? gray(0, 0.34 * (1 - far * 0.7)) : undefined;
    shape(g, [[sx - half, y], [sx, y - s * 0.42], [sx + half, y]], drawing ? "#fff" : night, outline);
  }
}

/** The tone of a piece of land from its slope, its height and how far it is. */
function landTone({ place, mood, noise }: World, x: number, z: number, h0: number, nx: number, nz: number, dx: number) {
  const far = smooth(34, 135, z);
  const lit = (nx * 0.62 + dx * 0.62 + nz * 0.48) / Math.hypot(nx, dx, nz);
  const v = clamp(0.12 + lit * 0.66 + smooth(9, 22, h0) * 0.16 + (noise(x * 1.7, z * 1.7) - 0.5) * 0.09);
  let tone = v * v * 0.62;
  if (place.tint) tone = place.tint(tone, h0);
  if (mood.snow && h0 > -2) tone = tone * 0.75 + 0.13;
  const depth = smooth(-3, -40, h0); // a gorge is dark on its walls, with mist at the bottom
  tone = tone * (1 - depth) + mood.haze * 0.55 * depth;
  return tone * mood.light * (1 - far * mood.fade) + mood.haze * far * mood.fade;
}

export function paintLand(world: World, drawing: boolean) {
  const { stage, place, mood, camera, noise, seed } = world;
  const { width: w, height: h, ratio } = stage;
  const canvas = document.createElement("canvas");
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  const g = canvas.getContext("2d")!;
  g.scale(ratio, ratio);
  g.lineJoin = "round";
  if (drawing) {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, w, h);
  } else {
    drawSky(g, world);
  }

  const pen = makePen(g, world, drawing);
  const solids = [...place.solids].sort((a, b) => b.z - a.z);
  const sun = disc(world);
  const dz = drawing ? 2.6 : 1;
  const dx = drawing ? 2.6 : 1.15;
  const random = seeded(seed);
  const height = place.water ? (x: number, z: number) => Math.max(0, place.ground(x, z)) : place.ground;
  const near = (x: number, z: number) => place.spots.some((s) => Math.hypot(s.x - x, s.z - z) < 8.5);

  // The front of a row is the back of the next one, so every point is worked out once.
  let behind = new Map<number, [number, Point]>();
  const pointAt = (x: number, z: number): [number, Point] => {
    const h0 = height(x, z);
    const [px, py] = camera.project(x, h0, z);
    return [h0, [px, py]];
  };

  for (let z = FAR; z > place.view.z + 18; z -= dz) {
    while (solids.length && solids[0].z >= z) solids.shift()!.draw(pen);

    const [x0, x1] = camera.visible(z);
    const far = smooth(34, 135, z);
    const row = new Map<number, [number, Point]>();
    let left: { front: Point; back: Point; height: number } | undefined;
    for (let i = Math.floor(x0 / dx); i * dx <= x1; i++) {
      const x = i * dx;
      const here = pointAt(x, z);
      row.set(i, here);
      const [h0, front] = here;
      const [h1, back] = behind.get(i) ?? pointAt(x, z + dz);
      const [fx, fy] = front;
      const wet = place.water && h0 === 0 && h1 === 0;
      if (left) {
        const patch = [left.front, front, back, left.back];
        if (drawing && wet) {
          // Water: only lines from side to side, with gaps.
          shape(g, patch, "#fff");
          if (noise(x * 0.16 + 5, z * 0.7) > 0.42) {
            g.lineWidth = 0.8;
            g.strokeStyle = gray(0, 0.3 * (1 - far * 0.6));
            g.beginPath();
            g.moveTo(...left.front);
            g.lineTo(...front);
            g.stroke();
          }
        } else if (drawing) {
          g.lineWidth = 0.8;
          shape(g, patch, "#fff", gray(0, 0.36 * (1 - far * 0.72) * (h0 < -4 ? smooth(-34, -4, h0) : 1)));
        } else {
          let v: number;
          if (wet) {
            const wave = noise(x * 0.55, z * 1.9);
            const shine = sun ? Math.exp(-(((fx - sun.x) / (w * 0.035 + fy * 0.1)) ** 2)) : 0;
            v = 0.035 + wave * 0.05 + shine * smooth(0.45, 0.75, wave) * 0.75;
            v = v * (1 - far * 0.6) + mood.haze * far * 0.6;
          } else {
            v = landTone(world, x, z, h0, left.height - h0, h0 - h1, dx);
          }
          const tone = gray(v);
          g.lineWidth = 0.7;
          shape(g, patch, tone, tone);
        }
      }
      left = { front, back, height: h0 };
    }
    behind = row;

    if (!place.trees) continue;
    for (let i = drawing ? 1 : 2; i > 0; i--) {
      const x = x0 + random() * (x1 - x0);
      const tz = z + random() * dz;
      const size = 2.8 + random() * 3.6;
      if (random() < place.trees(x, tz) && !near(x, tz)) drawTree(g, world, [x, height(x, tz), tz], size, drawing);
    }
  }
  for (const solid of solids) solid.draw(pen);

  if (!drawing) {
    const y = camera.horizon;
    const mist = g.createLinearGradient(0, y - h * 0.16, 0, y + h * 0.24);
    mist.addColorStop(0, gray(1, 0));
    mist.addColorStop(0.45, gray(1, mood.mist));
    mist.addColorStop(1, gray(1, 0));
    g.fillStyle = mist;
    g.fillRect(0, 0, w, h);
  }
  return canvas;
}
