import { LABEL_FONT, gray, type Painter } from "../motion/canvas";

/** A round white picture that fades out. Stops are [radius 0..1, opacity]. */
export function glow(size: number, stops: [number, number][]) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  const r = size / 2;
  const fill = g.createRadialGradient(r, r, 0, r, r, r);
  for (const [at, alpha] of stops) fill.addColorStop(at, gray(1, alpha));
  g.fillStyle = fill;
  g.fillRect(0, 0, size, size);
  return canvas;
}

export const serverLabel = (server: number, players: number) => `Server ${server}: ${players} players`;

export function labelWidth(g: Painter, text: string) {
  g.font = LABEL_FONT;
  return g.measureText(text).width + 18;
}

/** White text in a black box, centred on x and y. */
export function drawLabel(g: Painter, text: string, x: number, y: number, width: number) {
  g.font = LABEL_FONT;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#000";
  g.beginPath();
  g.roundRect(x - width / 2, y - 13, width, 26, 4);
  g.fill();
  g.fillStyle = "#fff";
  g.fillText(text, x, y + 1);
}
