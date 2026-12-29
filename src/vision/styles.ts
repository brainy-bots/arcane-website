/** The looks the painted side can have. World, players and wind are the same in all of them. */
export interface Style {
  name: string;
  /** Its number in the shaders. */
  look: 0 | 1 | 2;
  /** Hand-made pictures change only this often per second. 0 is every time. */
  rate: number;
  figures: "colour" | "ink";
  /** Radius of the moon or the sun, as a part of the height. */
  disc: number;
}

export const styles: Style[] = [
  { name: "Evening light", look: 0, rate: 0, figures: "colour", disc: 0.062 },
  { name: "Ink drawing", look: 1, rate: 12, figures: "ink", disc: 0.055 },
  { name: "Picture book", look: 2, rate: 12, figures: "colour", disc: 0.07 },
];
