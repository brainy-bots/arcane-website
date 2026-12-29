import { clamp } from "./math";
import { isFrozen, onPause, still } from "./pause";

export { still };

export type Painter = CanvasRenderingContext2D;

export const LABEL_FONT = '600 14px Archivo, Bahnschrift, "Segoe UI", sans-serif';

export const gray = (v: number, alpha = 1) => {
  const c = Math.round(clamp(v) * 255);
  return `rgba(${c},${c},${c},${alpha})`;
};

const MOST_PIXELS = 5.5e6; // a large 4K screen would otherwise need three times as many

/** Match the canvas to its size on the page, sharp on dense screens up to `sharpest`, in CSS pixels. */
export function fit(canvas: HTMLCanvasElement, sharpest = 2) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = Math.min(devicePixelRatio || 1, sharpest, Math.max(1, Math.sqrt(MOST_PIXELS / (width * height || 1))));
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const painter = canvas.getContext("2d")!;
  painter.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { painter, width, height, ratio };
}

/** Start a new path with a closed shape. */
export function trace(g: Painter, points: readonly (readonly [number, number])[]) {
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.closePath();
}

const STEP_MS = 1000 / 60;

/**
 * Call `frame` while the element is on screen and the tab is visible.
 * `steps` says how many sixtieths of a second to advance, so the speed is the
 * same on every screen. With reduced motion, or while paused, there is a single
 * call with 0 steps each time the element comes into view. `always` ignores the
 * pause button, for movement that the visitor starts.
 */
export function whileVisible(element: Element, frame: (steps: number, time: number) => void, always = false) {
  let visible = false;
  let request = 0;
  let before = 0;
  let owed = 0;
  let time = 0;

  const loop = (now: number) => {
    request = requestAnimationFrame(loop);
    owed += before ? now - before : STEP_MS;
    before = now;
    // A little slack: a 60 Hz screen must not skip frames by rounding.
    const steps = Math.floor((owed + 1) / STEP_MS);
    if (!steps) return;
    owed = Math.max(0, owed - steps * STEP_MS);
    const taken = Math.min(steps, 3); // after a hiccup, don't rush to catch up
    time += taken * STEP_MS;
    frame(taken, time);
  };

  const update = () => {
    const shown = visible && !document.hidden;
    const run = shown && !(always ? still : isFrozen());
    if (shown && !run) frame(0, time);
    if (run && !request) {
      before = owed = 0;
      request = requestAnimationFrame(loop);
    } else if (!run) {
      cancelAnimationFrame(request);
      request = 0;
    }
  };

  new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    update();
  }).observe(element);
  document.addEventListener("visibilitychange", update);
  onPause(update);
}

/** Call `resized` once the window has kept its size for a moment. */
export function onResize(resized: () => void) {
  let timer = 0;
  addEventListener("resize", () => {
    clearTimeout(timer);
    timer = window.setTimeout(resized, 150);
  });
}
