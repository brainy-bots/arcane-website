/** A siege: the crowd stands in front of a castle in a wooded valley. */
import { gray } from "../motion/canvas";
import { TAU, smooth, spread } from "../motion/math";
import { box, gate, tower } from "./world/solids";
import type { MakePlace, Moving, Walker } from "./world/types";

const WALL_Z = 58.4;

interface Shot {
  from: Walker;
  x: number;
  y: number;
  /** 0 to 1: in the air. Above 1: the ring where it hits. */
  age: number;
}

/** Shots from the crowd at the gate to the wall. */
function siege(base: number): Moving {
  let shots: Shot[] = [];
  return {
    step(people) {
      if (Math.random() < 0.1) {
        const from = people[Math.floor(Math.random() * people.length)];
        if (from.spot === 0) shots.push({ from, x: spread() * 13, y: base + 2 + Math.random() * 7, age: 0 });
      }
      for (const shot of shots) shot.age += 0.022;
      shots = shots.filter((shot) => shot.age < 1.35);
    },
    draw(day, night, project) {
      for (const shot of shots) {
        const [bx, by] = project(shot.x, shot.y, WALL_Z);
        const ax = shot.from.sx;
        const ay = shot.from.sy - shot.from.scale * 2;
        const u = Math.min(shot.age, 1);
        const x = ax + (bx - ax) * u;
        const y = ay + (by - ay) * u - Math.sin(u * Math.PI) * 46;
        for (const [g, v] of [[day, 0], [night, 1]] as const) {
          g.beginPath();
          if (shot.age < 1) {
            g.fillStyle = gray(v);
            g.arc(x, y, 2.6, 0, TAU);
            g.fill();
          } else {
            const e = (shot.age - 1) / 0.35;
            g.strokeStyle = gray(v, 1 - e);
            g.lineWidth = 2;
            g.arc(bx, by, 3 + e * 15, 0, TAU);
            g.stroke();
          }
        }
      }
    },
  };
}

const castle: MakePlace = (noise, random) => {
  const ground = (x: number, z: number) => {
    const hills = Math.max(smooth(30, 75, Math.abs(x) + z * 0.12), smooth(74, 125, z));
    const a = noise(x * 0.045 + 9, z * 0.045 + 9);
    const b = noise(x * 0.12 + 40, z * 0.12 + 3);
    const c = noise(x * 0.33 + 7, z * 0.33 + 21);
    return hills * (a * 30 + b * 11 + c * 3) + (1 - hills) * (a * 3 + b * 1.1 + c * 0.25);
  };
  const y = ground(0, 58) - 1;
  const about = (h: number) => h * (0.88 + random() * 0.26);
  const pointed = random() < 0.5; // round towers with pointed roofs, or square ones
  const wall = 15 + random() * 6; // from the gate to the corner towers

  const solids = [
    box({ x: 0, z: 72, w: 12, d: 9, h: about(19), y }),
    box({ x: 0, z: 60, w: 6.4, d: 2.4, h: 9.5, y, battlements: true }),
    gate(0, y, 58.7, 3.2, 6.6),
  ];
  for (const side of [-1, 1]) {
    const h = about(24);
    solids.push(
      box({ x: side * 4.5, z: 72.5, w: 3, d: 3, h, y }),
      box({ x: side * (wall / 2 + 1.5), z: 60, w: wall - 3, d: 2.4, h: 8, y, battlements: true }),
      box({ x: side * 4, z: 59.4, w: 3, d: 3.4, h: 12, y, battlements: true }),
    );
    const corner = about(12.5);
    if (pointed) {
      solids.push(
        tower({ x: side * wall, z: 59.6, y, h: corner, r: 2.8, rows: 10 }),
        tower({ x: side * wall, z: 59.5, y: y + corner, h: 5.5, r: 3.4, top: 0, tone: 0.2 }),
        tower({ x: side * 4.5, z: 72.4, y: y + h, h: 5, r: 2.3, top: 0, tone: 0.2 }),
      );
    } else {
      solids.push(box({ x: side * wall, z: 59.6, w: 5, d: 5, h: corner, y, battlements: true }));
    }
  }

  return {
    view: { y: 25, z: -20, tilt: 0.4, focus: { x: 0, z: 58 }, at: [0.5, 0.405] },
    moods: ["night", "dawn", "fog", "snow"],
    ground,
    solids,
    spots: [
      { x: 0, z: 45, rx: 8.6, rz: 5.3, weight: 3 },
      { x: -24, z: 33, rx: 5, rz: 3.1, weight: 2 },
      { x: 25, z: 36, rx: 5, rz: 3.1, weight: 2 },
      { x: -9, z: 22, rx: 5, rz: 3.1, weight: 1 },
      { x: 13, z: 20, rx: 5, rz: 3.1, weight: 1 },
      { x: -34, z: 50, rx: 5, rz: 3.1, weight: 1 },
      { x: 36, z: 52, rx: 5, rz: 2.4, weight: 1 },
    ],
    trees: (x, z) =>
      noise(x * 0.07 + 3, z * 0.07 + 60) > 0.5 && ground(x, z) < 17 && !(Math.abs(x) < wall + 4 && z > 49 && z < 80) ? 1 : 0,
    moving: siege(y),
  };
};

export default castle;
