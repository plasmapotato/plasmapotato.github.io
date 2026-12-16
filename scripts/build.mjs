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

const tags = (names) =>
  `<ul class="tags">${names.map((n) => `<li>${escape(n)}</li>`).join("")}</ul>`;

function projectGroups(projects) {
  return [...Map.groupBy(projects, ({ group }) => group)]
    .map(
      ([group, items]) =>
        `<section class="projects"><h2>${escape(group)}</h2><ul>${items
          .map(
            ({ title, art, text, tags: names, link, linkText }) =>
              `<li><img src="/art/${escape(art)}.svg" alt="" width="480" height="280">` +
              `<h3>${escape(title)}</h3><p>${escape(text)}</p>${tags(names)}` +
              (link
                ? `<a href="${escape(link)}">${escape(linkText)}</a>`
                : "") +
              "</li>",
          )
          .join("")}</ul></section>`,
    )
    .join("");
}

/** No button without something to copy. With neither, pages leave the contact bar out. */
const contactButton = (channel, value) =>
  value
    ? `<button type="button" data-channel="${channel}" data-value="${escape(value)}">${channel === "email" ? "Email" : "Phone"} <span>${escape(value)}</span></button>`
    : "";

export async function build({
  out = path.join(root, "dist"),
  release = releaseInfo(),
  experimentUrl = process.env.EXPERIMENT_URL,
  contact,
} = {}) {
  const site = JSON.parse(
    await readFile(path.join(root, "content/site.json"), "utf8"),
  );
  const experiment = experimentUrl ?? site.experimentUrl;
  const { email, phone } = contact ?? site.contact;
  const reachable = Boolean(email || phone);
  const values = {
    ...site,
    repo: release.repo,
    owner: release.repo.split("/")[0],
    runId: release.runId,
    release: releaseLine(release),
    experimentUrl: experiment,
    experimentOrigin: experiment && new URL(experiment).origin,
    countingStatus: !reachable
      ? "The experiment hasn’t started, because the contact buttons aren’t on the site yet. Nothing is counted."
      : experiment
        ? "The experiment is running."
        : "The counter isn’t switched on yet. For now nothing is counted, and the buttons light up after 30 seconds for everyone.",
    reachMe: reachable ? "with the buttons below" : "through GitHub",
    contactButtons:
      contactButton("email", email) + contactButton("phone", phone),
    projectGroups: projectGroups(site.projects),
    aboutText: site.about.map((text) => `<p>${escape(text)}</p>`).join(""),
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
  const layout = await readFile(path.join(root, "src/_layout.html"), "utf8");
  const contactBar = reachable
    ? render(
        await readFile(path.join(root, "src/_contact.html"), "utf8"),
        values,
      )
    : "";
  const contactScript = reachable
    ? `<script type="module" src="/contact.js"></script>`
    : "";
  for (const [file, { title, description, script }] of Object.entries(
    site.pages,
  )) {
    const body = render(
      await readFile(path.join(root, "src", file), "utf8"),
      values,
    );
    const pageScript = script
      ? `<script type="module" src="${escape(script)}"></script>`
      : "";
    await writeFile(
      path.join(out, file),
      render(layout, {
        ...values,
        title,
        description,
        pageScript,
        contactScript,
        contactBar,
        body,
      }).replace(/[ \t]+$/gm, ""),
    );
  }
  for (const file of await readdir(path.join(root, "src"))) {
    if (file.endsWith(".html")) continue;
    await cp(path.join(root, "src", file), path.join(out, file), {
      recursive: true,
    });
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
