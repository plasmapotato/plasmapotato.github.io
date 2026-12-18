// The outline of a puzzle piece. Shared by the home page's animation, the logo, the project board
// and the faint puzzle behind "About me".

// One side of a piece, as curves from (0, 0) to (1, 0). The second number is the tab's height.
const SIDE = [
  [0.2, -0.03, 0.42, -0.03, 0.4, 0.05],
  [0.39, 0.1, 0.34, 0.11, 0.34, 0.17],
  [0.34, 0.25, 0.41, 0.3, 0.5, 0.3],
  [0.59, 0.3, 0.66, 0.25, 0.66, 0.17],
  [0.66, 0.11, 0.61, 0.1, 0.6, 0.05],
  [0.58, -0.03, 0.8, -0.03, 1, 0],
];

export const mix = (a, b, amount) => a + (b - a) * amount;

/**
 * Draws a side from one point to another. A tab of 1 points out, -1 in, and 0 is a straight line.
 * The tab is drawn as if the side were `size` long, so pieces that aren't square can share one.
 */
export function side([x0, y0], [x1, y1], tab, size) {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const scale = size ? size / Math.hypot(dx, dy) : 1;
  return SIDE.map((curve, step) => {
    const points = [];
    for (let i = 0; i < 6; i += 2) {
      // As a tab flattens its points even out, so the neck never folds over itself.
      const even = (step + (i / 2 + 1) / 3) / SIDE.length;
      const drawn = curve[i] === 1 ? 1 : 0.5 + (curve[i] - 0.5) * scale;
      const along = mix(even, drawn, Math.min(Math.abs(tab), 1));
      const out = curve[i + 1] * tab * scale;
      points.push(
        (x0 + dx * along + dy * out).toFixed(2),
        (y0 + dy * along - dx * out).toFixed(2),
      );
    }
    return `C${points.join(" ")}`;
  }).join("");
}

/** A whole piece with its top left corner at (0, 0). Tabs go clockwise from the top. */
export function pieceShape(width, height, tabs, size) {
  const corners = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ];
  return `M0 0${tabs.map((tab, i) => side(corners[i], corners[(i + 1) % 4], tab, size)).join("")}Z`;
}
