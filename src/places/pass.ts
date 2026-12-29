/** A mountain pass: a long bridge on high arches over a gorge, below snowy peaks. */
import { smooth } from "../motion/math";
import { box, gate, tower } from "./world/solids";
import type { MakePlace, Pen, Point3, Solid } from "./world/types";

const BRIDGE = { z: 42, d: 7 };
const DEPTH = 46;

/** The front of one arch between two pillars. */
function arch(x0: number, x1: number, y: number, z: number): Solid {
  const r = (x1 - x0) / 2;
  const curve = (depth: number) =>
    Array.from({ length: 15 }, (_, i): Point3 => {
      const a = (i / 14) * Math.PI;
      return [x0 + r + Math.cos(a) * r, y - 2 - r * 1.15 + Math.sin(a) * r * 1.15, depth];
    });
  return {
    z,
    draw(pen: Pen) {
      const front = curve(z);
      const back = curve(z + BRIDGE.d);
      for (let i = 0; i < 14; i++) pen.face([front[i], front[i + 1], back[i + 1], back[i]], 0.07);
      pen.face([[x0, y, z], [x0, front[14][1], z], ...[...front].reverse(), [x1, front[0][1], z], [x1, y, z]], 0.29);
    },
  };
}

const pass: MakePlace = (noise, random) => {
  const left = -15 - random() * 3;
  const right = 23 + random() * 4;
  const spans = 4 + Math.floor(random() * 2);
  const deck = 0.6;
  const front = BRIDGE.z - BRIDGE.d / 2;

  const peaks = [-66, -34, 0, 30, 62, 94].map((x) => ({
    x: x + random() * 16 - 8,
    z: 104 + random() * 20,
    h: 20 + random() * 22,
    r: 26 + random() * 12,
  }));

  const ground = (x: number, z: number) => {
    const wild = (noise(1, z * 0.12) - 0.5) * 9 * smooth(3, 14, Math.abs(z - BRIDGE.z));
    const gorge = smooth(left + wild - 1.5, left + wild + 2.5, x) * (1 - smooth(right + wild - 2.5, right + wild + 1.5, x));
    const rough = noise(x * 0.14 + 40, z * 0.14 + 3);
    const ridges = noise(x * 0.3 + 11, z * 0.1 + 4);
    let high = rough * (1.2 + smooth(60, 100, z) * 7);
    for (const p of peaks) {
      const near = 1 - Math.hypot(x - p.x, (z - p.z) * 1.1) / p.r;
      if (near > 0) high = Math.max(high, p.h * near ** 1.25 + near * (ridges * 9 + rough * 5));
    }
    const closed = smooth(72, 98, z); // the gorge ends at the foot of the mountains
    return high * (1 - gorge * (1 - closed)) - gorge * DEPTH * (1 - closed);
  };
  const onBridge = (x: number, z: number) => Math.abs(z - BRIDGE.z) < BRIDGE.d / 2 + 0.5 && x > left - 4 && x < right + 4;

  const solids: Solid[] = [];
  const step = (right - left) / spans;
  for (let i = 0; i <= spans; i++) {
    solids.push(box({ x: left + i * step, z: BRIDGE.z, w: 2.6, d: BRIDGE.d + 0.6, y: -DEPTH, h: DEPTH + deck - 1.4, tone: 0.24 }));
    if (i < spans) solids.push(arch(left + i * step + 1.3, left + (i + 1) * step - 1.3, deck, front));
  }
  // The road goes on top, so it comes last.
  solids.push(box({ x: (left + right) / 2, z: front - 0.02, w: right - left + 8, d: 0.4, y: deck - 1.6, h: 2.1, rows: false, tone: 0.36 }));
  solids.push({
    z: front - 0.01,
    draw: (pen) => pen.face([[left - 4, deck, front], [right + 4, deck, front], [right + 4, deck, front + BRIDGE.d], [left - 4, deck, front + BRIDGE.d]], 0.36),
  });
  const pointed = random() < 0.5;
  for (const x of [left - 3, right + 3]) {
    const h = 12 + random() * 4;
    const z = front + BRIDGE.d + 2;
    solids.push(box({ x, z, w: 5.4, d: 4, y: -1, h, battlements: !pointed, tone: 0.33 }), gate(x, deck, z - 2.1, 2.4, 5.2));
    if (pointed) solids.push(tower({ x, z: z - 0.1, y: h - 1, h: 6, r: 3.9, top: 0, sides: 4, tone: 0.2 }));
  }

  return {
    view: { y: 21, z: -22, tilt: 0.3, focus: { x: 5, z: BRIDGE.z }, at: [0.55, 0.56] },
    moods: ["snow", "dawn", "night", "fog"],
    ground,
    solids,
    spots: [
      { x: 4, z: BRIDGE.z, rx: 9, rz: 2, weight: 4 },
      { x: right - 5, z: BRIDGE.z, rx: 4, rz: 2, weight: 2 },
      { x: right + 11, z: 33, rx: 5, rz: 4, weight: 2 },
      { x: right + 9, z: 17, rx: 4, rz: 3, weight: 1 },
      { x: left - 10, z: 35, rx: 5, rz: 4, weight: 2 },
      { x: left + 4, z: BRIDGE.z, rx: 4, rz: 2, weight: 1 },
    ],
    floor: (x, z) => (onBridge(x, z) ? deck : ground(x, z)),
    // Only the bridge leads over the gorge.
    via(from, to) {
      const side = (x: number) => (x < left - 3 ? -1 : x > right + 3 ? 1 : 0);
      const a = side(from.x);
      const b = side(to.x);
      if (a === b) return undefined;
      if (a && Math.abs(from.z - BRIDGE.z) > 2.2) return { x: a < 0 ? left - 4 : right + 4, z: BRIDGE.z };
      return b ? { x: b < 0 ? left - 4 : right + 4, z: BRIDGE.z } : undefined;
    },
    trees: (x, z) => (ground(x, z) > -0.5 && ground(x, z) < 9 && Math.abs(z - BRIDGE.z) > 9 && noise(x * 0.09, z * 0.09 + 9) > 0.62 ? 0.6 : 0),
    tint: (tone, height) => tone * 0.85 + smooth(10, 24, height) * (tone * 2.6 + 0.12), // snow on the peaks
  };
};

export default pass;
