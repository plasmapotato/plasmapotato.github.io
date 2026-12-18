// The job title in the first line of the home page. Every two seconds its letters flicker through
// others, then settle from left to right on the next title. Screen readers get the whole list once
// instead. It follows the puzzle's pause button, and waits while the top of the page is off screen.
const HOLD = 1300;
const FLICKER = 700;
const STEP = 45;

const shown = document.querySelector(".title");
const hero = shown.closest(".hero");
const titles = shown.dataset.titles.split("|");
const letters = "abcdefghijklmnopqrstuvwxyz";

let current = 0;
let elapsed = 0;

/** A random letter in place of each one, keeping spaces, slashes and capitals where they were. */
function scramble(text) {
  return text.replace(/[a-z]/gi, (letter) => {
    const other = letters[Math.floor(Math.random() * letters.length)];
    return letter === letter.toUpperCase() ? other.toUpperCase() : other;
  });
}

setInterval(() => {
  // Only ever stops on a real title: a pause halfway lets the flicker finish first.
  if (elapsed < HOLD && hero.dataset.playing !== "true") return;
  elapsed += STEP;
  if (elapsed < HOLD) return;

  const from = titles[current];
  const to = titles[(current + 1) % titles.length];
  const done = Math.min((elapsed - HOLD) / FLICKER, 1);
  // The old title flickers first, then changes length and settles on the new one.
  const settled = Math.floor(Math.max((done - 0.35) / 0.65, 0) * to.length);
  shown.textContent =
    done < 0.2
      ? scramble(from)
      : to.slice(0, settled) + scramble(to.slice(settled));
  if (done === 1) {
    current = (current + 1) % titles.length;
    elapsed = 0;
  }
}, STEP);
