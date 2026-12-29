/** Ruins in a wide desert: what is left of a huge tower, and columns in the sand. */
import { smooth } from "../motion/math";
import { box, gate, tower } from "./world/solids";
import type { MakePlace, Solid } from "./world/types";

/** A broken edge: for every corner, how much is left. The same each time it is drawn. */
const broken = (from: number, random: () => number) => {
  const corners = Array.from({ length: 16 }, () => from + random() * (1 - from));
  return (corner: number) => corners[corner];
};

const TOWER = { x: 12, z: 60, r: 8 };

const desert: MakePlace = (noise, random) => {
  // Long dunes with a sharp crest, flat around the ruins.
  const ground = (x: number, z: number) => {
    const flat = 1 - smooth(16, 44, Math.hypot(x - 8, (z - 44) * 0.9));
    const wave = noise(x * 0.018 + 4, z * 0.05 + 7) * 5 + noise(x * 0.05, z * 0.03) * 1.2;
    const crest = 1 - Math.abs((wave % 1) * 2 - 1);
    const dunes = crest ** 1.6 * 6.5 * smooth(150, 70, z) + noise(x * 0.2, z * 0.2) * 0.4;
    return dunes * (1 - flat * 0.93);
  };

  const solids: Solid[] = [];
  const height = 27 + random() * 3;
  const low = Math.floor(random() * 5); // the side where the tower fell
  const jag = Array.from({ length: 16 }, () => random() * 0.13);
  const sides = 16;
  solids.push(
    tower({
      ...TOWER, y: ground(TOWER.x, TOWER.z) - 1, h: height, top: TOWER.r * 0.78, sides, rows: 17, tone: 0.34,
      left: (i) => {
        const away = Math.abs((((i - low - 9) % sides) + sides + sides / 2) % sides - sides / 2) / (sides / 2);
        return 0.5 + (1 - away) * 0.36 + jag[i];
      },
    }),
    gate(TOWER.x - 0.8, ground(TOWER.x, TOWER.z) - 0.5, TOWER.z - TOWER.r - 0.05, 3.6, 7.5),
  );
  // Its upper part lies in pieces beside it.
  const fallen = random() < 0.5 ? 1 : -1;
  for (let i = 0; i < 5; i++) {
    const x = TOWER.x + fallen * (16 + i * 6 + random() * 2);
    const z = 54 - i * 1.5 + random() * 5;
    const r = 4.6 - i * 0.6;
    solids.push(tower({ x, z, y: ground(x, z) - 1.5, h: r * (1 + random() * 0.5), r, top: r * 0.9, sides: 9, tone: 0.28, full: true, left: broken(0.72, random) }));
  }
  // An avenue of columns that leads to the gate
  const avenue = 6.5 + random() * 1.5;
  for (let z = 46; z > 12; z -= 6.5) {
    for (const side of [-1, 1]) {
      const whole = random() < 0.45;
      const x = TOWER.x - 6 + side * avenue - (46 - z) * 0.1;
      const y = ground(x, z) - 0.4;
      const h = whole ? 8.5 : 1.5 + random() * 5;
      solids.push(tower({ x, z, y, h, r: 0.95, top: 0.8, sides: 10, tone: 0.4, full: true, left: whole ? undefined : broken(0.8, random) }));
      if (whole) solids.push(box({ x, z: z - 0.05, w: 2.5, d: 2.5, y: y + h, h: 0.8, rows: false, tone: 0.4 }));
    }
  }
  for (let i = 0; i < 7; i++) {
    const x = -52 + random() * 104;
    const z = 66 + random() * 45;
    if (Math.abs(x - TOWER.x) > 14) solids.push(tower({ x, z, y: ground(x, z) - 0.5, h: 4 + random() * 9, r: 1.4, sides: 8, tone: 0.3, full: true, left: broken(0.7, random) }));
  }

  return {
    view: { y: 17, z: -20, tilt: 0.24, focus: { x: TOWER.x, z: 50 }, at: [0.68, 0.53] },
    moods: ["dawn", "night", "fog"],
    ground,
    solids,
    spots: [
      { x: TOWER.x - 2, z: 44, rx: 9, rz: 3, weight: 3 },
      { x: 3, z: 26, rx: 3.4, rz: 4.5, weight: 3 },
      { x: 28, z: 33, rx: 5, rz: 3.4, weight: 2 },
      { x: -16, z: 38, rx: 6, rz: 3.4, weight: 2 },
      { x: 18, z: 18, rx: 4.5, rz: 2.4, weight: 1 },
      { x: -26, z: 56, rx: 5, rz: 3, weight: 1 },
    ],
    tint: (tone) => tone * 1.25 + 0.05,
  };
};

export default desert;
