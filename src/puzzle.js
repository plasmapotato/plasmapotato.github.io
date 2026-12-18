import { contrast, level } from "./contrast.js";
import { mix, side } from "./shape.js";

// The looping puzzle on the home page, drawn in 2.5D: a tilted surface, with height straight up
// the screen. Each turn a hole opens, a piece in the next colour forms above it, morphs until it
// fits, drops in and bounces. The seams drain to the centre, then the piece grows to cover the whole hero.
// That leaves a plain surface in the new colour, which is exactly how the next turn starts.
const TURN = 6400;
const SIZE = 190;
const THICK = 28;
const LAYER = 2; // The piece's sides are a stack of copies this far apart.
const TILT = 0.6;
const CENTRE = [300, 375];
const SURFACE = `translate(${CENTRE.join(" ")}) scale(1 ${TILT}) rotate(-32)`;

// Which way each side's tab points, clockwise from the top: 1 is out, -1 is in.
// The piece turns up as "from" and has to become "to".
const turns = [
  {
    top: "#9cbdd1",
    side: "#6b97b2",
    deep: "#3c6e8f",
    from: [-1, -1, 1, 1],
    to: [1, -1, 1, -1],
  },
  {
    top: "#bcbcbe",
    side: "#97979b",
    deep: "#5f5f66",
    from: [1, -1, -1, 1],
    to: [-1, 1, 1, 1],
  },
  {
    top: "#f8f4e9",
    side: "#d8cfb6",
    deep: "#9d9174",
    from: [1, 1, 1, -1],
    to: [1, 1, -1, -1],
  },
];

const half = SIZE / 2;
const corners = [
  [-half, -half],
  [half, -half],
  [half, half],
  [-half, half],
];
const edge = (i, tab) => side(corners[i], corners[(i + 1) % 4], tab);
const pieceShape = (tabs) =>
  `M${corners[0].join(" ")}${tabs.map((tab, i) => edge(i, tab)).join("")}Z`;

const root = document.querySelector(".puzzle");
const hero = root.closest(".hero");
const svg = root.querySelector("svg");
const button = root.querySelector("button");
const symbol = button.querySelector("path");
const part = (name) => svg.querySelector(`.${name}`);
const [opening, floor, piece] = ["opening", "floor", "piece"].map(part);

function add(parent, attributes) {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  for (const [name, value] of Object.entries(attributes))
    path.setAttribute(name, value);
  part(parent).append(path);
  return path;
}
const seam = { class: "seam", pathLength: 1, transform: SURFACE };

// Seams between the neighbouring pieces, each starting at a corner of the middle piece.
const seams = corners.flatMap(([x, y], i) =>
  [
    [x * 3, y],
    [x, y * 3],
  ].map((to, j) =>
    add("seams", {
      ...seam,
      d: `M${x} ${y}${side([x, y], to, (i + j) % 2 ? 1 : -1)}`,
    }),
  ),
);
// Short lines around the piece, two off each side, that blink as it lands.
const winks = [0, 90, 180, 270].flatMap((angle) =>
  [-9, 9].map((turn) => {
    const way = ((angle + turn) * Math.PI) / 180;
    const [x, y] = [Math.cos(way), Math.sin(way)];
    const length = turn < 0 ? 236 : 262;
    return add("winks", {
      ...seam,
      d: `M${x * 172} ${y * 172}L${x * length} ${y * length}`,
    });
  }),
);
const outline = corners.map(() => add("outline", seam));

// Copies below the surface are seen through the hole, the rest in front of everything.
const layers = Array.from({ length: THICK / LAYER }, (_, i) => ({
  depth: THICK - i * LAYER,
  wall: add("walls", { "fill-rule": "evenodd" }),
  sunk: add("sunk", {}),
  raised: add("raised", {}),
}));

const clamp = (x) => Math.min(Math.max(x, 0), 1);
const stretch = (at, start, end) => clamp((at - start) / (end - start));
/** How far through a stretch of the turn we are, from 0 to 1, starting and ending gently. */
const during = (at, start, end) => {
  const x = stretch(at, start, end);
  return x * x * (3 - 2 * x);
};
const toggle = (shape, shown) =>
  (shape.style.visibility = shown ? "visible" : "hidden");

/** Shows only the stretch of a line between two fractions of its length. */
function show(line, start, end) {
  toggle(line, end - start > 0.001);
  line.setAttribute("stroke-dasharray", `${Math.max(end - start, 0)} 2`);
  line.setAttribute("stroke-dashoffset", -start);
}

// The piece lands three times: the drop, then two ever smaller hops.
const LANDINGS = [0.58, 0.635, 0.672];
const HOPS = [26, 9];
const HOVER = 190; // How high the piece forms and morphs.
const DROP = 0.5;

/** The piece's height: still while it forms and morphs, then a fall, then the hops. */
function height(at) {
  for (const [i, hop] of HOPS.entries()) {
    const x = stretch(at, LANDINGS[i], LANDINGS[i + 1]);
    if (x > 0 && x < 1) return 4 * hop * x * (1 - x);
  }
  if (at >= LANDINGS[0]) return 0;
  return HOVER * (1 - stretch(at, DROP, LANDINGS[0]) ** 2);
}

/** A line that shoots outwards and is gone again, as [start, end] along its length. */
function wink(at, start) {
  const x = stretch(at, start, start + 0.055);
  return [x ** 2, 1 - (1 - x) ** 4];
}

// How much the piece must grow to cover the hero, measured on the tilted surface.
let cover = 1;
function measure() {
  const box = hero.getBoundingClientRect();
  const view = svg.getBoundingClientRect();
  const scale = view.width / 600;
  const x = view.left + CENTRE[0] * scale;
  const y = view.top + CENTRE[1] * scale;
  const across = Math.max(x - box.left, box.right - x);
  const down = Math.max(y - box.top, box.bottom - y) / TILT;
  cover = (Math.hypot(across, down) / scale / half) * 1.02;
}

