/** One switch for all pictures that move by themselves. */
/** True when the visitor asked for less motion. Everything then shows one still picture. */
export const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

let paused = false;
const listeners = new Set<() => void>();

/** Nothing moves by itself: paused, or the visitor asked for less motion. */
export const isFrozen = () => still || paused;
export const onPause = (changed: () => void) => listeners.add(changed);

const buttons = document.querySelectorAll<HTMLButtonElement>("[data-pause]");
for (const button of buttons) {
  button.hidden = still;
  button.addEventListener("click", () => {
    paused = !paused;
    for (const b of buttons) {
      b.classList.toggle("is-paused", paused);
      b.setAttribute("aria-label", paused ? "Play the moving pictures" : "Pause the moving pictures");
    }
    for (const changed of listeners) changed();
  });
}
