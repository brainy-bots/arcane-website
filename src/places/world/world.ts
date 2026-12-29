/**
 * One renderer for every place. On the white side a place is a drawing with the
 * players as dots, joined to their servers; on the black side it is the place
 * itself with people in it. The land is painted once, only what moves is redrawn.
 */
import { gray } from "../../motion/canvas";
import { TAU, seeded } from "../../motion/math";
import type { CreateScene } from "../../split/scene";
import { makeCamera, type Camera } from "./camera";
import { makeCrowd } from "./crowd";
import { paintLand } from "./land";
import { moods, type Mood, type MoodName } from "./moods";
import { makeNoise } from "./noise";
import type { MakePlace } from "./types";

const FLAKES = 130;

/** Everything that is decided by chance, always the same for the same seed. */
export function settle(make: MakePlace, seed: number, mood?: MoodName) {
  const noise = makeNoise(seed);
  const random = seeded(seed);
  const place = make(noise, random);
  const name = mood ?? place.moods[Math.floor(random() * place.moods.length)];
  return { noise, random, place, mood: name };
}

/** `mood` is only for the first visit and for looking at one on purpose. */
export const createWorld = (make: MakePlace, seed: number, mood?: MoodName): CreateScene => (stage) => {
  const { noise, random, place, mood: name } = settle(make, seed, mood);
  const now: Mood = moods[name];
  const crowd = makeCrowd(stage, place);
  const flakes = now.snow ? Array.from({ length: FLAKES }, () => ({ x: random(), y: random(), r: 0.7 + random() * 1.8 })) : [];

  let camera: Camera;
  let dayPicture: HTMLCanvasElement;
  let nightPicture: HTMLCanvasElement;

  return {
    populate: crowd.populate,

    resize() {
      const { focus } = place.view;
      camera = makeCamera(stage, place.view, (place.floor ?? place.ground)(focus.x, focus.z));
      const world = { stage, place, mood: now, camera, noise, seed };
      crowd.forgetOutlines();
      dayPicture = paintLand(world, true);
      nightPicture = paintLand(world, false);
    },

    step(t) {
      crowd.step(t);
      place.moving?.step(crowd.people);
      for (const f of flakes) {
        f.y = (f.y + 0.0006 + f.r * 0.0005) % 1;
        f.x = (f.x + 1.0003 + Math.sin(t * 0.0007 + f.r * 9) * 0.0004) % 1;
      }
    },

    draw(t) {
      const { day, night, width, height } = stage;
      day.drawImage(dayPicture, 0, 0, width, height);
      night.drawImage(nightPicture, 0, 0, width, height);
      const drawLabels = crowd.draw(day, night, camera.project, t);
      place.moving?.draw(day, night, camera.project);
      drawLabels();
      if (!flakes.length) return;
      night.fillStyle = gray(1, 0.75);
      night.beginPath();
      for (const { x, y, r } of flakes) {
        night.moveTo(x * width + r, y * height);
        night.arc(x * width, y * height, r, 0, TAU);
      }
      night.fill();
    },
  };
};
