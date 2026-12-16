// Keeps the page honest: what it says about the pipeline has to match the pipeline.
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { test } from "node:test";

const read = (file) => readFile(new URL(`../${file}`, import.meta.url), "utf8");
const workflow = await read(".github/workflows/pipeline.yml");
const site = JSON.parse(await read("content/site.json"));
const stages = site.stages.map(({ name }) => name);

test("the pipe on the page has the same stages, in order, as the workflow", () => {
  const jobs = [...workflow.matchAll(/^ {4}name: (.+)$/gm)].map(
    ([, name]) => name,
  );
  assert.deepEqual(stages, jobs);
});

test("every example change stops at a real stage", () => {
  for (const { label, stopsAt } of site.changes) {
    assert.ok(stopsAt === null || stages.includes(stopsAt), label);
  }
});

test("every file the page points to exists", async () => {
  for (const { file } of site.principles)
    await access(new URL(`../${file}`, import.meta.url));
});

test("outside actions are pinned to exact commits", async () => {
  const all = workflow + (await read(".github/workflows/experiment.yml"));
  const uses = [...all.matchAll(/uses: (\S+)/g)].map(([, action]) => action);
  assert.ok(uses.length > 0);
  for (const action of uses) assert.match(action, /@[0-9a-f]{40}$/);
});
