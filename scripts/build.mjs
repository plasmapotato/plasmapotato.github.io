// Turns src/ and content/ into dist/. Fails if a page links to something that isn't there.
import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const FONTS = ["unbounded", "figtree"];

const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

function currentCommit() {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "local";
  }
}

/** What this build is: printed on the page, and written to build.json for the smoke test. */
export function releaseInfo(env = process.env, now = new Date()) {
  return {
    commit: env.GITHUB_SHA || currentCommit(),
    repo: env.GITHUB_REPOSITORY || "plasmapotato/plasmapotato.github.io",
    runId: env.GITHUB_RUN_ID || "",
    runNumber: env.GITHUB_RUN_NUMBER || "",
    builtAt: now.toISOString(),
  };
}

function releaseLine({ commit, repo, runId, runNumber, builtAt }) {
  const date = new Date(builtAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const short = escape(commit.slice(0, 7));
  if (!runId)
    return `You’re looking at a local build of ${short}, made on ${date}.`;
  const url = `https://github.com/${escape(repo)}`;
  return (
    `You’re looking at commit <a href="${url}/commit/${escape(commit)}">${short}</a>, built on ` +
    `${date} by <a href="${url}/actions/runs/${escape(runId)}">pipeline run ${escape(runNumber)}</a>.`
  );
}

/** {{key}} is escaped. {{{key}}} is markup made in this file. */
export function render(template, values) {
  const lookup = (key) => {
    if (!(key in values)) throw new Error(`Nothing to fill in for "${key}"`);
    return values[key];
  };
  return template.replace(/\{\{\{(\w+)\}\}\}|\{\{(\w+)\}\}/g, (_, raw, text) =>
    raw ? lookup(raw) : escape(lookup(text)),
  );
}

/** Lists links to files or sections that don't exist in the built site. */
export async function brokenLinks(directory) {
  const files = new Set(
    (await readdir(directory, { recursive: true })).map((file) =>
      file.split(path.sep).join("/"),
    ),
  );
  const broken = [];
  for (const page of [...files].filter((file) => file.endsWith(".html"))) {
    const html = await readFile(path.join(directory, page), "utf8");
    for (const [, link] of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
      if (/^(https:|mailto:)/.test(link)) continue;
      const { pathname, hash } = new URL(link, `https://site.invalid/${page}`);
      const target =
        pathname.slice(1) + (pathname.endsWith("/") ? "index.html" : "");
      const found =
        files.has(target) &&
        (!hash ||
          (await readFile(path.join(directory, target), "utf8")).includes(
            `id="${hash.slice(1)}"`,
          ));
      if (!found) broken.push(`${page} links to ${link}`);
    }
  }
  return broken;
}

export async function build({
  out = path.join(root, "dist"),
  release = releaseInfo(),
} = {}) {
  const site = JSON.parse(
    await readFile(path.join(root, "content/site.json"), "utf8"),
  );
  const values = {
    ...site,
    repo: release.repo,
    owner: release.repo.split("/")[0],
    runId: release.runId,
    release: releaseLine(release),
    firstResult: site.changes[0].result,
    changeButtons: site.changes
      .map(
        ({ label, stopsAt, result }, i) =>
          `<button type="button" aria-pressed="${i === 0}" data-stop="${escape(stopsAt ?? "")}" data-result="${escape(result)}">${escape(label)}</button>`,
      )
      .join(""),
    stageItems: site.stages
      .map(
        ({ name, does }) =>
          `<li data-stage="${escape(name)}"><h3>${escape(name)}</h3>${escape(does)}<span class="time"></span></li>`,
      )
      .join(""),
    principleItems: site.principles
      .map(
        ({ title, text, file }) =>
          `<li><h3>${escape(title)}</h3><p>${escape(text)}</p><a href="https://github.com/${escape(release.repo)}/blob/main/${escape(file)}">${escape(file)}</a></li>`,
      )
      .join(""),
  };

  await rm(out, { recursive: true, force: true });
  await mkdir(path.join(out, "fonts"), { recursive: true });
  for (const file of await readdir(path.join(root, "src"))) {
    const from = path.join(root, "src", file);
    if (file.endsWith(".html")) {
      await writeFile(
        path.join(out, file),
        render(await readFile(from, "utf8"), values),
      );
    } else {
      await cp(from, path.join(out, file));
    }
  }
  for (const font of FONTS) {
    await cp(
      path.join(
        root,
        `node_modules/@fontsource-variable/${font}/files/${font}-latin-wght-normal.woff2`,
      ),
      path.join(out, `fonts/${font}.woff2`),
    );
  }
  await writeFile(
    path.join(out, "build.json"),
    JSON.stringify(release, null, 2) + "\n",
  );

  const broken = await brokenLinks(out);
  if (broken.length) throw new Error(`Broken links:\n  ${broken.join("\n  ")}`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    console.log(`Built ${path.relative(root, await build())}/`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
