const changes = [...document.querySelectorAll("[data-result]")];
const stages = [...document.querySelectorAll(".stages li")];
const result = document.querySelector(".result");
const pipes = [...document.querySelectorAll(".pipe svg")].map(measure);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let frame;

// Find how far along the pipe each joint sits, so the ball can stop there.
function measure(svg) {
  const path = svg.querySelector(".tube");
  const ball = svg.querySelector(".ball");
  const distanceTo = (x, y) => {
    let best = 0;
    let closest = Infinity;
    for (let at = 0; at <= path.getTotalLength(); at += 4) {
      const point = path.getPointAtLength(at);
      const gap = Math.hypot(point.x - x, point.y - y);
      if (gap < closest) [best, closest] = [at, gap];
    }
    return best;
  };
  const joints = [...svg.querySelectorAll(".joints rect")].map((joint) => {
    const box = joint.getAttribute.bind(joint);
    return distanceTo(
      +box("x") + box("width") / 2,
      +box("y") + box("height") / 2,
    );
  });
  const end = distanceTo(+ball.getAttribute("cx"), +ball.getAttribute("cy"));
  return { path, ball, joints, end };
}

function send(button) {
  cancelAnimationFrame(frame);
  const stop = stages.findIndex(
    (stage) => stage.dataset.stage === button.dataset.stop,
  );
  for (const other of changes)
    other.setAttribute("aria-pressed", String(other === button));
  for (const stage of stages) stage.classList.remove("stopped");
  for (const { ball } of pipes) ball.classList.remove("stuck");
  result.textContent = "";

  const place = (progress) => {
    for (const { path, ball, joints, end } of pipes) {
      // Rest just before the joint, so a stopped ball stays visible.
      const target = stop < 0 ? end : joints[stop] - 42;
      const point = path.getPointAtLength(target * progress);
      ball.setAttribute("cx", point.x);
      ball.setAttribute("cy", point.y);
    }
  };
  const finish = () => {
    place(1);
    result.textContent = button.dataset.result;
    if (stop < 0) return;
    stages[stop].classList.add("stopped");
    for (const { ball } of pipes) ball.classList.add("stuck");
  };
  if (calm.matches) return finish();

  const duration = 700 + 350 * (stop < 0 ? stages.length : stop);
  let start;
  const step = (now) => {
    start ??= now;
    const progress = (now - start) / duration;
    if (progress >= 1) return finish();
    place(progress);
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

for (const button of changes)
  button.addEventListener("click", () => send(button));

// Show how long each stage really took in the run that published this page.
// If GitHub can't be reached the pipe simply goes without times.
async function showTimes() {
  const { repo, run } = document.body.dataset;
  if (!run) return;
  const response = await fetch(
    `https://api.github.com/repos/${repo}/actions/runs/${run}/jobs`,
  );
  if (!response.ok) return;
  const { jobs } = await response.json();
  for (const stage of stages) {
    const job = jobs.find(({ name }) => name === stage.dataset.stage);
    if (job?.conclusion !== "success") continue;
    const seconds = Math.round(
      (new Date(job.completed_at) - new Date(job.started_at)) / 1000,
    );
    stage.querySelector(".time").textContent = `Passed in ${seconds} s`;
  }
}
showTimes().catch(() => {});
