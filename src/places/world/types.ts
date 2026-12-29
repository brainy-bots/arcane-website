import type { Painter } from "../../motion/canvas";
import type { MoodName } from "./moods";

export type Point = [number, number];
/** x to the side, y up, z away from the viewer. */
export type Point3 = [number, number, number];
export interface Spot2 {
  x: number;
  z: number;
}

/** Somewhere people gather. They spread out this far to the side and in depth. */
export interface Spot extends Spot2 {
  rx: number;
  rz: number;
  /** How many go here at the start, compared to the other spots. */
  weight: number;
}

/** Draws in three dimensions, as a line drawing or as the place itself. */
export interface Pen {
  g: Painter;
  drawing: boolean;
  /** From the land to the screen: x, y and pixels per unit. */
  project(x: number, y: number, z: number): [number, number, number];
  /** A flat surface. Tone 0 is black and 1 is white; a drawing leaves it white. */
  face(points: Point3[], tone: number): void;
  /** A line, by default as thin as those around a face. `width` is in units of the land. */
  line(points: Point3[], tone: number, width?: number): void;
  /** Something that shines, such as a window. */
  lamp(points: Point3[]): void;
}

/** A thing that stands on the land. Things are drawn from far to near. */
export interface Solid {
  z: number;
  draw(pen: Pen): void;
}

export interface View {
  /** The camera: how high, how far back, and how much it looks down. */
  y: number;
  z: number;
  tilt: number;
  /** The place on the land that the picture is about ... */
  focus: Spot2;
  /** ... and where it goes on a wide screen, as parts of the width and height. */
  at: Point;
}

/** Something small that moves besides the people. */
export interface Moving {
  step(people: Walker[]): void;
  draw(day: Painter, night: Painter, project: Pen["project"]): void;
}

export interface Walker extends Spot2 {
  spot: number;
  /** Place on the screen, and how many pixels one unit is there. */
  sx: number;
  sy: number;
  scale: number;
}

/** What makes a place. The renderer in world.ts draws any of them. */
export interface Place {
  view: View;
  moods: MoodName[];
  spots: Spot[];
  solids: Solid[];
  /** The height of the land. With `water`, everything below 0 is under water. */
  ground(x: number, z: number): number;
  water?: boolean;
  /** Where people stand, if that is not the ground, such as a bridge. */
  floor?(x: number, z: number): number;
  /** A stop on the way, if the straight way is not walkable. */
  via?(from: Spot2, to: Spot2): Spot2 | undefined;
  /** How likely a tree is here, 0 to 1. */
  trees?(x: number, z: number): number;
  /** Change the tone of the land, for sand or snow. */
  tint?(tone: number, height: number): number;
  moving?: Moving;
}

/** `noise` is smooth between 0 and 1; both are the same for the same seed. */
export type MakePlace = (noise: (x: number, z: number) => number, random: () => number) => Place;
