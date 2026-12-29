/** The places the page can open with. A new one is one file and one line here. */
import castle from "./castle";
import desert from "./desert";
import harbour from "./harbour";
import pass from "./pass";
import type { CreateScene } from "../split/scene";
import { moods, type MoodName } from "./world/moods";
import { createWorld } from "./world/world";

const places = { castle, harbour, pass, desert };
type Name = keyof typeof places;

const names = Object.keys(places) as Name[];
const moodNames = Object.keys(moods) as MoodName[];
const KEY = "arcano-visuri.place"; // only the last place, only in the visitor's own browser

let last: Name | undefined;

/** What the hero shows now, for the other picture of the same world. */
export const shown: { name?: Name; seed: number; mood?: MoodName } = { seed: 1 };

const another = () => {
  const others = names.filter((name) => name !== last);
  return others[Math.floor(Math.random() * others.length)];
};

/** The castle on the first visit, another place each time after that. */
function choose(): { name: Name; first: boolean } {
  if (last) return { name: another(), first: false };
  try {
    const before = localStorage.getItem(KEY);
    if (!before) return { name: "castle", first: true };
    last = names.find((name) => name === before);
  } catch {
    // No storage: any place.
  }
  return { name: another(), first: false };
}

export function nextPlace(): { create: CreateScene; players: number } {
  // To look at one on purpose: ?place=harbour or ?place=pass&mood=fog
  const wanted = last ? undefined : new URLSearchParams(location.search);
  const asked = names.find((name) => name === wanted?.get("place"));
  const { name, first } = asked ? { name: asked, first: false } : choose();
  last = name;
  try {
    localStorage.setItem(KEY, name);
  } catch {
    // Then the next visit cannot know. It may show the same place again.
  }
  const mood = asked ? moodNames.find((m) => m === wanted?.get("mood")) : first ? "night" : undefined;
  const seed = 1 + Math.floor(Math.random() * 9999);
  Object.assign(shown, { name, seed, mood });
  return { create: createWorld(places[name], seed, mood), players: first ? 240 : 140 + 10 * Math.floor(Math.random() * 23) };
}
