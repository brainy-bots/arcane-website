/**
 * A stone wall. A click makes a hole, and what nothing holds any more falls down.
 * It stays broken, also when the page is loaded again.
 */
import { fit, gray, onResize, still, whileVisible } from "../motion/canvas";
import { TAU, clamp, seeded } from "../motion/math";
import { load, save, type Fallen } from "./wall-memory";

interface Stone {
  row: number;
  column: number;
  x: number;
  y: number;
  tone: number;
  /** Still part of the wall. */
  held: boolean;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  /** Steps until it starts to fall. */
  wait: number;
  atRest: boolean;
}

interface Wall {
  stones: Stone[];
  /** The rubble on the ground, as heights of HEAPS columns. */
  heap: Float32Array;
}

const ROWS = 11;
const COLUMNS = 19;
const HEAPS = 120;
const REACH = 3; // how many stones a row carries sideways without support
const LONGEST_FALL = 600; // steps

const canvas = document.getElementById("wall") as HTMLCanvasElement;
const hint = document.getElementById("wall-hint")!;
const [standing, down] = ["wall-standing", "wall-fallen"].map((id) => document.getElementById(id)!);
let { painter: g, width: w, height: h } = fit(canvas);
let ground = 0;
let stoneW = 0;
let stoneH = 0;
let wall: Wall;
let dust: { x: number; y: number; age: number }[] = [];
let changed = true; // a wall that just stands there isn't painted again

const random = (size: number) => (Math.random() - 0.5) * size;
const columnOf = (s: Stone) => clamp(Math.floor(((s.x + stoneW / 2) / w) * HEAPS), 0, HEAPS - 1);

/** Fit the canvas and build the wall, with these stones already on the ground. */
function build(fallen: Fallen[]) {
  ({ painter: g, width: w, height: h } = fit(canvas));
  ground = h * 0.88;
  stoneW = (w * 0.9) / (COLUMNS + 0.5);
  stoneH = (h * 0.7) / ROWS;
  dust = [];
  const next = seeded(3);
  const stones = Array.from({ length: ROWS * COLUMNS }, (_, i): Stone => {
    const row = Math.floor(i / COLUMNS);
    const column = i % COLUMNS;
    return {
      row,
      column,
      x: (column + (row % 2 ? 0.5 : 0)) * stoneW + w * 0.05,
      y: ground - (row + 1) * stoneH,
      tone: 0.42 + next() * 0.34,
      held: true,
      vx: 0, vy: 0, angle: 0, spin: 0, wait: 0, atRest: false,
    };
  }).filter((s) => s.row < ROWS - 1 || s.column % 2 === 0); // battlements
  wall = { stones, heap: new Float32Array(HEAPS) };
  for (const [i, x, y, angle] of fallen) {
    Object.assign(stones[i], { x: x * w, y: y * h, angle, held: false });
    layDown(stones[i], wall.heap);
  }
  draw();
}

/** The stones that still have a way down to the ground. */
function supported({ stones }: Wall) {
  const at = new Map(stones.filter((s) => s.held).map((s) => [s.row * 100 + s.column, s]));
  const sideways = new Map<Stone, number>();
  const queue: [Stone, number][] = [...at.values()].filter((s) => s.row === 0).map((s) => [s, 0]);
  for (const [stone, steps] of queue) {
    if ((sideways.get(stone) ?? Infinity) <= steps) continue;
    sideways.set(stone, steps);
    const { row, column } = stone;
    const shift = row % 2;
    for (const c of [column + shift - 1, column + shift]) {
      const above = at.get((row + 1) * 100 + c);
      if (above) queue.push([above, steps]);
    }
    if (steps >= REACH) continue;
    for (const c of [column - 1, column + 1]) {
      const beside = at.get(row * 100 + c);
      if (beside) queue.push([beside, steps + 1]);
    }
  }
  return sideways;
}

/** Returns whether the hit broke anything. */
function hit(x: number, y: number) {
  const radius = h * 0.13;
  let broken = false;
  for (const s of wall.stones) {
    const dx = s.x + stoneW / 2 - x;
    const dy = s.y + stoneH / 2 - y;
    if (!s.held || Math.hypot(dx, dy) > radius * (0.8 + Math.random() * 0.35)) continue;
    Object.assign(s, { held: false, vx: dx * 0.05 + random(5), vy: dy * 0.05 - Math.random() * 4.5, spin: random(0.3) });
    broken = true;
  }
  const safe = supported(wall);
  for (const s of wall.stones) {
    if (!s.held || safe.has(s)) continue;
    Object.assign(s, { held: false, vx: random(1.2), spin: random(0.08), wait: 8 + s.row * 3 + Math.random() * 10 });
  }
  dust.push({ x, y, age: 0 });
  return broken;
}

