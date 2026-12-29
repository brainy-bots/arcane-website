/** A harbour town: houses above the water, ships between the piers, and a lighthouse. */
import { gray } from "../motion/canvas";
import { smooth } from "../motion/math";
import { box, house, ship, tower } from "./world/solids";
import type { MakePlace, Moving, Solid } from "./world/types";

const QUAY = 50; // the town begins here, the water is in front of it
const QUAY_HEIGHT = 1.8;
const PIER_WIDTH = 5;
const LIGHT_HEIGHT = 14;

/** The light of the lighthouse turns. */
function beam(x: number, y: number, z: number): Moving {
  let angle = 2.6;
  return {
    step() {
      angle += 0.006;
    },
    draw(_, night, project) {
      const [sx, sy, scale] = project(x, y, z);
      const reach = Math.cos(angle);
      const towards = 0.5 - 0.5 * Math.sin(angle); // 1 when it shines at the viewer
      const length = scale * 90 * reach;
      const fall = scale * 14 * towards;
      const fade = night.createLinearGradient(sx, sy, sx + length || 1, sy + fall);
      fade.addColorStop(0, gray(1, 0.34));
      fade.addColorStop(1, gray(1, 0));
      night.fillStyle = fade;
      night.beginPath();
      night.moveTo(sx, sy);
      night.lineTo(sx + length, sy + fall - scale * 6);
      night.lineTo(sx + length, sy + fall + scale * 6);
      night.fill();
      const r = scale * (3 + 5 * towards ** 3);
      const glare = night.createRadialGradient(sx, sy, 0, sx, sy, r);
      glare.addColorStop(0, "#fff");
      glare.addColorStop(0.2, gray(1, 0.7));
      glare.addColorStop(1, gray(1, 0));
      night.fillStyle = glare;
      night.fillRect(sx - r, sy - r, r * 2, r * 2);
    },
  };
}

const harbour: MakePlace = (noise, random) => {
  const end = 27 + random() * 6; // where the town ends and the open sea begins
  const piers = [-27, -4 + random() * 3, 17 + random() * 3];
  const light = { x: end + 13, z: 68 };

  const ground = (x: number, z: number) => {
    const rock = 5.5 - Math.hypot(x - light.x, (z - light.z) * 1.2) * 0.75;
    const shore = end + (noise(3, z * 0.09) - 0.5) * 10 * smooth(QUAY, 70, z) + smooth(80, 120, z) * -30;
    if (z < QUAY || x > shore) return Math.max(-3, rock);
    const up = smooth(58, 105, z);
    return QUAY_HEIGHT + up * (13 + noise(x * 0.05, z * 0.05) * 16) * smooth(shore, shore - 24, x);
  };
  const onPier = (x: number, z: number) => z < QUAY + 1 && piers.some((p) => Math.abs(p - x) < PIER_WIDTH);

  const solids: Solid[] = [];
  for (const x of piers) {
    // In pieces, because the water is drawn from far to near as well.
    for (let z = QUAY - 2; z > 19; z -= 4) {
      const front = z - 2;
      solids.push({ ...box({ x, z: front + 0.4, w: 0.8, d: 0.8, y: 0, h: 1.2, rows: false, tone: 0.12 }), z: front + 0.02 });
      solids.push({ ...box({ x, z, w: PIER_WIDTH, d: 4, y: 1.1, h: 0.7, rows: false, tone: 0.3 }), z: front + 0.01 });
    }
  }
  for (const [row, z] of [58, 65, 72, 80, 89].entries()) {
    for (let x = -62 + random() * 5; x < end - 5 - row; ) {
      const w = 4.2 + random() * 3;
      const tall = 3.4 + random() * 4;
      const seed = random() * 90;
      const y = ground(x + w / 2, z) - 0.6;
      solids.push(house({ x: x + w / 2, z: z + random(), y, w, d: 5, h: tall, roof: 1.8 + random() * 1.8, tone: 0.17 + random() * 0.14, lit: (i) => noise(seed, i * 1.7) > 0.5 }));
      x += w + 0.4 + random() * 2.6;
    }
  }
  // A church above the roofs
  const church = { x: 2 + random() * 12, z: 77 };
  const base = ground(church.x, church.z);
  solids.push(
    box({ ...church, w: 4.6, d: 4.6, y: base, h: 15 }),
    tower({ ...church, z: church.z - 0.1, y: base + 15, h: 9, r: 3.1, top: 0, sides: 8, tone: 0.2 }),
  );
  solids.push(
    ship(piers[1] + 10.5, 30 + random() * 4, 0.95 + random() * 0.2, 1, random() < 0.5),
    ship(piers[2] + 13, 39 + random() * 5, 1.1 + random() * 0.25, random() < 0.5 ? 1 : -1, true),
    ship(piers[0] + 11, 38, 0.95, -1, false),
    ship(end + 24 + random() * 14, 92, 1.1, -1, true),
  );
  const foot = ground(light.x, light.z) - 0.5;
  solids.push(
    tower({ ...light, y: foot, h: LIGHT_HEIGHT, r: 2.7, top: 1.7, tone: 0.42, rows: 7 }),
    tower({ ...light, z: light.z - 0.1, y: foot + LIGHT_HEIGHT, h: 0.7, r: 2.5, tone: 0.3 }),
    tower({ ...light, z: light.z - 0.2, y: foot + LIGHT_HEIGHT + 0.7, h: 2.4, r: 1.2, tone: 0.75, sides: 8 }),
    tower({ ...light, z: light.z - 0.3, y: foot + LIGHT_HEIGHT + 3.1, h: 1.7, r: 1.8, top: 0, tone: 0.2 }),
  );

  return {
    view: { y: 23, z: -20, tilt: 0.36, focus: { x: 8, z: QUAY }, at: [0.6, 0.5] },
    moods: ["night", "dawn", "fog"],
    ground,
    water: true,
    solids,
    spots: [
      { x: piers[1], z: 24, rx: 1.6, rz: 3.4, weight: 2 },
      { x: piers[1] + 6, z: 53, rx: 9, rz: 1.6, weight: 3 },
      { x: piers[2], z: 28, rx: 1.6, rz: 5, weight: 3 },
      { x: end - 5, z: 53, rx: 3, rz: 1.6, weight: 1 },
      { x: piers[0], z: 30, rx: 1.6, rz: 6, weight: 2 },
      { x: -22, z: 53, rx: 8, rz: 1.6, weight: 2 },
    ],
    floor: (x, z) => (onPier(x, z) ? QUAY_HEIGHT : Math.max(QUAY_HEIGHT, ground(x, z))),
    // From pier to pier along the quay.
    via(from, to) {
      if (Math.abs(from.x - to.x) < PIER_WIDTH) return undefined;
      if (from.z < QUAY + 1) return { x: from.x, z: QUAY + 2 };
      return to.z < QUAY + 1 ? { x: to.x, z: QUAY + 2 } : undefined;
    },
    moving: beam(light.x, foot + LIGHT_HEIGHT + 1.9, light.z),
  };
};

export default harbour;
