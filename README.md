# BenDi's website

[![Pipeline](https://github.com/plasmapotato/plasmapotato.github.io/actions/workflows/pipeline.yml/badge.svg)](https://github.com/plasmapotato/plasmapotato.github.io/actions/workflows/pipeline.yml)

Projects by Benjamin Dinh, on a site that is a project too: <https://plasmapotato.github.io>

## The pipeline

| Stage        | What it proves                                                      | Pull request | `main` |
| ------------ | ------------------------------------------------------------------- | ------------ | ------ |
| Check        | Formatting and unit tests                                           | Yes          | Yes    |
| Build        | The site builds, with valid HTML and working internal links         | Yes          | Yes    |
| Browser test | It works and is accessible on phone and desktop, in light and dark  | Yes          | Yes    |
| Deploy       | Publishes the package the browser tests used, without rebuilding it |              | Yes    |
| Smoke test   | The public site is serving the commit that was just deployed        |              | Yes    |

It is all in [`pipeline.yml`](.github/workflows/pipeline.yml).

## A/B testing my portfolio

The contact buttons light up after a delay, and a Bayesian A/B test keeps adjusting that delay.

| Part                                     | Language   | What it does                                                                         |
| ---------------------------------------- | ---------- | ------------------------------------------------------------------------------------ |
| [`services/glow`](services/glow)         | Rust, SQL  | Counts anonymous totals and decides when to move. Runs on Cloudflare Workers with D1 |
| [`analysis`](analysis)                   | Python     | Checks the maths independently, simulates the rules, reports on real totals          |
| [`src/contact.js`](src/contact.js)       | JavaScript | The buttons, the glow and the comparison                                             |
| [`src/experiment.js`](src/experiment.js) | JavaScript | The simulator on the explainer page                                                  |

All of them are tested against [the same cases](services/glow/fixtures/cases.json), in
[`experiment.yml`](.github/workflows/experiment.yml) and the main pipeline.

The site finds the service through `experimentUrl` in [`content/site.json`](content/site.json). Leave it
empty to switch counting off. When a change reaches `main`, [`experiment.yml`](.github/workflows/experiment.yml) tests the
service, deploys that same build, and checks the live version. Anyone can send it made-up clicks, so treat the result as a demonstration.

## Making a change

1. Create a branch and edit. The words are in [`content/site.json`](content/site.json), the page is in [`src/`](src).
2. Open a pull request and wait for the checks.
3. Merge it. The new version goes live by itself.

**Adding a project:** add it to `projects` in [`content/site.json`](content/site.json). It becomes a piece on the board, and its
`story` becomes a page. Give it a `link` instead if it already has one.

**Undoing a change:** run `git revert <commit>` on a branch and merge that the same way.

If the smoke test fails, the new files may already be public. Look at the run, then revert if needed.

## Running it locally

Needs Node 24 (`nvm install` picks it up from `.nvmrc`).

```sh
npm ci
npm start                # build, then serve at http://localhost:4173
npm run check            # formatting, HTML and unit tests
npx playwright install chromium
npm run test:browser     # tests whatever is in dist/
```
