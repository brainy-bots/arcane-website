/** The people of a place: where they walk, which server each belongs to, and how both look. */
import { gray, still, trace, type Painter } from "../../motion/canvas";
import { TAU, spread } from "../../motion/math";
import { farApart, joinNearest, mean } from "../../scenes/groups";
import { drawLabel, glow, labelWidth, serverLabel } from "../../scenes/paint";
import type { Stage } from "../../split/scene";
import type { Pen, Place, Point, Spot2, Walker } from "./types";

interface Person extends Walker {
  to: Spot2;
  speed: number;
  phase: number;
  walking: boolean;
  group: number;
  /** The two nearest people of the same group. */
  near: Person[];
}

interface Group extends Spot2 {
  /** The soft outline around the group on the screen, one point per direction. */
  outline?: Point[];
}

const REGROUP_MS = 250;
const DIRECTIONS: Point[] = Array.from({ length: 40 }, (_, i) => [Math.cos((i / 40) * TAU), Math.sin((i / 40) * TAU)]);

const distance = (a: Spot2, b: Spot2) => (a.x - b.x) ** 2 + ((a.z - b.z) * 1.2) ** 2;

/** The outermost point of a crowd in a direction. */
function outermost(people: Person[], [dx, dy]: Point): Point {
  let best = people[0];
  for (const p of people) if (p.sx * dx + p.sy * dy > best.sx * dx + best.sy * dy) best = p;
  return [best.sx, best.sy];
}

