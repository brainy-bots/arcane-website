/** Time of day and weather. Only the black side shows them. */
export interface Mood {
  /** Tone of the sky at the top and at the horizon. */
  top: number;
  horizon: number;
  stars: boolean;
  /** Sun or moon: size, height above the horizon as a part of the picture, and its shine. */
  disc?: { size: number; up: number; shine: number };
  /** Tone that far land fades into, and how much of it. */
  haze: number;
  fade: number;
  /** Extra mist over the middle of the picture. */
  mist: number;
  /** How bright everything on the ground is. */
  light: number;
  snow?: boolean;
}

export const moods = {
  night: { top: 0, horizon: 0.23, stars: true, disc: { size: 0.085, up: 0.24, shine: 0.55 }, haze: 0.19, fade: 0.7, mist: 0.09, light: 1 },
  dawn: { top: 0.05, horizon: 0.62, stars: false, disc: { size: 0.13, up: 0.09, shine: 0.75 }, haze: 0.42, fade: 0.8, mist: 0.12, light: 1.12 },
  fog: { top: 0.13, horizon: 0.36, stars: false, haze: 0.36, fade: 1, mist: 0.3, light: 0.95 },
  snow: { top: 0.05, horizon: 0.27, stars: false, haze: 0.3, fade: 0.8, mist: 0.12, light: 1.1, snow: true },
} satisfies Record<string, Mood>;

export type MoodName = keyof typeof moods;
