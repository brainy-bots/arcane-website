/**
 * One world, seen twice: as rough blocks, the way a game calculates it, and
 * painted, in one of several styles. The players are the same on both sides
 * and stand at the same places.
 */
import type { Painter } from "../motion/canvas";
import { clamp } from "../motion/math";
import { isFrozen } from "../motion/pause";
import { shown } from "../places";
import castle from "../places/castle";
import { makeCamera, type Camera } from "../places/world/camera";
import { makeCrowd } from "../places/world/crowd";
import { paintLand } from "../places/world/land";
import { moods } from "../places/world/moods";
import type { Point3, View, Walker } from "../places/world/types";
import { settle } from "../places/world/world";
import { glow } from "../scenes/paint";
import type { CreateScene, Stage } from "../split/scene";
import { mountSplit } from "../split/split";
import { drawFigure, KINDS, paintSheet, STEPS } from "./figures";
import { createPainted, openCard, stepAt, type Card, type Disc, type Light, type Painted } from "./painted";
import { drawBlock, drawPyramid, paintRough } from "./rough";
import { styles, type Style } from "./styles";
import { plant, type Tree } from "./trees";

const VIEW: View = { y: 12, z: -11, tilt: 0.12, focus: { x: 0, z: 58 }, at: [0.53, 0.66] };
const CHANGE_MS = 1300; // a new style spreads over the picture

/** What is only known here about somebody who walks. */
interface Gait {
  x: number;
  z: number;
  walked: number;
  facing: number;
  /** 0 behind a hill, 1 in view. */
  seen: number;
}

let style = styles[0];
/** Set by the scene that is on the page. */
let changeStyle = () => {};
let free = () => {};
let card: Card | undefined;

