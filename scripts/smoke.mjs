// Visits a published site and confirms it is serving the commit we just shipped.
// Usage: node scripts/smoke.mjs <url> <commit>
import { setTimeout as wait } from "node:timers/promises";

const [url, commit] = process.argv.slice(2);
if (!url || !commit) {
  console.error("Usage: node scripts/smoke.mjs <url> <commit>");
  process.exit(2);
}
const attempts = Number(process.env.SMOKE_ATTEMPTS || 18);
const get = (page) =>
  fetch(new URL(`${page}?smoke=${Date.now()}`, url), {
    signal: AbortSignal.timeout(10_000),
  });

async function check() {
  const build = await get("build.json");
  if (!build.ok) throw new Error(`build.json answered ${build.status}`);
  const live = (await build.json()).commit;
  if (live !== commit)
    throw new Error(`the site is serving ${live}, expected ${commit}`);

  const home = await get("");
  if (!home.ok) throw new Error(`the home page answered ${home.status}`);
  if (!(await home.text()).includes(commit.slice(0, 7))) {
    throw new Error("the home page doesn't show the new commit");
  }
  const missing = await get("no-such-page");
  if (missing.status !== 404)
    throw new Error(`a missing page answered ${missing.status}, not 404`);
}

// A new release can take a little while to reach every server.
for (let attempt = 1; ; attempt++) {
  try {
    await check();
    console.log(`${url} is serving ${commit}`);
    break;
  } catch (error) {
    console.log(`Attempt ${attempt} of ${attempts}: ${error.message}`);
    if (attempt >= attempts) process.exit(1);
    await wait(10_000);
  }
}
