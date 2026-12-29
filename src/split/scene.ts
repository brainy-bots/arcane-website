import type { Painter } from "../motion/canvas";

/**
 * A scene paints the same moment twice: sharp on the white side, soft on the
 * black side. Everything else (the diagonal line, dragging, timing, pausing)
 * belongs to split.ts. Each scene is a file in src/scenes.
 */
export interface Stage {
  /** The white side and the black side. 1 unit is 1 CSS pixel. */
  day: Painter;
  night: Painter;
  width: number;
  height: number;
  /** Device pixels per CSS pixel, for off-screen pictures. */
  ratio: number;
  /** True on phones and small tablets. */
  narrow: boolean;
  /** The corner at the top left that the page's text needs. Empty without text. */
  text: { right: number; bottom: number };
  /** Where the diagonal line is at height y. Left of it is the white side. */
  edge(y: number): number;
}

export interface Scene {
  /** Show this many players, shared between this many servers. Called first. */
  populate(players: number, servers: number): void;
  /** The stage has a new size. Called once before the first step. */
  resize(): void;
  /** Advance by 1/60 of a second. */
  step(time: number): void;
  /** Paint both sides. */
  draw(time: number): void;
}

export type CreateScene = (stage: Stage) => Scene;