const createVision: CreateScene = (stage) => {
  // The castle of the hero, if it shows one.
  const seed = castleSeed();
  const { place: made, noise } = settle(castle, seed, "night");
  // A phone shows a narrow part of the valley, so there everybody moves together.
  const spots = stage.narrow ? made.spots.map((s) => ({ ...s, x: s.x * 0.45, rx: s.rx * 0.75 })) : made.spots;
  const place = { ...made, view: VIEW, spots };
  const { ground } = place;
  const crowd = makeCrowd(stage, place);
  const spark = tinted("#ffb35c");

  const on = (x: number, z: number, up = 0): Point3 => [x, ground(x, z) + up, z];
  const camps = spots.slice(1, 6).map((s) => on(s.x + 1, s.z + s.rz * 0.3));
  const lights: Light[] = [
    ...camps.map(([x, y, z]): Light => [x, y + 1.4, z, 2.7]),
    ...[-1, 1].map((side): Light => [side * 2.35, ground(0, 57) + 4.4, 57.1, 0.85]), // torches
    [0, ground(0, 55) + 2.6, 55.4, 2.6], // from the open gate, always the last one
  ];

  let camera: Camera;
  let trees: Tree[] = [];
  let rough: HTMLCanvasElement;
  let painted: Painted | undefined;
  let simple: { picture: HTMLCanvasElement; sheet: HTMLCanvasElement } | undefined; // without WebGL 2
  let before: HTMLCanvasElement | undefined; // the old style, while the new one spreads
  let changed = 0;
  let time = 0;
  let drawn = { at: -1e9, from: 0 };
  const gaits = new Map<Walker, Gait>();

  /** Sun or moon where mountains and towers leave the most room. */
  function skyFor({ disc }: Style): Disc {
    const { width, height } = stage;
    const skyline = (sx: number) => {
      let top = camera.horizon;
      for (let z = 74; z < 138; z += 4) {
        const x = ((sx - camera.lens.left) * (z - VIEW.z)) / camera.lens.zoom;
        top = Math.min(top, camera.project(x, ground(x, z), z)[1]);
      }
      return top;
    };
    const wanted = height * disc;
    let best = { x: width * 0.82, room: -Infinity };
    for (let u = 0.76; u <= 0.93; u += 0.02) {
      const room = Math.min(...[-1, -0.5, 0, 0.5, 1].map((k) => skyline(u * width + k * wanted)));
      if (room > best.room + 4) best = { x: u * width, room };
    }
    const r = clamp((best.room - 12) / 2.2, height * 0.03, wanted);
    return { x: best.x, y: Math.max(r + 10, Math.min(best.room - r - 6, height * 0.19)), r };
  }

  const world = () => ({ stage, place, mood: moods.night, camera, noise, seed });

  /** Without WebGL 2: the picture of the opening, by night, drawn or at dawn. */
  function paintSimple() {
    const mood = style.look === 2 ? moods.dawn : moods.night;
    simple = { picture: paintLand({ ...world(), mood }, style.look === 1), sheet: paintSheet(style.figures) };
  }

  function wear() {
    drawn.at = -1e9;
    if (painted && !painted.lost()) painted.wear(style);
    else paintSimple();
  }

  changeStyle = () => {
    before = undefined;
    if (!isFrozen()) {
      before = document.createElement("canvas");
      before.width = stage.night.canvas.width;
      before.height = stage.night.canvas.height;
      before.getContext("2d")!.drawImage(stage.night.canvas, 0, 0);
    }
    changed = time;
    wear();
  };
  free = () => painted?.free();

  /** Hills hide people: is the ground higher somewhere on the way to the eye? */
  function hidden(x: number, z: number) {
    const y = ground(x, z) + 1.6;
    for (let i = 1; i <= 12; i++) {
      const u = (i / 12) ** 1.4 * 0.7;
      const [px, pz] = [x * (1 - u), z + (VIEW.z - z) * u];
      if (ground(px, pz) > y + (VIEW.y - y) * u) return true;
    }
    return false;
  }

  function covers(tree: Tree, p: Walker) {
    const [sx, sy, scale] = camera.project(tree.x, tree.y, tree.z);
    return Math.abs(p.sx - sx) < scale * tree.size * 0.45 + p.scale && p.sy > sy - scale * tree.size - p.scale && p.sy - p.scale * 2.6 < sy;
  }

  function drawRough(g: Painter, people: Walker[]) {
    g.drawImage(rough, 0, 0, stage.width, stage.height);
    const near = people.filter((p) => p.sx < stage.edge(p.sy) + 30);
    const things = [
      ...near.map((p) => ({
        z: p.z,
        draw() {
          g.globalAlpha = gaits.get(p)!.seen;
          drawBlock(g, p);
          g.globalAlpha = 1;
        },
      })),
      // Trees are in the picture already; those in front of somebody are drawn again.
      ...trees.filter((t) => t.z < 58 && near.some((p) => p.z > t.z && covers(t, p))).map((t) => ({ z: t.z, draw: () => drawPyramid(g, camera.project, t) })),
    ].sort((a, b) => b.z - a.z);
    for (const thing of things) thing.draw();
  }

  const columnOf = (gait: Gait, walking: boolean) => (walking ? stepAt(gait.walked) : STEPS);

  function drawPainted(g: Painter, people: ReturnType<typeof crowd.toScreen>, t: number) {
    const { width, height, edge } = stage;
    if (painted?.lost()) {
      painted = undefined;
      paintSimple();
    }
    const kindOf = (phase: number) => Math.floor(phase * 97) % KINDS;
    if (!painted) {
      g.drawImage(simple!.picture, 0, 0, width, height);
      for (const p of people) {
        const gait = gaits.get(p)!;
        g.globalAlpha = gait.seen;
        drawFigure(g, simple!.sheet, columnOf(gait, p.walking), kindOf(p.phase), p.sx, p.sy, p.scale, gait.facing);
      }
      g.globalAlpha = 1;
      return;
    }
    // Pictures made by hand change less often, unless the line moved back.
    if (style.rate && t - drawn.at < 1000 / style.rate - 4 && t >= drawn.at && !isFrozen()) {
      g.drawImage(painted.canvas, 0, 0, width, height);
      return;
    }
    const figures = people.map((p) => {
      const gait = gaits.get(p)!;
      return { x: p.x, y: ground(p.x, p.z), z: p.z, kind: kindOf(p.phase), step: columnOf(gait, p.walking), facing: gait.facing };
    });
    drawn = { at: t, from: style.rate ? 0 : edge(0) };
    g.drawImage(painted.draw(t, figures, drawn.from), 0, 0, width, height);
  }

  /** The shots of the siege as burning arrows. They are drawn for both sides; this one listens in. */
  const arrows = (() => {
    let arc = [0, 0, 0];
    let trail: { x: number; y: number; hit: number }[] = [];
    let old: typeof trail = [];
    const listener = {
      beginPath() {},
      arc: (x: number, y: number, r: number) => (arc = [x, y, r]),
      fill: () => trail.push({ x: arc[0], y: arc[1], hit: 0 }),
      stroke: () => trail.push({ x: arc[0], y: arc[1], hit: clamp((arc[2] - 3) / 15, 0.01) }),
    };
    return {
      listener: listener as unknown as Painter,
      draw(g: Painter) {
        g.save();
        g.lineCap = "round";
        const paper = style.look > 0;
        if (!paper) g.globalCompositeOperation = "lighter";
        for (const { x, y, hit } of trail) {
          if (paper) {
            g.fillStyle = style.look === 1 ? "#0d0c10" : "#d6452c";
            g.globalAlpha = 1 - hit;
            g.beginPath();
            g.arc(x, y, 2.4 + hit * 9, 0, 7);
            g.fill();
            continue;
          }
          const from = old.filter((o) => !o.hit && !hit).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
          const r = hit ? 10 + hit * 26 : 11;
          g.globalAlpha = hit ? (1 - hit) * 0.9 : 0.8;
          g.drawImage(spark, x - r, y - r, r * 2, r * 2);
          if (!from || Math.hypot(from.x - x, from.y - y) > 30) continue;
          g.strokeStyle = "#ffcf8a";
          g.lineWidth = 1.8;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + (from.x - x) * 5, y + (from.y - y) * 5);
          g.stroke();
        }
        g.restore();
        old = trail;
        trail = [];
      },
    };
  })();

  return {
    populate(players, servers) {
      crowd.populate(players, servers);
    },

    resize() {
      camera = stage.narrow ? closer(makeCamera(stage, VIEW, ground(0, 58)), stage) : makeCamera(stage, VIEW, ground(0, 58));
      trees = plant(world());
      rough = paintRough(world(), trees, camps);
      before = undefined;
      painted?.free();
      painted = card && createPainted(card, world(), trees, camps, lights, skyFor);
      wear();
    },

    step(t) {
      crowd.step(t);
      place.moving?.step(crowd.people);
    },

    draw(t) {
      time = t;
      const { day, night, width, height, edge } = stage;
      const people = crowd.toScreen(camera.project);
      people.forEach((p, i) => {
        let gait = gaits.get(p);
        if (!gait) gaits.set(p, (gait = { x: p.x, z: p.z, walked: p.phase, facing: Math.sin(p.phase * 50) < 0 ? -1 : 1, seen: hidden(p.x, p.z) ? 0 : 1 }));
        const [dx, dz] = [p.x - gait.x, p.z - gait.z];
        gait.walked += Math.hypot(dx, dz);
        if (Math.abs(dx) > 0.012) gait.facing = Math.sign(dx);
        [gait.x, gait.z] = [p.x, p.z];
        // A few in every picture are enough: nobody walks fast.
        if ((i + Math.round(t / 16)) % 6 === 0) gait.seen = clamp(gait.seen + (hidden(p.x, p.z) ? -0.25 : 0.25));
      });

      drawRough(day, people);
      drawPainted(night, people, t);
      place.moving?.draw(day, arrows.listener, camera.project);
      arrows.draw(night);

      const spread = before && !isFrozen() ? clamp((t - changed) / CHANGE_MS) : 1;
      if (!before || spread === 1) {
        before = undefined; // only one style stays in memory
        return;
      }
      // The old picture gives way, from the line to the right.
      const reach = (width - edge(0) + height * 0.45) * (1 - (1 - spread) ** 2);
      night.save();
      night.beginPath();
      for (const [x, y] of [[edge(0) + reach, 0], [width * 2, 0], [width * 2, height], [edge(height) + reach, height]]) night.lineTo(x, y);
      night.clip();
      night.drawImage(before, 0, 0, width, height);
      night.restore();
      night.strokeStyle = "rgb(255 255 255 / 0.9)";
      night.lineWidth = 3;
      night.beginPath();
      night.moveTo(edge(0) + reach, 0);
      night.lineTo(edge(height) + reach, height);
      night.stroke();
    },
  };
};

