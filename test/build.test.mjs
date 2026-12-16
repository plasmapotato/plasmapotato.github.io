import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { brokenLinks, build, releaseInfo, render } from "../scripts/build.mjs";

const release = releaseInfo(
  {
    GITHUB_SHA: "abc1234def5678",
    GITHUB_REPOSITORY: "someone/site",
    GITHUB_RUN_ID: "99",
    GITHUB_RUN_NUMBER: "7",
  },
  new Date("2026-01-02T03:04:05Z"),
);
let out;

before(async () => {
  out = await mkdtemp(path.join(tmpdir(), "site-"));
  await build({ out, release });
});
after(() => rm(out, { recursive: true, force: true }));

test("the page says which commit and run it came from", async () => {
  const html = await readFile(path.join(out, "pipeline.html"), "utf8");
  assert.match(html, /someone\/site\/commit\/abc1234def5678">abc1234</);
  assert.match(html, /actions\/runs\/99">pipeline run 7</);
  assert.match(html, /2 January 2026/);
});

test("build.json carries the full commit for the smoke test", async () => {
  const info = JSON.parse(await readFile(path.join(out, "build.json"), "utf8"));
  assert.equal(info.commit, "abc1234def5678");
});

test("content is escaped", () => {
  assert.equal(
    render("{{x}}", { x: '<b a="1">' }),
    "&lt;b a=&quot;1&quot;&gt;",
  );
});

test("a missing value fails the build", () => {
  assert.throws(() => render("{{nope}}", {}), /nope/);
});

test("links to missing pages and sections are caught", async () => {
  assert.deepEqual(await brokenLinks(out), []);
  const page = path.join(out, "extra.html");
  await writeFile(
    page,
    '<a href="/gone.html">a</a><a href="/#nowhere">b</a><a href="/pipeline.html#try">c</a>',
  );
  assert.deepEqual(await brokenLinks(out), [
    "extra.html links to /gone.html",
    "extra.html links to /#nowhere",
  ]);
  await rm(page);
});

test("the contact bar is left out when there is nothing to copy", async () => {
  const page = path.join(out, "index.html");
  await build({ out, release, contact: { email: "", phone: "" } });
  assert.doesNotMatch(await readFile(page, "utf8"), /data-channel|contact\.js/);
  await build({ out, release, contact: { email: "a@example.com", phone: "" } });
  const html = await readFile(page, "utf8");
  assert.match(html, /data-channel="email"/);
  assert.doesNotMatch(html, /data-channel="phone"/);
});
