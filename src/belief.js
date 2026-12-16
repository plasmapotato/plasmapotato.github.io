// The same rules as services/glow/src/model.rs, for the simulator on the experiment page.
// test/belief.test.mjs checks that the two agree.
export const STEP = 5;
export const MIN_VIEWS = 200;
export const CONFIDENCE = 0.98;
export const MIN_CENTRE = 10;
export const MAX_CENTRE = 60;

const lnGamma = [0, 0];
const gamma = (n) => {
  for (let i = lnGamma.length; i <= n; i++)
    lnGamma[i] = lnGamma[i - 1] + Math.log(i - 1);
  return lnGamma[n];
};
const lnBeta = (a, b) => gamma(a) + gamma(b) - gamma(a + b);
const posterior = ({ clicks, views }) => [
  clicks + 1,
  Math.max(views - clicks, 0) + 1,
];

/** The chance that the later glow has the higher click rate. */
export function lateBetter(early, late) {
  const [a1, b1] = posterior(early);
  const [a2, b2] = posterior(late);
  let sum = 0;
  for (let i = 0; i < a2; i++) {
    sum += Math.exp(
      lnBeta(a1 + i, b1 + b2) -
        Math.log(b2 + i) -
        lnBeta(1 + i, b2) -
        lnBeta(a1, b1),
    );
  }
  return Math.min(Math.max(sum, 0), 1);
}

/** How likely each click rate is, given what's been seen. */
export function density(tally, rate) {
  const [a, b] = posterior(tally);
  return Math.exp(
    (a - 1) * Math.log(rate) + (b - 1) * Math.log1p(-rate) - lnBeta(a, b),
  );
}

export function update(centre, early, late) {
  const p = lateBetter(early, late);
  const move = p >= CONFIDENCE ? STEP : p <= 1 - CONFIDENCE ? -STEP : 0;
  const enough = Math.min(early.views, late.views) >= MIN_VIEWS;
  const next = Math.min(Math.max(centre + move, MIN_CENTRE), MAX_CENTRE);
  return {
    lateBetter: p,
    estimate: centre + STEP * (2 * p - 1),
    centre: enough ? next : centre,
  };
}
