// Draws the parts of the site that are cut like a jigsaw: the logo, the project board, and the
// faint puzzle behind "About me".
import { pieceShape } from "../src/shape.js";

/** The logo: a piece with a cutout in all four sides. */
export const logo = pieceShape(64, 64, [-1, -1, -1, -1]);

const TAB = 170;
// The board is three pieces wide, or two on a narrow screen, so every piece has two outlines.
const LAYOUTS = [
  { name: "three", columns: 3, width: 300, height: 270, artTop: 28 },
  { name: "two", columns: 2, width: 300, height: 340, artTop: 40 },
];

/** Tabs for the piece at an index: flat on the board's edge, and matching every neighbour. */
export function tabsAt(index, count, columns) {
  const row = Math.floor(index / columns);
  const column = index % columns;
  const rows = Math.ceil(count / columns);
  const out = (row + column) % 2 ? 1 : -1;
  return [
    row === 0 ? 0 : -out,
    column === columns - 1 ? 0 : out,
    row === rows - 1 ? 0 : -out,
    column === 0 ? 0 : out,
  ];
}

const drawing = ({ name, width, height }, attributes, content) =>
  `<svg class="${name}" viewBox="0 0 ${width} ${height}" aria-hidden="true"${attributes}>${content}</svg>`;

const WALLS = 6; // Copies that make up the side of a lifted piece. styles.css spreads them out.

/**
 * From the bottom up: the side, which only shows once the piece is lifted, then the line around its
 * place on the board, then the part that lifts.
 */
function piece({ art, colour, side }, index, count) {
  return LAYOUTS.map((layout) => {
    const { name, columns, width, height, artTop } = layout;
    const shape = pieceShape(width, height, tabsAt(index, count, columns), TAB);
    const id = `${name}-${index}`;
    const outline = `<use href="#${id}-shape" class="edge"/>`;
    return drawing(
      layout,
      "",
      `<clipPath id="${id}"><path id="${id}-shape" d="${shape}"/></clipPath>` +
        `<g class="side" fill="${side}">${`<use href="#${id}-shape"/>`.repeat(WALLS)}</g>` +
        outline +
        `<g class="top"><use href="#${id}-shape" fill="${colour}"/>` +
        `<g clip-path="url(#${id})"><image href="/art/${art}.svg" x="30" y="${artTop}" width="240" height="140"/></g>${outline}</g>` +
        `<path class="target" d="${shape}"/>`,
    );
  }).join("");
}

/** A place with no project yet. Its walls are the frame around the hole, repeated downwards. */
function hole(index, count) {
  const drawings = LAYOUTS.map((layout) => {
    const { name, columns, width, height } = layout;
    const shape = pieceShape(width, height, tabsAt(index, count, columns), TAB);
    const id = `${name}-${index}`;
    const walls = Array.from(
      { length: 9 },
      (_, i) => `<use href="#${id}-frame" y="${18 - i * 2}"/>`,
    ).join("");
    return drawing(
      layout,
      "",
      `<clipPath id="${id}"><path d="${shape}"/></clipPath>` +
        `<defs><path id="${id}-frame" fill-rule="evenodd" d="M-99-99H499V499H-99Z${shape}"/></defs>` +
        `<g clip-path="url(#${id})"><path class="floor" d="${shape}"/><g class="wall">${walls}</g></g><path class="edge" d="${shape}"/>`,
    );
  });
  return `<li class="hole" aria-hidden="true">${drawings.join("")}</li>`;
}

/** Every project as a piece. Holes fill the board up to whole rows, whichever way it is laid out. */
export function projectBoard(projects, escape) {
  const count = Math.ceil(projects.length / 6) * 6;
  const pieces = projects.map((project, i) => {
    const { slug, link, title, group, text, tags, art, colour, dark } = project;
    return (
      `<li><a href="${escape(link)}" aria-describedby="about-${escape(slug)}"${dark ? ' class="dark"' : ""}>` +
      piece(
        {
          art: escape(art),
          colour: escape(colour),
          side: escape(project.side),
        },
        i,
        count,
      ) +
      `<span class="name">${escape(title)}</span></a>` +
      `<div class="summary" id="about-${escape(slug)}" hidden><p>${escape(text)}</p>` +
      `<p class="from">${escape(group)}</p><p class="made">${tags.map(escape).join(", ")}</p></div></li>`
    );
  });
  for (let i = projects.length; i < count; i++) pieces.push(hole(i, count));
  return `<ul class="pieces">${pieces.join("")}</ul>`;
}

// The background is seen from the same angle as the puzzle at the top of the home page.
const TILT = 0.6;
const TURN = -32;
const SIZE = 170;
// How far each piece in a repeating block stands above the floor. 0 is a missing piece.
const HEIGHTS = [
  [14, 14, 14, 14],
  [14, 0, 14, 14],
  [14, 14, 14, 30],
  [14, 14, 14, 14],
];

/** A faint puzzle that fills whatever it is put behind, without stretching. */
export function backdrop() {
  const block = HEIGHTS.length;
  const angle = (TURN * Math.PI) / 180;
  // Straight up the screen, as a step across the tilted surface.
  const lift = (height) => [
    (-height / TILT) * Math.sin(angle),
    (-height / TILT) * Math.cos(angle),
  ];

  // Pieces interlock, so each is partly in front of its neighbour and partly behind it, and no
  // order of whole pieces looks right. Instead they all rise together, one level at a time:
  // seen from above, whatever is higher is always in front.
  const copies = [];
  const highest = Math.max(...HEIGHTS.flat());
  for (let level = 0; level <= highest; level++) {
    const [x, y] = lift(level);
    // One extra piece on every side, for the parts that reach into this block.
    for (let row = -1; row <= block; row++) {
      for (let column = -1; column <= block; column++) {
        const height = HEIGHTS[(row + block) % block][(column + block) % block];
        if (!height || level > height) continue;
        const shape = (row + column + block) % 2 ? "b" : "a";
        const kind = level === height ? "face" : "wall";
        copies.push(
          `<use href="#${shape}" class="${kind}" x="${(column * SIZE + x).toFixed(1)}" y="${(row * SIZE + y).toFixed(1)}"/>`,
        );
      }
    }
  }
  const tile = block * SIZE;
  const outline = (out) => pieceShape(SIZE, SIZE, [-out, out, -out, out]);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg"><style>.wall{fill:#acacb0}.face{fill:#bcbcbe;stroke:#a7a7ab;stroke-width:2}</style>` +
    `<defs><path id="a" d="${outline(-1)}"/><path id="b" d="${outline(1)}"/>` +
    `<pattern id="puzzle" width="${tile}" height="${tile}" patternUnits="userSpaceOnUse" patternTransform="scale(1 ${TILT}) rotate(${TURN})">` +
    `<path fill="#a2a2a7" d="M0 0h${tile}v${tile}H0z"/>${copies.join("")}</pattern></defs>` +
    `<rect width="100%" height="100%" fill="url(#puzzle)"/></svg>\n`
  );
}