function draw(time) {
  const index = Math.floor(time / TURN) % turns.length;
  const at = (time % TURN) / TURN;
  const { top, side: wallColour, deep, from, to } = turns[index];
  const next = turns[(index + 1) % turns.length];

  const open = during(at, 0.03, 0.17);
  const arrive = during(at, 0.16, 0.25);
  const morph = during(at, 0.26, 0.45);
  const z = height(at);
  const landed = at >= LANDINGS.at(-1);
  const drain = during(at, 0.71, 0.82);
  const close = during(at, 0.78, 0.88);
  const grow = during(at, 0.85, 0.99);

  hero.style.background = top;

  // The hole. At each depth the ground around it hides whatever is behind, which leaves every wall
  // that faces the viewer, including those of the neighbours' tabs.
  const hole = pieceShape(to);
  const opened = `${SURFACE} scale(${open})`;
  const hollow = open > 0 && !landed;
  for (const shape of [opening, floor]) {
    shape.setAttribute("d", hole);
    shape.setAttribute("transform", opened);
  }
  floor.style.fill = deep;
  toggle(floor, hollow);
  for (const { depth, wall } of layers) {
    toggle(wall, hollow);
    if (!hollow) continue;
    wall.setAttribute("d", `M-400-400H400V400H-400Z${hole}`);
    wall.setAttribute("transform", `translate(0 ${depth * open}) ${opened}`);
    wall.style.fill = wallColour;
  }

  // Seams run out from the corners, fading as they go, and later drain back to the centre.
  for (const line of seams) {
    line.style.stroke = deep;
    show(line, 0, during(at, 0.15, 0.28) * (1 - drain));
  }
  // All of them blink on the first landing, slightly out of step, and every other one on the next.
  winks.forEach((line, i) => {
    const again = at >= LANDINGS[1] && i % 2 === 0;
    line.style.stroke = deep;
    show(
      line,
      ...wink(at, (again ? LANDINGS[1] : LANDINGS[0]) + (i % 3) * 0.006),
    );
  });
  outline.forEach((line, i) => {
    line.style.stroke = deep;
    line.setAttribute("d", `M${corners[i].join(" ")}${edge(i, to[i])}`);
    show(line, close / 2, landed ? 1 - close / 2 : 0);
  });

  const tabs = to.map((tab, i) =>
    mix(mix(from[i], tab, morph), 0, clamp(grow * 3)),
  );
  const shape = pieceShape(tabs);
  const size = cover ** grow;
  piece.setAttribute("d", shape);
  piece.setAttribute(
    "transform",
    `translate(0 ${-z}) ${SURFACE} scale(${size})`,
  );
  piece.style.fill = next.top;
  piece.style.opacity = arrive;
  toggle(piece, arrive > 0);
  measureText(grow > 0 && reached() ? next.top : top);

  part("raised").style.opacity = arrive;
  for (const { depth, sunk, raised } of layers) {
    const level = z - depth;
    const below = level < 0;
    for (const copy of [sunk, raised]) {
      const shown = arrive > 0 && !landed && below === (copy === sunk);
      toggle(copy, shown);
      if (!shown) continue;
      copy.setAttribute("d", shape);
      copy.setAttribute("transform", `translate(0 ${-level}) ${SURFACE}`);
      copy.style.fill = next.side;
    }
  }
}

// The line under the intro: how well its text stands out from whatever colour is behind it now.
const readout = hero.querySelector(".contrast");
const INK = getComputedStyle(document.documentElement).getPropertyValue(
  "--ink",
);
let behind = null;

/** Whether the growing piece has reached the middle of the line. */
function reached() {
  const box = readout.getBoundingClientRect();
  const middle = new DOMPoint(box.x + box.width / 2, box.y + box.height / 2);
  return piece.isPointInFill(
    middle.matrixTransform(piece.getScreenCTM().inverse()),
  );
}

function measureText(colour) {
  if (colour === behind) return;
  behind = colour;
  const ratio = contrast(INK.trim(), colour);
  // Rounded down, so it never claims more than it has.
  readout.querySelector(".ratio").textContent =
    `${(Math.floor(ratio * 10) / 10).toFixed(1)}:1`;
  readout.querySelector(".level").textContent = level(ratio);
}

// Time only moves while the puzzle is playing and on screen.
let elapsed = 0;
let last = null;
let playing = false;
let visible = true;
let frame = 0;

function step(time) {
  elapsed =
    (elapsed + Math.min(time - (last ?? time), 100)) % (TURN * turns.length);
  last = time;
  draw(elapsed);
  frame = requestAnimationFrame(step);
}

function update() {
  cancelAnimationFrame(frame);
  last = null;
  if (playing && visible) frame = requestAnimationFrame(step);
  hero.dataset.playing = playing && visible; // For titles.js.
  button.setAttribute(
    "aria-label",
    playing ? "Pause animation" : "Play animation",
  );
  symbol.setAttribute(
    "d",
    playing ? "M6 4h4v16H6zM14 4h4v16h-4z" : "M7 4l13 8-13 8z",
  );
}

button.addEventListener("click", () => {
  playing = !playing;
  update();
});
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  update();
}).observe(hero);
new ResizeObserver(() => {
  measure();
  draw(elapsed);
}).observe(hero);

// For anyone who prefers less motion, start on a still of the piece about to fit.
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
elapsed = calm ? TURN * 0.47 : 0;
playing = !calm;
button.hidden = false;
readout.hidden = false;
measure();
draw(elapsed);
update();
