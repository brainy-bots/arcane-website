/** Grouping by nearness, the same for every scene: a picture of the idea, not Arcane's method. */
type Distance<A, B> = (a: A, b: B) => number;

/** Pick `count` members that are far apart, one to start each group with. */
export function farApart<M>(members: M[], count: number, distance: Distance<M, M>): M[] {
  const chosen = [members[0]];
  while (chosen.length < count) {
    let next = members[0];
    let best = -1;
    for (const m of members) {
      const d = Math.min(...chosen.map((c) => distance(c, m))) * (0.5 + Math.random());
      if (d > best) {
        best = d;
        next = m;
      }
    }
    chosen.push(next);
  }
  return chosen;
}

/** Every member joins the nearest group. */
export function joinNearest<M extends { group: number }, G>(members: M[], groups: G[], distance: Distance<G, M>) {
  for (const m of members) {
    let best = Infinity;
    groups.forEach((g, i) => {
      const d = distance(g, m);
      if (d < best) {
        best = d;
        m.group = i;
      }
    });
  }
}

export const mean = <M>(members: M[], value: (m: M) => number) =>
  members.reduce((sum, m) => sum + value(m), 0) / members.length;
