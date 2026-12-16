// Confirms the live counter runs the commit we just shipped and can read its database.
// It only reads, so it never adds to the totals.
// Usage: node services/glow/smoke.mjs <url> <commit>
import { setTimeout as wait } from "node:timers/promises";

const [url, commit] = process.argv.slice(2);
if (!url || !commit) {
  console.error("Usage: node services/glow/smoke.mjs <url> <commit>");
  process.exit(2);
}
const attempts = Number(process.env.SMOKE_ATTEMPTS || 18);

async function get(path) {
  const response = await fetch(new URL(path, url), {
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response;
}

for (let attempt = 1; ; attempt++) {
  try {
    const live = await (await get("/version")).text();
    if (live !== commit)
      throw new Error(`it is running ${live}, expected ${commit}`);
    const { delays, estimate } = await (await get("/experiment")).json();
    if (
      delays?.length !== 2 ||
      !(estimate >= delays[0] && estimate <= delays[1])
    ) {
      throw new Error("/experiment doesn't make sense");
    }
    console.log(`${url} is running ${commit}`);
    break;
  } catch (error) {
    console.log(`Attempt ${attempt} of ${attempts}: ${error.message}`);
    if (attempt >= attempts) process.exit(1);
    await wait(10_000);
  }
}
