import type { ImageMetadata } from "astro";
import cristian from "../assets/team/cristian.webp";
import martin from "../assets/team/martin.webp";
import { personal } from "./contact.js";

export interface Person {
  name: string;
  /** Shown before the field once there is one. */
  title: string;
  field: string;
  text: string;
  location: string;
  coords: string;
  timezone: string;
  email: string;
  /** Black and white, shown in a circle: eyes at about 40 % of the height. */
  photo: ImageMetadata;
}

export const people: Person[] = [
  {
    name: "Martín",
    title: "",
    field: "Architecture and engineering",
    text: "Designs and builds Arcane's servers and the infrastructure they run on. About fifteen years in distributed systems, cloud infrastructure and machine learning infrastructure.",
    location: "Buenos Aires · AR",
    coords: "34.6037° S, 58.3816° W",
    timezone: "America/Argentina/Buenos_Aires",
    email: personal.martin.email,
    photo: martin,
  },
  {
    name: "Cristian",
    title: "",
    field: "Machine learning and prediction",
    text: "Responsible for Arcane's prediction. About ten years in applied machine learning, including at Meta and the Honda Research Institute.",
    location: "California · US",
    coords: "37.7749° N, 122.4194° W",
    timezone: "America/Los_Angeles",
    email: personal.cristian.email,
    photo: cristian,
  },
];
