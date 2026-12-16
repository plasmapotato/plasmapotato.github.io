import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import * as belief from "../src/belief.js";

const read = (file) =>
  readFile(new URL(`../services/glow/${file}`, import.meta.url), "utf8");

test("the simulator agrees with the cases the Rust and Python code are tested on", async () => {
  for (const { early, late, late_better } of JSON.parse(
    await read("fixtures/cases.json"),
  )) {
    const tally = ([clicks, views]) => ({ clicks, views });
    const got = belief.lateBetter(tally(early), tally(late));
    assert.ok(
      Math.abs(got - late_better) < 1e-6,
      `${early} vs ${late}: ${got}`,
    );
  }
});

test("the simulator uses the same rules as the service", async () => {
  const rust = await read("src/model.rs");
  for (const name of [
    "STEP",
    "MIN_VIEWS",
    "CONFIDENCE",
    "MIN_CENTRE",
    "MAX_CENTRE",
  ]) {
    const [, value] = rust.match(
      new RegExp(`const ${name}: \\w+ = ([\\d.]+);`),
    );
    assert.equal(belief[name], Number(value), name);
  }
});
