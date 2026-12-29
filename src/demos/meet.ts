/** Two groups of players walk towards each other and are joined on one server before they meet. */
import { LABEL_FONT, fit, gray, onResize, whileVisible } from "../motion/canvas";
import { TAU, seeded, smooth } from "../motion/math";

const LOOP_MS = 9000;
const STILL_AT = 0.5; // the moment shown with reduced motion
const JOINED = 0.43;
const MET = 0.72;

const canvas = document.getElementById("meet") as HTMLCanvasElement;
const servers = document.getElementById("meet-servers")!;
let { painter: g, width: w, height: h } = fit(canvas);

const crowds = [5, 6].map((seed) => {
  const random = seeded(seed);
  return Array.from({ length: 7 }, () => ({ x: (random() - 0.5) * 0.17, y: (random() - 0.5) * 0.26, phase: random() * TAU }));
});

const chanceAt = (u: number) => 0.04 + 0.94 * smooth(0.12, 0.52, u);

function drawServer(from: number, to: number, name: string, alpha: number) {
  if (alpha <= 0) return;
  const y = h * 0.34;
  g.strokeStyle = gray(1, alpha);
  g.fillStyle = gray(1, alpha * 0.09);
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(from, y - h * 0.2, to - from, h * 0.4, 16);
  g.fill();
  g.stroke();
  g.fillStyle = gray(1, alpha);
  g.textAlign = "center";
  g.fillText(name, (from + to) / 2, y - h * 0.2 - 11);
}

function drawChance(u: number) {
  const left = w * 0.07;
  const width = w * 0.86;
  const bottom = h * 0.93;
  const height = h * 0.23;
  const y = (chance: number) => bottom - chance * height;

  g.strokeStyle = gray(1, 0.35);
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(left, bottom);
  g.lineTo(left + width, bottom);
  g.stroke();

  g.strokeStyle = "#fff";
  g.lineWidth = 3;
  g.beginPath();
  for (let v = 0; v <= u; v += 0.01) g.lineTo(left + width * v, y(chanceAt(v)));
  g.stroke();

  g.textAlign = "left";
  g.fillStyle = "#fff";
  g.fillText(`Chance they meet: ${Math.round(chanceAt(u) * 100)}%`, left, bottom - height - 14);

  for (const [at, name] of [[JOINED, "Same server"], [MET, "They meet"]] as const) {
    if (u < at) continue;
    const x = left + width * at;
    g.strokeStyle = gray(1, 0.7);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, bottom);
    g.lineTo(x, y(1) - 4);
    g.stroke();
    g.fillText(name, x + 8, bottom - 10);
  }
}

function draw(t: number) {
  const u = t ? (t / LOOP_MS) % 1 : STILL_AT;
  const walked = smooth(0.04, MET, u);
  const joined = smooth(0.4, 0.47, u);
  g.clearRect(0, 0, w, h);
  g.font = LABEL_FONT;
  g.globalAlpha = smooth(0, 0.03, u) * (1 - smooth(0.95, 1, u));

  const middles = [w * (0.17 + 0.26 * walked), w * (0.83 - 0.26 * walked)];
  const half = w * 0.125;
  drawServer(middles[0] - half, middles[0] + half, "Server 1", 1 - joined);
  drawServer(middles[1] - half, middles[1] + half, "Server 2", 1 - joined);
  drawServer(middles[0] - half, middles[1] + half, "Server 1", joined);

  const count = joined < 0.5 ? "2 servers" : "1 server";
  if (servers.textContent !== count) servers.textContent = count;

  g.fillStyle = "#fff";
  crowds.forEach((crowd, i) => {
    for (const p of crowd) {
      const x = middles[i] + p.x * w + Math.sin(t * 0.0012 + p.phase) * 3;
      const y = h * 0.34 + p.y * h + Math.cos(t * 0.0014 + p.phase) * 3;
      g.beginPath();
      g.arc(x, y, 5, 0, TAU);
      g.fill();
    }
  });
  drawChance(u);
  g.globalAlpha = 1;
}

let last = 0;
onResize(() => {
  ({ painter: g, width: w, height: h } = fit(canvas));
  draw(last);
});
whileVisible(canvas, (_, t) => draw((last = t)));
