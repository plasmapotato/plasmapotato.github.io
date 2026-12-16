// The contact buttons: copying, the glow, and the anonymous experiment that times it.
// Nothing is stored on the visitor's device, and only totals are kept on the server.
const DEFAULT_DELAY = 30;
const bar = document.querySelector(".contact");
const buttons = [...bar.querySelectorAll("button")];
const copied = bar.querySelector(".copied");
const toast = document.querySelector(".toast");
const service = document.body.dataset.experiment;
const optedOut =
  navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";

// Seconds this page has actually been on screen. Time in a background tab doesn't count.
let shown = 0;
let since = document.hidden ? null : performance.now();
const seconds = () =>
  (shown + (since === null ? 0 : performance.now() - since)) / 1000;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (since !== null) shown += performance.now() - since;
    since = null;
  } else {
    since = performance.now();
  }
});

let version = null; // { round, delay, early } once this page load has joined the experiment
let viewed = false;
let clicked = false;

const joining = join().catch(() => {});

async function join() {
  if (!service || optedOut) return;
  const response = await fetch(new URL("/experiment", service), {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return;
  const { round, delays } = await response.json();
  version = {
    round,
    delay: delays[Math.random() < 0.5 ? 0 : 1],
    early: delays[0],
  };

  // Everyone who saw this version gets the same tag. It isn't personal to a visitor.
  const email = buttons.find(({ dataset }) => dataset.channel === "email");
  if (!email) return;
  email.dataset.value = email.dataset.value.replace(
    "@",
    `+glow${version.delay}@`,
  );
  email.querySelector("span").textContent = email.dataset.value;
}

// A plain string body avoids a second, preflight request.
const send = (path, data) =>
  fetch(new URL(path, service), {
    method: "POST",
    body: JSON.stringify(data),
    keepalive: true,
  });

function tick() {
  if (clicked) return;
  const now = seconds();
  if (version && !viewed && now >= version.early) {
    viewed = true;
    send("/view", { round: version.round, delay: version.delay }).catch(
      () => {},
    );
  }
  if (now >= (version?.delay ?? DEFAULT_DELAY)) bar.classList.add("glow");
}
setInterval(tick, 250);

let hideCopied;
async function copy(button) {
  const { value } = button.dataset;
  let message = "Copied to clipboard";
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    message = `Couldn’t copy. It’s ${value}`;
  }
  clearTimeout(hideCopied);
  copied.textContent = message;
  hideCopied = setTimeout(() => (copied.textContent = ""), 5000);
}

async function report(channel, at) {
  await joining;
  if (!version) return;
  const response = await send("/click", {
    round: version.round,
    delay: version.delay,
    channel,
    seconds: at,
  });
  const comparison = response.ok && (await response.json());
  // The server sends nothing to compare with until enough people have clicked.
  if (comparison) showComparison(comparison, at);
}

function showComparison({ ranges, yours }, at) {
  const total = ranges.reduce((sum, count) => sum + count);
  const slower = ranges.slice(yours + 1).reduce((sum, count) => sum + count, 0);
  const label = (i) =>
    i === ranges.length - 1 ? "60 s or more" : `${i * 5} to ${i * 5 + 5} s`;
  toast.querySelector("h2").textContent = `You took ${Math.round(at)} seconds`;
  toast.querySelector("h2 + p").textContent =
    `That’s quicker than ${Math.round((slower / total) * 100)}% of the ${total} clicks from people who saw the same version.`;
  toast.querySelector(".bars").replaceChildren(
    ...ranges.map((count, i) => {
      const item = document.createElement("li");
      const fill = document.createElement("span");
      item.title = `${label(i)}: ${count}`;
      fill.style.height = `${(count / Math.max(...ranges)) * 100}%`;
      if (i === yours) item.className = "you";
      item.append(fill);
      return item;
    }),
  );
  toast.hidden = false;
}

toast.querySelector(".close").addEventListener("click", () => {
  toast.hidden = true;
});

for (const button of buttons) {
  button.addEventListener("click", () => {
    const at = seconds();
    tick(); // Count the view first if the glow was due this instant.
    copy(button);
    bar.classList.remove("glow");
    if (clicked) return;
    clicked = true;
    report(button.dataset.channel, at).catch(() => {});
  });
}
