import { MIN_VIEWS, STEP, density, update } from "/belief.js";

// Made-up visitors: the true share who click, for a glow at each delay.
const truths = {
  earlier: (delay) => 0.16 - 0.002 * (delay - 5),
  later: (delay) => 0.16 - 0.003 * Math.abs(delay - 45),
  none: () => 0.1,
};
const find = (selector) => document.querySelector(`.sim ${selector}`);
const choices = [...document.querySelectorAll("[data-truth]")];
let truth = "earlier";
let centre, round, tallies, belief;

function reset() {
  centre = 30;
  round = 1;
  startRound();
}

function startRound() {
  tallies = [
    { clicks: 0, views: 0 },
    { clicks: 0, views: 0 },
  ];
  belief = update(centre, ...tallies);
}

function visit() {
  const side = Math.random() < 0.5 ? 0 : 1;
  tallies[side].views++;
  if (Math.random() < truths[truth](centre + (side ? STEP : -STEP)))
    tallies[side].clicks++;
  belief = update(centre, ...tallies);
  if (belief.centre === centre) return;
  centre = belief.centre;
  round++;
  startRound();
}

function draw() {
  const percent = (value) => `${(value * 100).toFixed(1)}%`;
  find(".estimate").style.left = `${((belief.estimate - 5) / 60) * 100}%`;

  const [early, late] = tallies;
  const late_ = belief.lateBetter;
  const leader = late_ >= 0.5 ? centre + STEP : centre - STEP;
  const lead =
    Math.abs(late_ - 0.5) < 0.005
      ? "Nothing to choose between them yet."
      : `A glow at ${leader} s is ${percent(Math.max(late_, 1 - late_))} likely to be better.`;
  const wait =
    Math.min(early.views, late.views) < MIN_VIEWS
      ? " Still gathering visitors."
      : "";
  find(".belief").textContent =
    `Round ${round}. Best guess: ${belief.estimate.toFixed(1)} seconds. ${lead}${wait}`;

  for (const [row, tally, delay] of [
    ["early", early, centre - STEP],
    ["late", late, centre + STEP],
  ]) {
    const share = tally.views ? percent(tally.clicks / tally.views) : "–";
    const cells = [`${delay} s`, tally.views, tally.clicks, share].map(
      (text) => {
        const cell = document.createElement("td");
        cell.textContent = text;
        return cell;
      },
    );
    find(`tr.${row}`).replaceChildren(...cells);
  }

  const widest = 0.3;
  const points = Array.from({ length: 201 }, (_, i) =>
    Math.max((i / 200) * widest, 1e-6),
  );
  const curves = tallies.map((tally) =>
    points.map((rate) => density(tally, rate)),
  );
  const top = Math.max(...curves.flat(), 4);
  for (const [i, name] of ["early", "late"].entries()) {
    const line = curves[i].map(
      (value, x) => `${x * 4} ${(190 - (value / top) * 170).toFixed(1)}`,
    );
    find(`path.${name}`).setAttribute("d", `M${line.join("L")}`);
  }
}

for (const choice of choices) {
  choice.addEventListener("click", () => {
    truth = choice.dataset.truth;
    for (const other of choices)
      other.setAttribute("aria-pressed", String(other === choice));
    reset();
    draw();
  });
}
for (const button of document.querySelectorAll("[data-send]")) {
  button.addEventListener("click", () => {
    for (let i = 0; i < Number(button.dataset.send); i++) visit();
    draw();
  });
}
find("[data-reset]").addEventListener("click", () => {
  reset();
  draw();
});

reset();
for (let i = 0; i < 300; i++) visit();
draw();

// If the real experiment is running, say where it has got to.
const url = document.body.dataset.experiment;
if (url) {
  fetch(new URL("/experiment", url))
    .then((response) => response.json())
    .then(({ round, delays, estimate }) => {
      document.querySelector(".now").textContent =
        `Right now, on the real site: round ${round}, comparing ${delays[0]} and ${delays[1]} ` +
        `seconds. Best guess so far: ${estimate.toFixed(1)} seconds.`;
    })
    .catch(() => {});
}
