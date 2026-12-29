/** The players on the painted side: a sheet with every figure in every step of its walk. */
import { TAU } from "../motion/math";
import type { Painter } from "../motion/canvas";
import type { Style } from "./styles";

const W = 144;
const H = 192;
const FEET = 181;
export const KINDS = 5;
export const STEPS = 8;
export const SHEET = { columns: STEPS + 1, rows: KINDS };
/** The height of one picture, in units of the land. */
export const TALL = 3.1;

const COLOURS = [
  { cloth: "#b8242e", dark: "#5e1420", trim: "#e7b04a" },
  { cloth: "#8fa3c4", dark: "#3b4a72", trim: "#e8edf6" },
  { cloth: "#6d3fae", dark: "#331d5e", trim: "#8fe3ff" },
  { cloth: "#3f7d4c", dark: "#1c3f2c", trim: "#d9b36a" },
  { cloth: "#d98a2b", dark: "#7a3f16", trim: "#f6e2ae" },
];
const SKIN = "#e8b48c";
const LEATHER = "#5b3a28";
const STEEL = "#cfd8e8";

type Point = [number, number];

/** One figure that walks to the right. Without a step it stands. */
function paint(g: Painter, kind: number, ink: boolean, step?: number) {
  const { cloth, dark, trim } = COLOURS[kind];
  const swing = step === undefined ? 0 : Math.sin(step * TAU);
  const lift = step === undefined ? 0 : Math.abs(Math.cos(step * TAU)) * 4;
  const x = W / 2 - 4;
  g.lineJoin = g.lineCap = "round";
  const black = kind === 3; // in ink, some wear black

  const fill = (colour: string, solid = false) => {
    g.fillStyle = ink ? (solid ? "#0d0c10" : "#fff") : colour;
    g.fill();
    if (!ink) return;
    g.strokeStyle = "#0d0c10";
    g.lineWidth = 5;
    g.stroke();
  };
  const limb = (points: Point[], width: number, colour: string) => {
    const line = () => {
      g.beginPath();
      for (const p of points) g.lineTo(...p);
      g.stroke();
    };
    if (ink) {
      g.strokeStyle = "#0d0c10";
      g.lineWidth = width + 5;
      line();
    }
    g.strokeStyle = ink ? "#fff" : colour;
    g.lineWidth = ink ? Math.max(2, width - 4) : width;
    line();
  };
  const shape = (...path: [Point, Point?, Point?][]) => {
    g.beginPath();
    path.forEach(([a, b, c], i) => (!i ? g.moveTo(...a) : c ? g.bezierCurveTo(...a, ...b!, ...c) : b ? g.quadraticCurveTo(...a, ...b) : g.lineTo(...a)));
    g.closePath();
  };
  /** Light from the front, dark at the back. */
  const across = (from: string, to: string) => {
    const c = g.createLinearGradient(x - 32, 0, x + 26, 0);
    c.addColorStop(0, from);
    c.addColorStop(0.65, to);
    return c as unknown as string;
  };

  const hip = 122 - lift;
  const leg = (s: number, colour: string) => {
    const foot: Point = [x + s * 21, FEET - 4 - Math.max(0, -s) * 7 * Math.abs(swing)];
    limb([[x + s * 2, hip], [x + s * 9 + 5, (hip + FEET) / 2 - 2], foot], 13, colour);
    limb([foot, [foot[0] + 8, foot[1] + 1]], 9, LEATHER);
  };
  const shoulder = 72 - lift;
  const arm = (s: number, colour: string): Point => {
    const hand: Point = [x + 12 + s * 15, shoulder + 38 - Math.abs(s) * 5];
    limb([[x + 1, shoulder + 4], [x + 2 + s * 9, shoulder + 24], hand], 11, colour);
    return hand;
  };

  // From the back: the far arm and leg, the cloak, then the body.
  if (kind !== 1) arm(-swing * 0.8, dark);
  leg(-swing, "#2c2430");
  const tail = 10 + swing * 5 + (step === undefined ? 0 : 9); // the cloak hangs back while walking
  if (kind !== 4) {
    shape([[x + 5, shoulder - 6]], [[x - 24, shoulder], [x - 26, 118], [x - 25 - tail, 166 - lift]], [[x - 14, 174 - lift], [x + 2, 160 - lift]], [[x + 8, 110], [x + 13, shoulder]]);
    fill(across(dark, cloth), black);
  }
  leg(swing, "#3a3040");
  const long = kind === 2; // a robe
  shape([[x - 11, shoulder - 4]], [[x - 18, 100], [x - 15 - (long ? 6 : 0), long ? 170 - lift : 140 - lift]], [[x + 2, long ? 176 - lift : 147 - lift], [x + 18 + (long ? 6 : 0) + swing * 4, long ? 168 - lift : 138 - lift]], [[x + 17, 96], [x + 13, shoulder - 4]]);
  fill(kind === 1 ? across("#5a688c", STEEL) : across(dark, long ? cloth : kind === 0 ? "#7e5a3e" : cloth), black && kind === 3);
  // belt and trim
  g.lineWidth = 5;
  g.strokeStyle = ink ? (black && kind === 3 ? "#fff" : "#0d0c10") : trim;
  g.beginPath();
  g.moveTo(x - 15, 114 - lift);
  g.quadraticCurveTo(x, 119 - lift, x + 16, 113 - lift);
  g.stroke();
  if (long) {
    g.beginPath();
    g.moveTo(x - 20, 166 - lift);
    g.quadraticCurveTo(x + 2, 172 - lift, x + 23 + swing * 4, 164 - lift);
    g.stroke();
  }

  // head
  const head = 48 - lift;
  g.beginPath();
  g.ellipse(x + 5, head, 14, 16, 0, 0, TAU);
  fill(SKIN);
  if (kind === 1 || kind === 4) {
    shape([[x - 12, head + 10]], [[x - 14, head - 20], [x + 5, head - 22]], [[x + 23, head - 20], [x + 21, head + 2]], [[x + 10, head]], [[x + 9, head + 14]]);
    fill(across("#6a7590", STEEL));
    shape([[x + 4, head - 19]], [[x - 22, head - 38], [x - 28, head - 4]], [[x - 16, head - 18], [x - 2, head - 14]]);
    fill(kind === 1 ? "#c42a36" : "#2f59b8", kind === 4);
  } else if (kind === 2) {
    shape([[x - 24, head - 5]], [[x + 4, head - 13], [x + 32, head - 7]], [[x + 14, head - 14]], [[x + 6, head - 34], [x - 12, head - 42]], [[x - 8, head - 26], [x - 9, head - 13]]);
    fill(across(dark, cloth), true);
  } else {
    shape([[x - 8, head + 20]], [[x - 24, head - 14], [x + 1, head - 22]], [[x + 20, head - 22], [x + 18, head - 5]], [[x + 6, head - 8], [x + 3, head + 6]], [[x + 6, head + 16], [x + 12, head + 20]]);
    fill(across(dark, cloth), black);
  }

  // the near arm and what it carries
  if (kind === 0) {
    limb([[x + 27, 14 - lift], [x + 27, 172 - lift]], 4, "#8a6242");
    shape([[x + 27, 0]], [[x + 33, 17]], [[x + 27, 25]], [[x + 21, 17]]);
    fill(STEEL);
    limb([[x + 1, shoulder + 5], [x + 9, shoulder + 26], [x + 26, shoulder + 20]], 11, cloth);
  } else if (kind === 2) {
    limb([[x + 30, 34 - lift], [x + 28, 174 - lift]], 5, "#7a5638");
    if (!ink) {
      const glow = g.createRadialGradient(x + 30, 27 - lift, 1, x + 30, 27 - lift, 18);
      glow.addColorStop(0, "#fff");
      glow.addColorStop(0.35, trim);
      glow.addColorStop(1, "rgb(120 220 255 / 0)");
      g.fillStyle = glow;
      g.fillRect(x + 10, 8 - lift, 40, 40);
    } else {
      g.beginPath();
      g.arc(x + 30, 27 - lift, 8, 0, TAU);
      fill("#fff");
    }
    limb([[x + 1, shoulder + 5], [x + 11, shoulder + 26], [x + 28, shoulder + 18]], 13, cloth);
  } else if (kind === 3) {
    const [hx, hy] = arm(swing * 0.5 + 0.4, cloth);
    g.strokeStyle = ink ? "#0d0c10" : "#a8763f";
    g.lineWidth = 5;
    g.beginPath();
    g.arc(hx - 14, hy, 32, -1.15, 1.15);
    g.stroke();
    limb([[x - 16, shoulder - 12], [x - 6, shoulder + 28]], 8, LEATHER); // arrows on the back
  } else {
    const [hx, hy] = arm(swing * 0.7, kind === 1 ? "#a9b6d0" : cloth);
    if (kind === 1) {
      limb([[hx, hy], [hx + 25, hy - 44]], 5, STEEL);
      limb([[hx - 3, hy - 13], [hx + 13, hy - 5]], 4, trim);
    }
    g.beginPath();
    g.ellipse(x + (kind === 1 ? -8 : 14), 106 - lift, 16, 22, 0, 0, TAU);
    fill(kind === 1 ? "#2f59b8" : "#c42a36");
    g.lineWidth = 4;
    g.strokeStyle = ink ? "#0d0c10" : trim;
    g.stroke();
    g.beginPath();
    g.arc(x + (kind === 1 ? -8 : 14), 106 - lift, 5, 0, TAU);
    fill(trim, true);
  }
}

export function paintSheet(kit: Style["figures"]) {
  const canvas = document.createElement("canvas");
  canvas.width = W * SHEET.columns;
  canvas.height = H * SHEET.rows;
  const g = canvas.getContext("2d")!;
  for (let kind = 0; kind < KINDS; kind++) {
    for (let step = 0; step <= STEPS; step++) {
      g.save();
      g.translate(step * W, kind * H);
      paint(g, kind, kit === "ink", step < STEPS ? step / STEPS : undefined);
      g.restore();
    }
  }
  return canvas;
}

/** One figure on an ordinary canvas, for browsers without WebGL 2. */
export function drawFigure(g: Painter, sheet: HTMLCanvasElement, column: number, row: number, x: number, y: number, unit: number, facing: number) {
  const h = unit * TALL;
  g.save();
  g.translate(x, y);
  g.scale(facing, 1);
  g.drawImage(sheet, column * W, row * H, W, H, (-h * W) / H / 2, (-h * FEET) / H, (h * W) / H, h);
  g.restore();
}
