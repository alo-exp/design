# The Ālo Labs site kit

Every Ālo Labs project gets the same website: a landing page, Docs and Help written in Markdown, search, a 404 page, a social preview and a GitHub Pages deploy. The kit builds all of it from a few files the project owns, so a new site costs a configuration file, a landing page and some Markdown, and every site stays consistent with the house design system in this repository.

The kit is the `alo-site` command (`kit/bin/alo-site.mjs`), the build engine (`kit/engine/`), the page layouts (`kit/layouts/`), the search and docs script (`kit/client/docs.js`), the shared test suites (`kit/suites/`) and the scaffold (`kit/template/`). The house CSS, the house script, the fonts and the favicon come from `css/` and `assets/` in this repository. Nothing is copied into a site: a site depends on the kit at a pinned version, and the build reads everything from there.

Building a site with a coding agent? Give it [`AGENT-PROMPT.md`](AGENT-PROMPT.md): a step-by-step brief for the best site the kit can make, from reading the house style to shipping.

- [Create a site](#create-a-site)
- [What the site owns](#what-the-site-owns)
- [Configuration reference](#configuration-reference)
- [Content contract](#content-contract)
- [Build, preview and the social preview](#build-preview-and-the-social-preview)
- [Deploy on GitHub Pages](#deploy-on-github-pages)
- [Custom domain](#custom-domain)
- [Upgrade](#upgrade)
- [Doctor](#doctor)
- [Tests](#tests)

## Create a site

You need Node.js 22 or later. From the root of the project's repository, with the plugin installed (or this repository checked out):

```sh
node "${CLAUDE_PLUGIN_ROOT}/kit/bin/alo-site.mjs" create site --name "Sample" --repo https://github.com/alo-exp/sample
```

`alo-site create <dir>` writes a new site into `<dir>`, which must not exist or be empty. It takes these options:

| Option | Meaning |
| --- | --- |
| `--name` | The project's name as it is written on the site. Required. |
| `--repo` | The GitHub repository, `https://github.com/<owner>/<name>`. Required. |
| `--slug` | Lowercase kebab-case. The visitor's theme choice is stored under `<slug>-theme`. Default: the name, in kebab-case. |
| `--tagline` | One line under the name. |
| `--description` | One or two sentences for search results and link previews. |
| `--domain` | A custom domain such as `docs.example.org`. Writes `CNAME`. |
| `--site-dir` | The site folder's path from the repository root. Default: `site` when `<dir>` is called `site`, otherwise `.` (the folder is the repository root). |
| `--agent-brief` | Where `AGENTS.md` and `CLAUDE.md` go: `root` (the default) or `site`, the site folder. Use `site` when the repository root already has its own `AGENTS.md` or `CLAUDE.md`. Writes `agentBrief: site` into `site.config.yaml`. |

It writes the sample site into `<dir>`, and three files at the repository root, found from `<dir>` and `--site-dir`: the Pages workflow at `.github/workflows/pages.yml`, the agent brief `AGENTS.md` (the [agent prompt](AGENT-PROMPT.md) under a notice that says where the site is), and `CLAUDE.md`, a one-line file that imports `AGENTS.md` for Claude Code. It does not run git, create the repository, enable Pages or run npm; those are yours. It refuses a non-empty folder, and a workflow, `AGENTS.md` or `CLAUDE.md` that already exists at the root, and writes nothing in that case. When the repository already has its own `AGENTS.md` or `CLAUDE.md` at the root, pass `--agent-brief site`: the brief and `CLAUDE.md` then go into the site folder, where Claude Code and Codex read them when they work on the site, and the root files are left alone. The workflow still goes to the root.

Then:

1. `cd site && npm install`. This fetches `alo-design` at the tag `github:alo-exp/design#v0.3.2` that `package.json` pins, so that tag has to exist on GitHub. Commit the `package-lock.json` it writes; the workflow runs `npm ci`.
2. Edit `site.config.yaml`, `landing.html` and `content/`.
3. Run `npm run og` to draw `og.png` from your name and headline. The scaffold ships a placeholder so the first build works.
4. Run `npm test`, `npm run build` and `npm run test:browser`. The first time, `npx playwright install chromium`.
5. Commit and push, and in the repository's Settings > Pages choose "GitHub Actions" as the source.

`npm run preview` builds the site and serves it at the path of its `url`, as Pages would.

## What the site owns

A site owns only what makes it that project's site:

| File | What it holds |
| --- | --- |
| `site.config.yaml` | The name, links, sections and the rest of the [configuration](#configuration-reference). |
| `content/**` | The Docs and Help pages, in Markdown, under the [content contract](#content-contract). |
| `landing.html` | The sections inside `<main>` of the landing page. Draw the hero diagram inside `.hero-visual`. |
| `project.css` | Layout for the landing page and its diagram, written with the house tokens. No colours. Optional. |
| `project.js` | Script for the landing page, loaded after the house script. Optional. |
| `og.png` | The social preview, 1200 by 630, committed. |

`landing.html` may use these values, written `{{name}}`: `asset`, `root`, `version`, `name`, `slug`, `tagline`, `description` and `repo`. A value that does not exist fails the build. `<!-- scene -->` and `<!-- /scene -->` around the hero diagram put the same diagram on the social preview.

The scaffold also writes `package.json`, `tests/site.test.js`, `e2e/site.spec.js` and `.gitignore` once; after that they are the site's to edit.

The kit owns everything else, and the build adds it: the page layouts and partials (header, footer, Docs pages, 404), the house CSS and script, the fonts, the favicon, the search script, the sitemap, `robots.txt` and `CNAME`. A site never holds a copy of one of these. Four files in a site are managed: the kit renders them from `site.config.yaml` (and, for `AGENTS.md`, from the prompt), and [doctor](#doctor) fails when they are edited:

- `content/CONTRACT.md`, the content contract for the site's contributors;
- `playwright.config.js`;
- `.github/workflows/pages.yml`, at the repository root;
- `AGENTS.md`, at the repository root, or in the site folder with `agentBrief: site`: the [agent prompt](AGENT-PROMPT.md) under a notice that says where the site is and how to read it.

`CLAUDE.md`, beside `AGENTS.md`, is written once and is the team's after that. It imports `AGENTS.md` with the line `@AGENTS.md`, which is how Claude Code reads the brief, and [doctor](#doctor) fails only when that line is missing. Keep your own notes for coding agents in `CLAUDE.md`, below the import.

The accent is the house accent, the same in every project. The configuration has no colour or accent setting, a colour-like key is rejected with a message that says so, and `project.css` may not hold a colour value or redefine a house token.

## Configuration reference

`site.config.yaml` is validated when it is read. An unknown key is an error, every problem is listed at once, and each message names the key. This is every key:

```yaml
kit: 0.3.2                  # the kit version the site is on
name: Sample
slug: sample                # theme key "sample-theme"
tagline: A sample project
description: What it does, for search results and link previews.
stage: alpha                # alpha | beta | stable
version: 1.2.3              # or { file: ../package.json, key: version }
repo: https://github.com/alo-exp/sample
branch: main
siteDir: site
agentBrief: root            # root | site: where AGENTS.md and CLAUDE.md go
license: MIT                # named in the footer and the landing page's closing line
url: https://alo-exp.github.io/sample/
domain: sample.alolabs.dev
nav:
  - { label: How it works, href: "#how" }
cta: { label: Install Sample, href: "#install" }
footer:
  - { label: Changelog, href: https://github.com/alo-exp/sample/blob/main/CHANGELOG.md }
sections:
  - { id: docs, label: Docs, summary: How Sample is built and why. }
  - { id: help, label: Help, summary: How to install and use Sample. }
externalDocs:
  - file: docs/next/vision.md
    section: docs
    slug: vision
    title: Vision
    group: Plans
    order: 50
    summary: Where Sample is going.
    keywords: [vision, plan, roadmap]
    notice: Plan for the next version. Not yet shipped.
og: { headline: "Sample, *fast* and small", subline: A sample project. }
allowedHosts: [github.com, alolabs.dev]
```

| Key | Meaning |
| --- | --- |
| `kit` | Required. The kit version the site was made for. It must equal the installed kit; [doctor](#doctor) checks it and [upgrade](#upgrade) moves it. |
| `name` | Required. At most 60 characters. |
| `slug` | Required. Lowercase kebab-case. Names the theme key `<slug>-theme`. |
| `tagline`, `description` | Required. Used in the page title, link previews and search results. |
| `stage` | Required. `alpha` or `beta` shows a badge after the wordmark; `stable` shows none. |
| `version` | Required. A literal `x.y.z`, or a map with a `file` (a JSON file, relative to the site folder) and a `key` (the key that holds the version), as in `{ file: ../package.json, key: version }`. It is shown on every page. |
| `repo` | Required. `https://github.com/<owner>/<name>`. Edit links, the footer and the releases link come from it. |
| `branch` | The branch edit links and the deploy use. Default `main`. |
| `siteDir` | The site folder's path from the repository root. Default `site`; `.` when the site is the repository. |
| `agentBrief` | Where the agent brief `AGENTS.md` and the `CLAUDE.md` that imports it live: `root`, the repository root (the default), or `site`, the site folder. Choose `site` when the repository keeps its own `AGENTS.md` or `CLAUDE.md` at the root. Create, upgrade, doctor and the workflow follow it. |
| `license` | The licence the site names, as in "MIT licensed" in the footer and on the landing page. Default `MIT`. At most 40 characters: letters, digits, spaces, dots, plus signs and hyphens, such as `Apache-2.0` or `BUSL 1.1`. |
| `url` | Where the site is served. Default: `https://<domain>/` when `domain` is set, otherwise `https://<owner>.github.io/<name>/`. The `SITE_URL` environment variable, or `--url`, overrides it at build time. |
| `domain` | A bare host name. When set, the build writes `CNAME`. |
| `nav` | Header links, each `label` and `href`. An `href` is an in-page anchor such as `#how`, an `https://` URL or a path on the site. |
| `cta` | The header button, `label` and `href`. Default: `Install <name>` pointing at `#install`. |
| `footer` | Extra footer links, `label` and `href`. The footer always has the sections, the repository and the releases. |
| `sections` | The sections of the content, two to four, each with an `id` (the folder under `content/` and the URL), a `label` and a `summary`. Default: `docs` and `help`. Each section's search offers the next one. |
| `externalDocs` | Markdown that lives elsewhere in the repository and is published as a page. Each has a `file` (from the repository root), a `section`, a `slug`, a `title`, an `order`, a `summary`, 3 to 12 `keywords`, and optionally a `group` and a `notice` (a status note such as "plan, not shipped"). |
| `og` | The social preview's `headline` (one word may be highlighted with `*word*`; default: the tagline) and `subline`. |
| `allowedHosts` | Hosts the landing page, header and footer may link to, besides the repository's host and `alolabs.dev`. Default `github.com` and `alolabs.dev`. A content page may cite any `https://` source in a text link; the build adds `rel="noopener"`. |

## Content contract

Pages live in `content/<section>/**/*.md` and become `/<section>/<path>/`. A page starts with YAML frontmatter, `title`, `summary`, `order` and `keywords` (3 to 12 search terms), and optionally `group`. The title is the page's h1, so a page has no `#` heading; sections start at `##`. File names are lowercase kebab-case, `index.md` is the section's landing page (a section without one gets a generated list), and there is no raw HTML and no image.

Links to another page are relative `.md` paths with an optional anchor, such as `[quick start](../help/quick-start.md#install)`. The build rewrites them and fails on a missing page or heading, a link that is not `https://`, or a heading id that does not exist. The full rules, rendered for the site's own sections and external sources, are in the site's `content/CONTRACT.md`, which the kit manages.

## Build, preview and the social preview

Run these in the site folder, or pass `--site <dir>`:

| Command | What it does |
| --- | --- |
| `alo-site build` | Reads and checks everything, then writes `dist/`. Nothing is written if anything is wrong. |
| `alo-site preview` | Builds, then serves at the path of the site's `url`, on `--port` (default `$PORT`, then 4173). |
| `alo-site og` | Draws `og.png` from the house CSS, the brand, `og.headline` and `og.subline`. |

Options: `--out <dir>` (default `dist`), `--url <https url>` (default `$SITE_URL`, then the configuration's `url`), `--content <dir>` and `--external-root <dir>`. The scaffold wires these as `npm run build`, `npm run preview` and `npm run og`.

The build makes one hashed stylesheet (fonts, house tokens, house CSS, then `project.css`), the house script, `project.js` on the landing page, one hashed search index per section, the sitemap and `robots.txt`. It fails when `og.png` is missing or is not a 1200 by 630 PNG. Drawing `og.png` needs Chromium: Playwright's own, or the one named by `ALO_SITE_CHROMIUM`. The PNG is committed so that builds stay offline.

## Deploy on GitHub Pages

The workflow at `.github/workflows/pages.yml` is rendered from the configuration. It runs on pushes to the branch and on pull requests that touch the site folder, any `externalDocs` source folder, the version file, `AGENTS.md` (when it is at the root) or the workflow itself. Pull requests build and test but never deploy; only the branch deploys.

The build job runs `npm ci`, `npm test`, `npm run build` with `SITE_URL` set by `actions/configure-pages` (so the build knows the real address, including a custom domain; a pull request skips that lookup, because it may lack Pages access, and builds for the configured `url`), installs Chromium, runs `npm run test:browser` and uploads `dist`. A failed browser run keeps its screenshots for a day. Every action is pinned to a commit, JavaScript actions run on Node 24 (`FORCE_JAVASCRIPT_ACTIONS_TO_NODE24`), and no step is allowed to fail quietly with `continue-on-error`.

For this to work:

1. Commit `package-lock.json`, because the workflow runs `npm ci`.
2. The repository must be reachable for `github:alo-exp/design#v0.3.2` to install: public, or with a token. The tag in `package.json` must exist.
3. In Settings > Pages choose "GitHub Actions" as the source.

## Custom domain

Set `domain: docs.example.org` in `site.config.yaml`. The build writes `CNAME`, and the default `url` becomes `https://docs.example.org/`. Point the domain's DNS at GitHub Pages (a `CNAME` record to `<owner>.github.io` for a subdomain), then add the domain in Settings > Pages and enable HTTPS. The site is then served from the domain root; the shared tests check both the project path and the domain root on every run.

## Upgrade

```sh
npx alo-site upgrade 0.3.2
npm install
npx alo-site upgrade 0.3.2
npm test && npm run build && npm run test:browser
```

`upgrade <version>` bumps the `alo-design` pin in `package.json` and `kit:` in `site.config.yaml`, keeping the comments around them. It never runs npm. The managed files are rendered by the kit that is installed, so they are rewritten when the installed kit is the version you asked for: run `npm install`, then `upgrade` again. Running `upgrade` with the version you are already on rewrites the managed files after a change to the configuration, for example to the sections or to `externalDocs`. `CLAUDE.md` is written only when it is missing; a `CLAUDE.md` that exists is never changed.

## Doctor

`alo-site doctor` (`npm run doctor`) reports drift from the installed kit and exits 1 when it finds any:

- a managed file (`content/CONTRACT.md`, `playwright.config.js`, `.github/workflows/pages.yml`, `AGENTS.md`) that is missing or differs from the kit's rendering;
- a `CLAUDE.md` beside `AGENTS.md` that is missing, or that does not import `AGENTS.md` with a line `@AGENTS.md`. The rest of `CLAUDE.md` is the team's and is not compared. With `agentBrief: site`, the root's own `AGENTS.md` and `CLAUDE.md` are not checked at all;
- a copy of a house file in the site: any file with the same bytes as a file in `css/`, `assets/`, `kit/layouts/` or `kit/client/`, or with the name of one of the house CSS and script files;
- a colour literal in `project.css` (a hex value, an `rgb`, `hsl` or `oklch` function and the like, or a colour name on a colour property), or a house token redefined there;
- `kit:` in `site.config.yaml`, or the `alo-design` pin in `package.json`, that is not the installed kit's version.

The scaffolded `tests/site.test.js` runs the same check through `doctorSuite`, so `npm test` and the workflow fail on drift.

## Tests

The kit ships the checks every site runs, so the house rules are tested the same way everywhere. A site's `tests/site.test.js` calls them with `siteDir` and nothing else:

```js
import { doctorSuite, unitSuite } from 'alo-design/site/unit';

const siteDir = `${import.meta.dirname}/..`;
unitSuite({ siteDir });
doctorSuite({ siteDir });
```

`unitSuite` builds the site for a project path and for a domain root and checks the output: the deployable file set, hashed assets, every link and anchor, canonical and Open Graph addresses, the sitemap, `robots.txt` and `CNAME`, a search index per section, no request to another host, no `prefers-color-scheme`, and light as the default. `doctorSuite` runs the [doctor](#doctor).

`e2eSuite` opens the built site in Chromium, again at both addresses: the landing page, every section, a Docs page and the 404 page, in light and dark at 360, 768 and 1440 px, with no sideways scroll, no console error and no request that leaves the origin, then the theme toggle, install tabs, the folding page list and search (a typo, the keyboard, a heading's anchor). It takes Playwright's own `test` and `expect`, so there is one Playwright in the site, and `e2e/site.spec.js` is three lines:

```js
import { expect, test } from '@playwright/test';
import { e2eSuite } from 'alo-design/site/e2e';
e2eSuite({ test, expect, siteDir: `${import.meta.dirname}/..` });
```

Chromium is Playwright's own; set `ALO_SITE_CHROMIUM` to use another.
