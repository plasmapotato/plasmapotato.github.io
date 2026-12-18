// The project board's summaries. Hovering over a piece, or reaching it with the keyboard, draws a
// thin line out of it to a panel that fades in beside it. Screen readers get the same summary from
// the link itself, and on a touch screen a tap simply opens the project.
const board = document.querySelector(".board");
const links = board.querySelectorAll(".pieces a");
const panel = board.querySelector(".callout");
const wire = board.querySelector(".wire");
const lines = wire.querySelectorAll("path");
const dot = wire.querySelector("circle");

const GAP = 36; // Between the board and the panel.
const EDGE = 12; // Between the panel and the edge of the screen.
let shown = null;

function show(link) {
  if (shown === link) return;
  hide();
  const summary = document.getElementById(
    link.getAttribute("aria-describedby"),
  );
  panel.replaceChildren(
    ...[...summary.children].map((part) => part.cloneNode(true)),
  );

  const frame = board.getBoundingClientRect();
  const piece = link.getBoundingClientRect();
  const { width } = panel.getBoundingClientRect();
  const screen = document.documentElement.clientWidth;

  // Outside the board if there's room, on the nearest side. Otherwise right next to the piece.
  const left = piece.left + piece.width / 2 < frame.left + frame.width / 2 - 1;
  const fits = left
    ? frame.left - GAP - width >= EDGE
    : frame.right + GAP + width <= screen - EDGE;
  let toLeft = left;
  let from = frame;
  if (!fits) {
    from = piece;
    toLeft = piece.right + GAP + width > screen - EDGE;
  }
  const x = toLeft ? from.left - GAP - width : from.right + GAP;
  const top = piece.top - frame.top + 6;
  panel.style.left = `${x - frame.left}px`;
  panel.style.top = `${top}px`;

  // From a dot on the piece, up at an angle, then straight across to the panel.
  const way = toLeft ? -1 : 1;
  const startX = (toLeft ? piece.left + 20 : piece.right - 20) - frame.left;
  const endX = (toLeft ? x + width : x) - frame.left;
  const endY = top + 20;
  for (const line of lines)
    line.setAttribute(
      "d",
      `M${startX} ${endY + 20}L${startX + way * 20} ${endY}H${endX}`,
    );
  dot.setAttribute("cx", startX);
  dot.setAttribute("cy", endY + 20);

  board.classList.toggle("to-left", toLeft);
  board.getBoundingClientRect(); // Settle the starting position, so it animates from there.
  board.classList.add("showing");
  shown = link;
}

function hide() {
  board.classList.remove("showing");
  shown = null;
}

for (const link of links) {
  link.addEventListener(
    "pointerenter",
    ({ pointerType }) => pointerType !== "touch" && show(link),
  );
  link.addEventListener("pointerleave", hide);
  link.addEventListener(
    "focus",
    () => link.matches(":focus-visible") && show(link),
  );
  link.addEventListener("blur", hide);
}
document.addEventListener("keydown", ({ key }) => key === "Escape" && hide());
addEventListener("resize", hide);
