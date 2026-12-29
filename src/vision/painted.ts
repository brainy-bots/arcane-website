/**
 * The same place with light, wind and weather, drawn by the graphics card.
 * What stands still is worked out once (bake.ts). Every picture then lights it
 * again and adds what moves (scene.ts), and finish.ts makes the final colours.
 */
import { seeded } from "../motion/math";
import type { World } from "../places/world/land";
import type { Point3 } from "../places/world/types";
import { cloudNoise } from "./cloud-noise";
import { paintSheet, SHEET, STEPS, TALL } from "./figures";
import { allReady, compile, makeBuffer, program, show, target, type GL, type Owned, type Program, type Target } from "./gl";
import { buildShapes, cross, dot, LAYOUT, unit } from "./mesh";
import { BAKE_FRAGMENT, BAKE_VERTEX, CORNERS_FRAGMENT, SHADOW_FRAGMENT, SHADOW_VERTEX } from "./shaders/bake";
import { FULL } from "./shaders/common";
import { DOWN_FRAGMENT, FINISH_FRAGMENT, PAPER_FRAGMENT, SHAFTS_FRAGMENT, UP_FRAGMENT } from "./shaders/finish";
import { CLOUDS_FRAGMENT, LAND_FRAGMENT, MOVING_FRAGMENT, MOVING_VERTEX, PEOPLE_FRAGMENT, PEOPLE_VERTEX, SPRITE_FRAGMENT, SPRITE_VERTEX } from "./shaders/scene";
import type { Style } from "./styles";
import type { Tree } from "./trees";

/** x, y, z and how strong. */
export type Light = [number, number, number, number];
/** Where sun or moon is on the screen. */
export interface Disc {
  x: number;
  y: number;
  r: number;
}
export interface Figure {
  x: number;
  y: number;
  z: number;
  kind: number;
  /** A column of the sheet. */
  step: number;
  facing: number;
}

const SHADOW_SIZE = 2048;
const KEY = unit([0.832, 0.52, -0.19]); // also in shaders/common.ts
/** Less and less work, if a computer cannot keep up: sharpness and grass. */
const LEVELS = [[1, 1], [0.8, 0.75], [0.64, 0.5], [0.5, 0.3], [0.4, 0.15]];
const SLOW_MS = 23;
const CLOUDS_EVERY = 3;

/** The view from the light, as a matrix by columns. */
function lightView(middle: readonly number[], half: number) {
  const right = unit(cross([0, 1, 0], KEY));
  const up = cross(KEY, right);
  const rows = [right.map((v) => v / half), up.map((v) => v / half), KEY.map((v) => -v / 160)];
  return new Float32Array([
    ...[0, 1, 2].flatMap((c) => [rows[0][c], rows[1][c], rows[2][c], 0]),
    ...rows.map((r) => -dot(r, middle)), 1,
  ]);
}

const SOURCES = {
  shadow: [SHADOW_VERTEX, SHADOW_FRAGMENT],
  bake: [BAKE_VERTEX, BAKE_FRAGMENT],
  corners: [FULL, CORNERS_FRAGMENT],
  clouds: [FULL, CLOUDS_FRAGMENT],
  land: [FULL, LAND_FRAGMENT],
  moving: [MOVING_VERTEX, MOVING_FRAGMENT],
  people: [PEOPLE_VERTEX, PEOPLE_FRAGMENT],
  sprites: [SPRITE_VERTEX, SPRITE_FRAGMENT],
  down: [FULL, DOWN_FRAGMENT],
  up: [FULL, UP_FRAGMENT],
  shafts: [FULL, SHAFTS_FRAGMENT],
  finish: [FULL, FINISH_FRAGMENT],
  paper: [FULL, PAPER_FRAGMENT],
} as const;
type Name = keyof typeof SOURCES;

export interface Card {
  canvas: HTMLCanvasElement;
  gl: GL;
  programs: Record<Name, Program>;
  noise: WebGLTexture;
}