function tinted(colour: string) {
  const halo = glow(64, [[0, 1], [0.12, 0.8], [0.3, 0.25], [1, 0]]);
  const g = halo.getContext("2d")!;
  g.globalCompositeOperation = "source-atop";
  g.globalAlpha = 0.8;
  g.fillStyle = colour;
  g.fillRect(0, 0, 64, 64);
  return halo;
}

/** The camera for a small screen: the castle in the middle, as wide as it fits. */
function closer(camera: Camera, { width, height }: Stage): Camera {
  const { lens } = camera;
  const zoom = Math.max(width * 1.15, height * 1.02);
  const [fx, fy] = camera.project(0, 0, 58);
  const k = zoom / lens.zoom;
  const [x, y] = [width * 0.53, height * 0.68];
  const move = (v: number, from: number, to: number) => to + (v - from) * k;
  return {
    ...camera,
    project(px, py, pz) {
      const [sx, sy, s] = camera.project(px, py, pz);
      return [move(sx, fx, x), move(sy, fy, y), s * k];
    },
    visible: (z) => {
      const unit = ((z - VIEW.z) * 1.2) / zoom;
      return [-x * unit - 14, (width - x) * unit + 14];
    },
    lens: { ...lens, zoom, left: move(lens.left, fx, x), top: move(lens.top, fy, y) },
    horizon: move(camera.horizon, fy, y),
  };
}