export function makeCrowd(stage: Stage, place: Place) {
  const { spots } = place;
  const floor = place.floor ?? place.ground;
  const light = glow(96, [[0, 0.8], [0.4, 0.22], [1, 0]]);
  const people: Person[] = [];
  let groups: Group[] = [];
  let lastGroup = 0;

  const total = spots.reduce((sum, s) => sum + s.weight, 0);
  function firstSpot() {
    let left = Math.random() * total;
    return Math.max(0, spots.findIndex((s) => (left -= s.weight) < 0));
  }

  function sendOff(p: Person) {
    const { x, z, rx, rz } = spots[p.spot];
    const within = () => Math.max(-1.2, Math.min(1.2, spread()));
    p.to = { x: x + within() * rx, z: z + within() * rz };
  }

  function newPerson(): Person {
    const p: Person = {
      x: 0, z: 0, to: { x: 0, z: 0 }, sx: 0, sy: 0, scale: 1,
      spot: firstSpot(),
      speed: 0.03 + Math.random() * 0.035,
      phase: Math.random() * TAU,
      walking: false,
      group: 0,
      near: [],
    };
    sendOff(p);
    p.x = p.to.x;
    p.z = p.to.z;
    return p;
  }

  function nearestTwo(p: Person, others: Person[]) {
    let first: Person | undefined;
    let second: Person | undefined;
    let d1 = 90;
    let d2 = 90;
    for (const o of others) {
      if (o === p) continue;
      const d = distance(o, p);
      if (d < d1) {
        second = first;
        d2 = d1;
        first = o;
        d1 = d;
      } else if (d < d2) {
        second = o;
        d2 = d;
      }
    }
    return [first, second].filter((o): o is Person => !!o);
  }

  function regroup() {
    joinNearest(people, groups, distance);
    groups.forEach((g, i) => {
      const own = people.filter((p) => p.group === i);
      if (!own.length) return;
      g.x = mean(own, (p) => p.x);
      g.z = mean(own, (p) => p.z);
    });
  }

  function connect() {
    const byGroup = groups.map((_, i) => people.filter((p) => p.group === i));
    for (const own of byGroup) for (const p of own) p.near = nearestTwo(p, own);
  }

  function drawPerson(g: Painter, { sx: x, sy: y, scale: s, walking, phase }: Person, t: number) {
    const h = s * 2.5;
    const hop = walking ? Math.abs(Math.sin(t * 0.009 + phase)) * s * 0.16 : 0;
    g.globalAlpha = 0.42;
    g.drawImage(light, x - h * 1.05, y - h * 1.6, h * 2.1, h * 2.1);
    g.globalAlpha = 1;
    g.fillStyle = gray(1, 0.16);
    g.beginPath();
    g.ellipse(x + s * 0.35, y, s * 0.75, s * 0.22, 0, 0, TAU);
    g.fill();
    g.lineWidth = Math.max(0.7, s * 0.07);
    const feet = y - hop * 0.3;
    const neck = y - h * 0.68 - hop;
    trace(g, [[x - s * 0.55, feet], [x - s * 0.3, neck], [x + s * 0.3, neck], [x + s * 0.55, feet]]);
    g.fillStyle = "#fff";
    g.strokeStyle = gray(0, 0.8);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(x, y - h * 0.84 - hop, s * 0.36, 0, TAU);
    g.fill();
    g.stroke();
  }

  /** The soft shapes around the groups. Returns where their labels go. */
  function drawGroups(g: Painter) {
    const labels: { x: number; y: number; server: number; size: number }[] = [];
    g.lineJoin = "round";
    groups.forEach((group, i) => {
      const own = people.filter((p) => p.group === i);
      if (own.length < 3) {
        group.outline = undefined;
        return;
      }
      const before = still ? undefined : group.outline;
      const outline = DIRECTIONS.map((direction, k): Point => {
        const to = outermost(own, direction);
        const from = before ? before[k] : to;
        return [from[0] + (to[0] - from[0]) * 0.05, from[1] + (to[1] - from[1]) * 0.05];
      });
      group.outline = outline;
      trace(g, outline);
      g.fillStyle = g.strokeStyle = gray(0, 0.09);
      g.fill();
      g.lineWidth = 30;
      g.stroke();
      const xs = outline.map(([x]) => x);
      const ys = outline.map(([, y]) => y);
      labels.push({ x: (Math.min(...xs) + Math.max(...xs)) / 2, y: Math.min(...ys) - 26, server: i + 1, size: own.length });
    });
    return labels;
  }

  function drawLabels(g: Painter, labels: ReturnType<typeof drawGroups>) {
    const used: { x: number; y: number; width: number }[] = [];
    labels.sort((a, b) => b.size - a.size);
    for (const { x, y: wanted, server, size } of labels) {
      const text = serverLabel(server, size);
      const width = labelWidth(g, text);
      let y = wanted;
      const taken = () => used.some((u) => Math.abs(u.x - x) < (u.width + width) / 2 + 4 && Math.abs(u.y - y) < 27);
      for (let i = 0; i < 6 && taken(); i++) y -= 27;
      const left = x - width / 2;
      if (left < 4 || x + width / 2 > stage.edge(y) - 6) continue;
      if (left < stage.text.right && y - 14 < stage.text.bottom) continue;
      used.push({ x, y, width });
      drawLabel(g, text, x, y, width);
    }
  }

  return {
    people,

    populate(players: number, servers: number) {
      while (people.length < players) people.push(newPerson());
      people.length = players;
      const old = groups;
      groups = farApart(people, servers, distance).map(({ x, z }, i) => ({ x, z, outline: old[i]?.outline }));
      for (let i = 0; i < 8; i++) regroup();
      connect();
    },

    /** The picture has a new size: the outlines start again. */
    forgetOutlines() {
      for (const g of groups) g.outline = undefined;
    },

    step(t: number) {
      for (const p of people) {
        const to = place.via?.(p, p.to) ?? p.to;
        const dx = to.x - p.x;
        const dz = to.z - p.z;
        const d = Math.hypot(dx, dz);
        p.walking = d >= 0.3;
        if (p.walking) {
          p.x += (dx / d) * p.speed;
          p.z += (dz / d) * p.speed;
        } else if (Math.random() < 0.012) {
          if (Math.random() < 0.16) p.spot = Math.floor(Math.random() * spots.length);
          sendOff(p);
        }
      }
      if (t - lastGroup > REGROUP_MS) {
        lastGroup = t;
        regroup();
        connect();
      }
    },

    /** Where everybody is on the screen, from far to near. */
    toScreen(project: Pen["project"]) {
      people.sort((a, b) => b.z - a.z);
      for (const p of people) [p.sx, p.sy, p.scale] = project(p.x, floor(p.x, p.z), p.z);
      return people;
    },

    draw(day: Painter, night: Painter, project: Pen["project"], t: number) {
      const { edge } = stage;
      this.toScreen(project);

      for (const p of people) if (p.sx >= edge(p.sy) - 30) drawPerson(night, p, t);

      const labels = drawGroups(day);
      day.strokeStyle = gray(0, 0.6);
      day.lineWidth = 1;
      day.beginPath();
      for (const p of people) {
        for (const o of p.near) {
          day.moveTo(p.sx, p.sy);
          day.lineTo(o.sx, o.sy);
        }
      }
      day.stroke();
      day.fillStyle = "#000";
      day.beginPath();
      for (const p of people) {
        const r = Math.max(1.8, p.scale * 0.24);
        day.moveTo(p.sx + r, p.sy);
        day.arc(p.sx, p.sy, r, 0, TAU);
      }
      day.fill();
      return () => drawLabels(day, labels);
    },
  };
}
