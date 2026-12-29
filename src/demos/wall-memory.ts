/**
 * Remembers the broken wall in the visitor's own browser. Nothing is sent anywhere.
 * Without storage, or with damaged data, the wall simply starts whole.
 */
const KEY = "arcano-visuri.wall";
const VERSION = 1;

/** Where a fallen stone lies: its number, x and y as parts of the picture, and its angle. */
export type Fallen = [stone: number, x: number, y: number, angle: number];

const isFallen = (value: unknown, stones: number): value is Fallen =>
  Array.isArray(value) &&
  value.length === 4 &&
  value.every(Number.isFinite) &&
  Number.isInteger(value[0]) &&
  value[0] >= 0 &&
  value[0] < stones;

export function load(stones: number): Fallen[] {
  try {
    const { version, fallen } = JSON.parse(localStorage.getItem(KEY)!);
    const valid =
      version === VERSION &&
      Array.isArray(fallen) &&
      fallen.every((f) => isFallen(f, stones)) &&
      new Set(fallen.map(([stone]) => stone)).size === fallen.length;
    return valid ? fallen : [];
  } catch {
    return [];
  }
}

/** An empty list forgets the wall. Returns whether it worked. */
export function save(fallen: Fallen[]) {
  try {
    if (fallen.length) localStorage.setItem(KEY, JSON.stringify({ version: VERSION, fallen }));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}