/** The stone stops here, and the rubble below it grows. */
function layDown(s: Stone, heap: Float32Array) {
  s.atRest = true;
  const column = columnOf(s);
  const reach = Math.round((stoneW / w) * (HEAPS / 2));
  for (let k = -reach; k <= reach; k++) {
    const c = column + k;
    if (c >= 0 && c < HEAPS) heap[c] = Math.min(h * 0.2, heap[c] + stoneH * 0.34 * (1 - Math.abs(k) / (reach + 1)));
  }
}

const falling = ({ stones }: Wall) => stones.some((s) => !s.held && !s.atRest);

function step({ stones, heap }: Wall) {
  for (const s of stones) {
    if (s.held || s.atRest || s.wait-- > 0) continue;
    s.vy += 0.42;
    s.x += s.vx;
    s.y += s.vy;
    s.angle += s.spin;
    const floor = ground + h * 0.05 - heap[columnOf(s)] - stoneH;
    if (s.y <= floor || s.vy <= 0) continue;
    s.y = floor;
    if (s.vy > 4) {
      s.vy *= -0.24;
      s.vx *= 0.6;
      s.spin *= 0.5;
    } else {
      layDown(s, heap);
    }
  }
}

/** Where everything will lie once the fall is over. The same steps as on the screen, ahead of time. */
function settled(): Fallen[] {
  const ahead = structuredClone(wall);
  for (let i = 0; i < LONGEST_FALL && falling(ahead); i++) step(ahead);
  const short = (v: number) => Math.round(v * 1e4) / 1e4;
  return ahead.stones.flatMap((s, i): Fallen[] =>
    s.held ? [] : [[i, short(s.x / w), short(s.y / h), short(s.angle % TAU)]],
  );
}

function drawStone(s: Stone) {
  const width = stoneW - 1.6;
  const height = stoneH - 1.6;
  g.save();
  g.translate(s.x + stoneW / 2, s.y + stoneH / 2);
  g.rotate(s.angle);
  g.fillStyle = gray(s.tone);
  g.fillRect(-width / 2, -height / 2, width, height);
  g.fillStyle = gray(s.tone + 0.14);
  g.fillRect(-width / 2, -height / 2, width, 2.4);
  g.fillStyle = gray(s.tone - 0.2);
  g.fillRect(-width / 2, height / 2 - 2.4, width, 2.4);
  g.restore();
}

function draw() {
  g.fillStyle = "#0d0d0d";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#262626";
  g.fillRect(0, ground, w, h);
  const held = wall.stones.filter((s) => s.held).length;
  standing.textContent = `${held} stones standing`;
  down.textContent = `${wall.stones.length - held} fallen`;
  for (const s of wall.stones) if (s.held) drawStone(s);
  for (const s of wall.stones) if (!s.held) drawStone(s);
  for (const d of dust) {
    g.fillStyle = gray(1, 0.28 * (1 - d.age));
    g.beginPath();
    g.arc(d.x, d.y, h * (0.1 + d.age * 0.2), 0, TAU);
    g.fill();
  }
}

function strike(x: number, y: number) {
  const whole = wall.stones.every((s) => s.held);
  const broken = hit(x, y);
  changed = true;
  if (broken) {
    // Saved at once, so that a reload in the middle of the fall finds it finished.
    const fallen = settled();
    if (save(fallen) && whole) hint.textContent = "Now reload the page.";
    if (still) build(fallen);
  }
}

canvas.addEventListener("click", (e) => {
  const box = canvas.getBoundingClientRect();
  strike(e.clientX - box.left, e.clientY - box.top);
});
canvas.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  e.preventDefault();
  strike(w * (0.15 + Math.random() * 0.7), h * (0.3 + Math.random() * 0.45));
});
document.getElementById("rebuild")!.addEventListener("click", () => {
  save([]);
  build([]);
  hint.textContent = "Click the wall.";
});
onResize(() => {
  if (canvas.clientWidth !== w) build(settled());
});

build([]);
const before = load(wall!.stones.length);
if (before.length) {
  build(before);
  hint.textContent = "Still broken.";
}

whileVisible(canvas, (steps) => {
  if (!changed) return;
  for (let i = 0; i < steps; i++) {
    step(wall);
    for (const d of dust) d.age += 0.025;
  }
  dust = dust.filter((d) => d.age < 1);
  draw();
  changed = dust.length > 0 || falling(wall);
}, true);
