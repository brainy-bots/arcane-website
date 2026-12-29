/**
 * Two pictures of the same world, cut by one diagonal line that can be dragged
 * or moved with the arrow keys. The markup is Split.astro.
 */
import { fit, onResize, still, whileVisible } from "../motion/canvas";
import { isFrozen, onPause } from "../motion/pause";
import { clamp } from "../motion/math";
import type { CreateScene, Stage } from "./scene";

const SLOPE = 0.432; // the angle of the logo; also --slope in global.css
const MIN = 0.04;
const MAX = 0.96;
const FADE_MS = 260; // also in global.css
const SLOW_MS = 28; // between two pictures, on average
const PATIENCE = 90; // pictures

interface Crowd {
  players: number;
  servers: number;
}

interface Options extends Crowd {
  /** The line comes in from the left when the page opens. */
  entrance?: boolean;
  /** Text over the picture, so that the scene can keep its place free. */
  texts?: Iterable<Element>;
  /** The scene lowers its own quality on slow computers. */
  ownPace?: boolean;
  /** The line has moved. */
  onLine?(stage: Stage): void;
}

export function mountSplit(root: HTMLElement, create: CreateScene, options: Options) {
  const part = <E extends HTMLElement>(name: string) => root.querySelector<E>(`[data-split="${name}"]`)!;
  const canvases = [part<HTMLCanvasElement>("day"), part<HTMLCanvasElement>("night")];
  const grip = part("grip");

  let line = Number(grip.getAttribute("aria-valuenow")) / 100; // where it is, as a part of the width
  let target = line; // where it is going
  let dragging = false;
  let time = 0;
  let sharpest = 2;

  const stage = {} as Stage;
  stage.edge = (y) => line * stage.width + (y - stage.height / 2) * SLOPE;

  function measure() {
    const [day, night] = canvases.map((canvas) => fit(canvas, sharpest));
    stage.day = day.painter;
    stage.night = night.painter;
    stage.width = day.width;
    stage.height = day.height;
    stage.ratio = day.ratio;
    stage.narrow = day.width <= 860;
    measureText();
  }

  function measureText() {
    const box = root.getBoundingClientRect();
    const texts = [...(options.texts ?? [])].map((e) => e.getBoundingClientRect());
    stage.text = {
      right: Math.max(0, ...texts.map((t) => t.right - box.left + 26)),
      bottom: Math.max(0, ...texts.map((t) => t.bottom - box.top + 26)),
    };
  }

  function placeLine() {
    root.style.setProperty("--line", String(line));
    grip.setAttribute("aria-valuenow", String(Math.round(line * 100)));
    options.onLine?.(stage);
  }

  if (options.entrance && !still) line = 0.02;
  measure();
  placeLine();
  document.fonts.addEventListener("loadingdone", measureText); // the text may take other room now
  let scene = start(create, options);

  function start(createScene: CreateScene, { players, servers }: Crowd) {
    const next = createScene(stage);
    next.populate(players, servers);
    next.resize();
    if (isFrozen()) next.step(0);
    return next;
  }

  function redraw() {
    if (isFrozen()) line = target;
    placeLine();
    scene.draw(time);
  }

  function moveTo(to: number, max = MAX) {
    target = clamp(to, MIN, max);
    if (isFrozen()) redraw(); // otherwise the next frames take it there
  }

  for (const handle of [part("cut"), grip]) {
    handle.addEventListener("pointerdown", (e) => {
      dragging = true;
      e.preventDefault();
      grip.focus({ preventScroll: true });
    });
  }
  addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const box = root.getBoundingClientRect();
    moveTo((e.clientX - box.left - (e.clientY - box.top - stage.height / 2) * SLOPE) / stage.width);
  });
  // A finger that moves up or down scrolls the page; the browser then sends pointercancel.
  for (const end of ["pointerup", "pointercancel"]) addEventListener(end, () => (dragging = false));

  grip.addEventListener("keydown", (e) => {
    const to = {
      ArrowLeft: target - 0.05,
      ArrowDown: target - 0.05,
      ArrowRight: target + 0.05,
      ArrowUp: target + 0.05,
      Home: MIN,
      End: MAX,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    moveTo(to);
  });

  onResize(() => {
    // Phones change the height a little when the address bar hides.
    const { clientWidth, clientHeight } = canvases[0];
    if (clientWidth === stage.width && Math.abs(clientHeight - stage.height) <= 90) return;
    measure();
    scene.resize();
    redraw();
  });

  let slow = 0;
  let count = 0;
  let last = 0;
  /** Once, if the pictures come too slowly for a while: fewer pixels. */
  function watch() {
    const now = performance.now();
    const took = now - last;
    last = now;
    if (took > 1500) return; // it was paused or out of view
    slow = slow * 0.96 + Math.min(took, 150) * 0.04;
    if (++count < PATIENCE || slow < SLOW_MS) return;
    sharpest = 1;
    measure();
    scene.resize();
  }

  onPause(redraw);
  redraw();
  root.classList.add("is-ready");
  whileVisible(root, (steps, now) => {
    if (!steps) return;
    time = now;
    if (!options.ownPace && stage.ratio > 1) watch();
    const from = line;
    for (let i = 0; i < steps; i++) {
      if (Math.abs(target - line) > 0.0005) line += (target - line) * (dragging ? 0.5 : 0.13);
      scene.step(time);
    }
    if (line !== from) placeLine();
    scene.draw(time);
  });

  return {
    stage,
    /** Another scene in the same frame, with a short fade. */
    async show(other: CreateScene, crowd: Crowd) {
      root.classList.remove("is-ready");
      if (!still) await new Promise((done) => setTimeout(done, FADE_MS));
      scene = start(other, crowd);
      redraw();
      root.classList.add("is-ready");
    },
    populate({ players, servers }: Crowd) {
      scene.populate(players, servers);
      redraw();
    },
    moveTo,
    /** Move relative to where the line is going. */
    moveBy: (part: number, max: number) => moveTo(target + part, max),
    isDragging: () => dragging,
  };
}
