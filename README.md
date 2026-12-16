# Bendi's website

[![Pipeline](https://github.com/plasmapotato/plasmapotato.github.io/actions/workflows/pipeline.yml/badge.svg)](https://github.com/plasmapotato/plasmapotato.github.io/actions/workflows/pipeline.yml)

A personal website that shows visitors the CI/CD pipeline that publishes it: <https://plasmapotato.github.io>

## The pipeline

| Stage        | What it proves                                                      | Pull request | `main` |
| ------------ | ------------------------------------------------------------------- | ------------ | ------ |
| Check        | Formatting, valid HTML, unit tests                                  | Yes          | Yes    |
| Build        | The site builds and every internal link works                       | Yes          | Yes    |
| Browser test | It works and is accessible on phone and desktop, in light and dark  | Yes          | Yes    |
| Deploy       | Publishes the package the browser tests used, without rebuilding it |              | Yes    |
| Smoke test   | The public site is serving the commit that was just deployed        |              | Yes    |

It is all in [`pipeline.yml`](.github/workflows/pipeline.yml).

## Making a change

1. Create a branch and edit. The words are in [`content/site.json`](content/site.json), the page is in [`src/`](src).
2. Open a pull request and wait for the checks.
3. Merge it. The new version goes live by itself.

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