/** The graphics card with all programs, kept for every castle. Undefined without WebGL 2 or without a real card. */
export async function openCard(): Promise<Card | undefined> {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {
    antialias: false, alpha: false, depth: false, preserveDrawingBuffer: true,
    failIfMajorPerformanceCaveat: true, // no graphics card: every picture would take seconds
  }) as GL | null;
  if (!gl) return undefined;
  try {
    const names = Object.keys(SOURCES) as Name[];
    const made = names.map((name) => compile(gl, ...SOURCES[name]));
    while (!allReady(gl, made)) await new Promise((next) => setTimeout(next, 40));
    const programs = Object.fromEntries(names.map((name, i) => [name, program(gl, made[i])])) as Card["programs"];
    return { canvas, gl, programs, noise: cloudNoise(gl) };
  } catch (error) {
    console.warn(error); // the simple picture has to do
    return undefined;
  }
}

export type Painted = ReturnType<typeof createPainted>;

/** `fires` are the camps first, then what burns at the gate. */
export function createPainted({ canvas, gl, programs, noise }: Card, world: World, trees: Tree[], camps: Point3[], fires: Light[], skyFor: (style: Style) => Disc) {
  const { stage, camera, seed } = world;
  const { width, height, narrow } = stage;
  const owned: Owned = [];
  const deep = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
  const LIGHTS = deep ? gl.RGBA16F : gl.RGBA8; // without it, bright parts are cut off
  const best = Math.min(Math.max(1.5, stage.ratio), Math.sqrt((narrow ? 0.8e6 : 1.9e6) / (width * height)));

  const shapes = buildShapes(world, trees, camps);
  const list = (shape: { data: Float32Array; index: Uint32Array }) => {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    makeBuffer(gl, owned, LAYOUT)(shape.data);
    const corners = gl.createBuffer();
    owned.push(() => gl.deleteBuffer(corners), () => gl.deleteVertexArray(array));
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, corners);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, shape.index, gl.STATIC_DRAW);
    return (count = shape.index.length) => {
      gl.bindVertexArray(array);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    };
  };
  const drawStill = list(shapes.still);
  const drawMoving = list(shapes.moving);
  const grass = shapes.moving.index.length - shapes.beforeGrass;

  /** Small rectangles, all drawn with one call. */
  const copies = (layout: number[]) => {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    owned.push(() => gl.deleteVertexArray(array));
    const fill = makeBuffer(gl, owned, layout, { each: 1 });
    const size = layout.reduce((a, b) => a + b, 0);
    return (data: number[]) => {
      if (!data.length) return;
      gl.bindVertexArray(array);
      fill(new Float32Array(data), gl.STREAM_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, data.length / size);
    };
  };
  const drawPeople = copies([4, 4, 4]);
  const drawSprites = copies([3, 3, 3, 4]);
  const empty = gl.createVertexArray();
  const drawFull = () => {
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const lamps = new Float32Array(40);
  fires.flat().forEach((v, i) => (lamps[i] = v));

  let style: Style;
  let disc: Disc;
  let level = 0;
  let scale = 1;
  let time = 0;
  const flicker = [1, 1, 1];
  const use = (name: Name) => {
    const p = programs[name].use();
    const { lens } = camera;
    p.num("size", width, height).num("scale", scale).num("time", time).int("look", style.look);
    p.num("lens", lens.left, lens.top, lens.zoom, lens.y).num("turn", lens.cos, lens.sin, lens.z, 0);
    p.num("disc", disc.x, disc.y, disc.r, 0).num("flicker", flicker[0], flicker[1], flicker[2]);
    p.list("fires", lamps).int("fireCount", fires.length).matrix("sun", sun);
    return p;
  };

  // From the light, to know what lies in shadow. This never changes.
  const sun = lightView([0, 6, 42], 66);
  const shade = gl.createTexture();
  owned.push(() => gl.deleteTexture(shade), () => sheet && gl.deleteTexture(sheet));
  gl.bindTexture(gl.TEXTURE_2D, shade);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);

  function castShadows() {
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    use("shadow");
    drawStill();
    drawMoving(shapes.beforeGrass);
    gl.deleteFramebuffer(frame);
  }

  let baked: Target;
  let corners: Target;
  let scene: Target;
  let shafts: Target;
  let glows: Target[] = [];
  let clouds: Target[] = [];
  const all = () => [baked, corners, scene, shafts, ...glows, ...clouds].filter(Boolean);
  let sheet: WebGLTexture | undefined;
  let figures = "";
  let turn = 0; // counts the pictures

  /** Everything that depends on the size or the style. */
  function prepare() {
    for (const t of all()) t.free();
    scale = best * LEVELS[level][0];
    const w = (canvas.width = Math.round(width * scale));
    const h = (canvas.height = Math.round(height * scale));
    scale = w / width;
    const { RGBA8 } = gl;
    baked = target(gl, w, h, [RGBA8, RGBA8, RGBA8, RGBA8], { depth: true, sharp: true });
    corners = target(gl, w, h, [RGBA8]);
    scene = target(gl, w, h, [LIGHTS], { depth: true });
    glows = [2, 4, 8, 16, 32].map((k) => target(gl, Math.ceil(w / k), Math.ceil(h / k), [LIGHTS]));
    shafts = target(gl, glows[1].width, glows[1].height, [RGBA8]);
    const small = narrow ? 240 : 480;
    clouds = [0, 1].map(() => target(gl, small, Math.round((small * height) / width), [LIGHTS]));

    if (figures !== style.figures) {
      figures = style.figures;
      sheet ??= gl.createTexture();
      show(gl, 0, sheet);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paintSheet(style.figures));
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    }

    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);
    baked.bind();
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    show(gl, 0, shade);
    use("bake").int("shade", 0).num("door", ...shapes.door, 0);
    drawStill();
    gl.disable(gl.DEPTH_TEST);
    corners.bind();
    show(gl, 0, baked.textures[1]);
    show(gl, 1, baked.textures[3]);
    use("corners").int("form", 0).int("place", 1);
    drawFull();
    for (let i = 0; i < 10; i++) drawClouds(i / (i + 1));
  }

  function drawClouds(keep: number) {
    clouds.reverse();
    const [now, before] = clouds;
    now.bind();
    show(gl, 0, before.textures[0]);
    show(gl, 1, noise, gl.TEXTURE_3D);
    use("clouds").int("before", 0).int("cloudy", 1).num("keep", keep).num("turnNumber", turn++ % 64).num("full", now.width, now.height);
    drawFull();
  }

  // Smoke and sparks: always the same few, each at another age.
  const random = seeded(seed + 5);
  const puffs = camps.flatMap((camp, i) => Array.from({ length: narrow ? 6 : 11 }, () => ({ camp, i, at: random(), seed: random() * 9, pace: 0.085 + random() * 0.03 })));
  const sparks = camps.flatMap((camp) => Array.from({ length: narrow ? 5 : 12 }, () => ({ camp, at: random(), seed: random() * 9, pace: 0.3 + random() * 0.4 })));

  function addFires(out: number[]) {
    for (const { camp: [x, y, z], at, seed: s, pace } of puffs) {
      const u = (at + time * pace) % 1;
      const r = 0.45 + u * 2.6;
      const alpha = Math.min(1, u * 7) * (1 - u) ** 1.5 * (style.look ? 0.4 : 0.34);
      out.push(x + u * u * 9 + Math.sin(s * 7 + u * 5) * 0.4 * u, y + 1.9 + u * 8.5, z + u * u * 2, r, 0, 0, 0, r, 0, 1, s, u, alpha);
    }
    fires.forEach(([x, y, z], i) => {
      if (i === fires.length - 1) return; // the open gate has no flame
      const s = i < camps.length ? 1 : 0.42;
      const beat = flicker[i >= camps.length ? 2 : i % 2];
      out.push(x, y - (s === 1 ? 1.4 : 0) + 1.3 * s, z - 0.05, 0.9 * s, 0, 0, 0, 1.35 * s * (0.85 + beat * 0.15), 0, 0, i * 1.7, 0, 0.8);
    });
    if (style.look) return;
    for (const { camp: [x, y, z], at, seed: s, pace } of sparks) {
      const u = (at + time * pace) % 1;
      const r = 0.075 * (1 - u * 0.6);
      out.push(x + Math.sin(s * 9 + u * 7) * 0.5 * (0.4 + u) + u * u * 3.5, y + 0.8 + u * 6, z + Math.cos(s * 5) * 0.4, r, 0, 0, 0, r, 0, 2, s, u, (1 - u) * 1.2);
    }
  }

  /** What the fires do to a person: from where, and how strong. */
  function warmth({ x, y, z }: Figure) {
    const sum = [0, 0, 0];
    let power = 0;
    fires.forEach(([fx, fy, fz, p], i) => {
      const to = [fx - x, fy - y - 1.4, fz - z];
      const d2 = dot(to, to);
      const v = ((p * flicker[i >= camps.length ? 2 : i % 2]) / (1 + d2 * 0.055)) * Math.exp(-d2 * 0.0035);
      power += v;
      unit(to).forEach((t, k) => (sum[k] += t * v));
    });
    return { way: unit(sum), power };
  }

  let slow = 0;
  let last = 0;
  /** Step down if the pictures come too slowly for a while. */
  function watch() {
    const now = performance.now();
    const took = now - last;
    last = now;
    if (took > 1500) return; // it was paused or out of view
    slow = slow * 0.96 + Math.min(took, 150) * 0.04;
    if (turn < (slow > 45 ? 20 : 80) || slow < SLOW_MS || level === LEVELS.length - 1) return;
    level++;
    slow = 0;
    turn = 0;
    prepare();
  }

  function draw(t: number, people: Figure[], from: number) {
    time = t / 1000;
    if (!style.rate) watch();
    flicker[0] = 1 + Math.sin(time * 11) * 0.07 + Math.sin(time * 17.3 + 1) * 0.06 + Math.sin(time * 5.1) * 0.06;
    flicker[1] = 1 + Math.sin(time * 9.4 + 2) * 0.07 + Math.sin(time * 19.1) * 0.06 + Math.sin(time * 4.3 + 4) * 0.06;
    flicker[2] = 1 + Math.sin(time * 13.7 + 5) * 0.05 + Math.sin(time * 6.2) * 0.04;
    const g = gl;
    g.disable(g.BLEND);
    g.disable(g.DEPTH_TEST);
    g.disable(g.SCISSOR_TEST);
    if (style.rate || turn % CLOUDS_EVERY === 0) drawClouds(style.rate ? 0.8 : 0.9);
    else turn++;

    // Only what is right of the line.
    const x0 = Math.max(0, Math.floor((from - 24) * scale));
    g.enable(g.SCISSOR_TEST);
    g.scissor(x0, 0, canvas.width, canvas.height);
    scene.bind();
    [...baked.textures, corners.textures[0], clouds[0].textures[0]].forEach((texture, i) => show(g, i, texture));
    show(g, 6, noise, g.TEXTURE_3D);
    show(g, 7, shade);
    show(g, 8, sheet!);
    g.enable(g.DEPTH_TEST);
    g.depthMask(true);
    g.depthFunc(g.ALWAYS);
    use("land").int("material", 0).int("form", 1).int("warm", 2).int("place", 3).int("corners", 4).int("clouds", 5).int("cloudy", 6);
    drawFull();
    g.depthFunc(g.LEQUAL);
    use("moving").int("cloudy", 6).int("shade", 7);
    drawMoving(shapes.beforeGrass + Math.floor((grass * LEVELS[level][1] * (style.look === 1 ? 0.07 : 1)) / 3) * 3);

    const shadows: number[] = [];
    const standing: number[] = [];
    for (const p of people) {
      const { way, power } = warmth(p);
      standing.push(p.x, p.y, p.z, TALL, p.step, p.kind, p.facing, 0, way[0], way[1], way[2], power);
      if (style.look === 1) continue;
      // Away from the fire, and a dark spot under the feet.
      const long = style.look ? 0 : Math.min(1, power * 1.1);
      const [dx, dz] = long > 0.15 ? unit([way[0], way[2]]) : [KEY[0], KEY[2]];
      const l = 1.25;
      shadows.push(p.x - dx * l, p.y + 0.07, p.z - dz * l, dx * 1.5, 0, dz * 1.5, -dz * 0.42, 0, dx * 0.42, 3, 0, 0, 0.3 + long * 0.35);
      shadows.push(p.x, p.y + 0.06, p.z, 0.75, 0, 0, 0, 0, 0.45, 3, 0, 0, 0.5);
    }
    g.enable(g.BLEND);
    g.blendFuncSeparate(g.ONE, g.ONE_MINUS_SRC_ALPHA, g.ZERO, g.ONE_MINUS_SRC_ALPHA);
    g.depthMask(false);
    use("sprites").int("cloudy", 6);
    drawSprites(shadows);
    g.disable(g.BLEND);
    g.depthMask(true);
    use("people").int("cloudy", 6).int("shade", 7).int("figures", 8).num("sheet", SHEET.columns, SHEET.rows);
    drawPeople(standing);
    g.enable(g.BLEND);
    g.depthMask(false);
    const sprites: number[] = [];
    addFires(sprites);
    use("sprites").int("cloudy", 6);
    drawSprites(sprites);
    g.depthMask(true);
    g.disable(g.BLEND);
    g.disable(g.DEPTH_TEST);

    const onto = (to: Target | null) => {
      if (to) return to.bind();
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      g.viewport(0, 0, canvas.width, canvas.height);
    };
    if (style.look) {
      onto(null);
      show(g, 0, scene.textures[0]);
      show(g, 1, baked.textures[1]);
      show(g, 2, baked.textures[3]);
      use("paper").int("scene", 0).int("form", 1).int("place", 2);
      drawFull();
      return canvas;
    }
    g.disable(g.SCISSOR_TEST);
    let before = scene;
    glows.forEach((to, i) => {
      onto(to);
      show(g, 0, before.textures[0]);
      use("down").int("from", 0).int("first", i ? 0 : 1);
      drawFull();
      before = to;
    });
    onto(shafts);
    show(g, 0, glows[2].textures[0]);
    use("shafts").int("from", 0).num("to", shafts.width, shafts.height);
    drawFull();
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE);
    for (let i = glows.length - 1; i > 0; i--) {
      onto(glows[i - 1]);
      show(g, 0, glows[i].textures[0]);
      use("up").int("from", 0).num("to", glows[i - 1].width, glows[i - 1].height);
      drawFull();
    }
    g.disable(g.BLEND);
    g.enable(g.SCISSOR_TEST);
    onto(null);
    show(g, 0, scene.textures[0]);
    show(g, 1, glows[0].textures[0]);
    show(g, 2, shafts.textures[0]);
    use("finish").int("scene", 0).int("glow", 1).int("shafts", 2);
    drawFull();
    return canvas;
  }

  return {
    canvas,
    draw,
    wear(next: Style) {
      const first = !style;
      style = next;
      disc = skyFor(style);
      if (first) castShadows();
      prepare();
    },
    lost: () => gl.isContextLost(),
    /** Give the memory back. */
    free() {
      for (const t of all()) t.free();
      for (const release of owned) release();
    },
    /** For looking at the speed. */
    level: () => level,
  };
}

/** Which picture of the sheet somebody shows now. */
export const stepAt = (walked: number) => Math.floor((((walked / 2.6) % 1) + 1) % 1 * STEPS);
