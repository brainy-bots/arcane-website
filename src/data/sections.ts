/** The numbered sections of the page, in order. The navigation and the section labels follow this list. */
const list = [
  { id: "features", name: "FEATURES" },
  { id: "status", name: "STATUS" },
  { id: "team", name: "TEAM" },
] as const;

export type SectionId = (typeof list)[number]["id"];

export const sections = list.map((section, i) => ({ ...section, number: `§ ${String(i + 1).padStart(2, "0")}` }));
