/** The opening of the page: a place with players in it, a line that follows the scroll position, and a slider for the players. */
import { still } from "../motion/canvas";
import { smooth } from "../motion/math";
import { nextPlace } from "../places";
import { mountSplit } from "../split/split";

const START = 0.38; // where the line rests before scrolling; also in Hero.astro
const END = 0.92; // and after
const PLAYERS_PER_SERVER = 60;

const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const track = $("hero-track");
const hero = $("hero");
const slider = $<HTMLInputElement>("hero-players");
const [day, night] = [$("hero-name-day"), $("hero-name-night")];

/** How many players there are, on the slider and in the counters. */
function crowd(players = Number(slider.value)) {
  const servers = Math.ceil(players / PLAYERS_PER_SERVER);
  slider.value = String(players);
  $("hero-player-count").textContent = String(players);
  $("hero-server-count").textContent = String(servers);
  return { players, servers };
}

const first = nextPlace();
const split = mountSplit(hero, first.create, {
  ...crowd(first.players),
  entrance: true,
  texts: hero.querySelectorAll(".split-day .hero-copy > *"),
  onLine({ edge }) {
    // Each name only shows while the line leaves room for all of it.
    day.classList.toggle("is-cut", day.offsetLeft + day.offsetWidth >= edge(day.offsetTop) - 4);
    night.classList.toggle("is-cut", night.offsetLeft <= edge(night.offsetTop + night.offsetHeight) + 4);
  },
});

slider.addEventListener("input", () => split.populate(crowd()));

const button = $<HTMLButtonElement>("hero-new-world");
button.addEventListener("click", async () => {
  if (button.ariaBusy === "true") return;
  button.ariaBusy = "true";
  const { create, players } = nextPlace();
  await split.show(create, crowd(players));
  button.ariaBusy = null;
});

// Scrolling moves the line until the white side has won.
let before = 0;

function follow() {
  if (split.isDragging()) return;
  const { height } = split.stage;
  const room = track.offsetHeight - height;
  const now = room > 99 ? smooth(0.02, 0.82, scrollY / room) : smooth(0.01, 0.5, scrollY / height);
  if (now === before) return;
  // Relative in between, so that a line the visitor moved by hand goes on from there.
  if (now === 0) split.moveTo(START);
  else if (now === 1) split.moveTo(END);
  else split.moveBy((now - before) * (END - START), END);
  before = now;
}

if (!still) {
  addEventListener("scroll", follow, { passive: true });
  follow();
}