let own: number | undefined;
function castleSeed() {
  if (shown.name === "castle") return shown.seed;
  own ??= 1 + Math.floor(Math.random() * 9999);
  return own;
}

const root = document.getElementById("vision")!;
const button = document.getElementById("vision-style") as HTMLButtonElement;
const label = document.getElementById("vision-style-name")!;
const names = [document.getElementById("vision-day")!, document.getElementById("vision-night")!];

function mount() {
  const [day, night] = names;
  const players = { players: innerWidth <= 860 ? 60 : 110, servers: 1 };
  let seed = castleSeed();
  const split = mountSplit(root, createVision, {
    ...players,
    ownPace: true,
    onLine({ edge }) {
      day.classList.toggle("is-cut", day.offsetLeft + day.offsetWidth >= edge(day.offsetTop) - 4);
      night.classList.toggle("is-cut", night.offsetLeft <= edge(night.offsetTop + night.offsetHeight) + 4);
      const left = Number(root.querySelector("[role=slider]")!.getAttribute("aria-valuenow"));
      document.getElementById("vision-calculated")!.textContent = `${left}% calculated`;
      document.getElementById("vision-painted")!.textContent = `${100 - left}% painted`;
    },
  });

  button.addEventListener("click", () => {
    style = styles[(styles.indexOf(style) + 1) % styles.length];
    label.textContent = style.name;
    changeStyle();
    if (isFrozen()) split.moveBy(0, 0.96); // draws once
  });

  // "New world" at the top may have built another castle. Follow the next time this comes into view.
  new IntersectionObserver((entries) => {
    if (!entries[entries.length - 1].isIntersecting || castleSeed() === seed) return;
    seed = castleSeed();
    free();
    split.show(createVision, players);
  }, { rootMargin: "30% 0px" }).observe(root);
}

/** Runs once, when the visitor is this near. */
const whenNear = (margin: string, start: () => void) =>
  new IntersectionObserver((entries, observer) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    observer.disconnect();
    start();
  }, { rootMargin: `${margin} 0px` }).observe(root);

// This file loads three screens ahead (Plans.astro), so the graphics card can get ready in the background.
card = await openCard();
whenNear("100%", mount);
