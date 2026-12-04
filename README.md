# Ālo Labs design system

The Ālo Labs design system, house style "Quiet dark": warm paper for every visitor by default, a near-black theme on request, one house accent shared by every project, and Hanken Grotesk with Geist Mono for type. The first site built on it is optimax.alolabs.dev.

The system is a DESIGN.md file (tokens and rules), CSS for its components, whole-page templates, component previews, a Claude Code skill and a site kit that builds a whole project website from them. Use it as a Claude Code plugin, in Claude Design, or by copying the files into a project.

## The DESIGN.md standard

DESIGN.md is a plain-text design spec. YAML front matter holds the tokens (colours, type, rounding, spacing and components), and the Markdown body holds the rules. Tools can lint and export the file. This repository follows the [DESIGN.md standard](https://github.com/google-labs-code/design.md).

The reason to use it: the files are the source for everything else. The CSS is generated from `DESIGN.md`, `DESIGN.dark.md` and `tokens/extensions.json`, and the W3C token export and the Tailwind theme are generated from `DESIGN.md`, so the values and the rules cannot drift apart.

`DESIGN.md` is the light theme and the canonical file. `DESIGN.dark.md` has the same tokens and prose with dark values, and it applies only under `<html data-theme="dark">`. Light is the default for every visitor. Nothing in the page CSS or scripts reads `prefers-color-scheme`; the favicon is the one exception. It sits on the browser's tab strip, so it follows the system theme.

## What's in the box

| Path | What it is |
| --- | --- |
| `DESIGN.md` | The light theme, canonical: tokens and rules. |
| `DESIGN.dark.md` | The dark theme, with the same tokens and prose. |
| `tokens/extensions.json` | Values DESIGN.md cannot express: fluid type sizes, translucent tints, shadows and breakpoints. |
| `css/alo-fonts.css` | Self-hosted `@font-face` rules for the two fonts. |
| `css/alo-tokens.css` | Generated custom properties for both themes. Do not edit. |
| `css/alo.css` | The house components as classes, built only on the tokens. |
| `assets/` | `assets/fonts/` (the two variable fonts with their licence texts), `assets/theme-init.js` (applies the theme before first paint), `assets/alo.js` (theme toggle, header menu, docs page list, copy buttons) and `assets/favicon.svg`. |
| `templates/` | Whole pages: `templates/landing.html`, `templates/doc.html` and `templates/404.html`. Project spots are marked `PROJECT:`. |
| `kit/` | The site kit: `kit/bin/alo-site.mjs` (the `alo-site` command), the build engine, layouts, search script, shared test suites and `kit/template/`, the sample site that `create` copies. The guide is `kit/README.md`; `kit/AGENT-PROMPT.md` is the brief to give a coding agent that builds a site. |
| `previews/` | One card per component group, each with the theme toggle. `previews/index.html` links them all. |
| `skills/alo-design/SKILL.md` | The Claude Code skill: how to apply the system to a project. |
| `scripts/` | `scripts/build-tokens.mjs` (generates the CSS and the dist files), `scripts/check-accent.mjs` (accent contrast) and `scripts/lib.mjs` (shared helpers). |
| `dist/` | Generated W3C design tokens (`dist/tokens.dtcg.json`) and a Tailwind v4 theme (`dist/theme.tailwind.css`). |
| `tests/`, `e2e/`, `playwright.config.js` | Node tests (`npm test`) and browser tests (`npm run test:browser`). |
| `.claude-plugin/plugin.json` | The plugin manifest. |

## Install

### As a Claude Code plugin

`alo-design` is listed in the Ālo Labs marketplace, the `alo-labs/agent-plugins` repository. Install it by running these in Claude Code:

```
/plugin marketplace add alo-labs/agent-plugins
/plugin install alo-design@alo-labs
```

Once installed, Claude loads the `alo-design` skill when a request matches its description.

### Without Claude

Copy the files you need into your project, keeping `css/` and `assets/` side by side. The steps are in `skills/alo-design/SKILL.md`, section 2.

### In Claude Design

In the Design System in claude.ai, link this repository or upload its files. Every card in `previews/` except `previews/index.html` starts with a `<!-- @dsCard group="…" -->` comment that names its group. The Design System pane reads these markers.

## Start a site

For a whole project website (landing page, Docs and Help from Markdown, search, 404 page, social preview and a GitHub Pages deploy), use the site kit. Nothing is copied: the site depends on this repository at a pinned tag, and it owns only its configuration, content and landing page.

```sh
node "${CLAUDE_PLUGIN_ROOT}/kit/bin/alo-site.mjs" create site --name "Sample" --repo https://github.com/alo-exp/sample
cd site && npm install
```

`alo-site create` is the command; from a checkout of this repository, run `node kit/bin/alo-site.mjs create ...` instead. Then edit `site.config.yaml`, `landing.html` and `content/`, draw the social preview with `npx alo-site og` inside the site folder, and run its `npm test`, `npm run build` and `npm run test:browser`. `alo-site create` also writes `AGENTS.md`, the brief that coding agents follow to build the site, and `CLAUDE.md`, which imports it. The site's `package.json` pins `alo-design` as `github:alo-exp/design#v0.3.1`, so that tag has to exist.

To move a site to a newer kit run `npx alo-site upgrade <version>`, then `npm install`, then the same command again. `npx alo-site doctor` (also part of the site's `npm test`) fails when a managed file differs from the kit's, the site holds a copy of a house file, `project.css` has a colour or redefines a house token, or the kit version differs. The guide, `kit/README.md`, has the configuration reference, the content contract, deploying on GitHub Pages and a custom domain. To have a coding agent build the site, give it `kit/AGENT-PROMPT.md`, a step-by-step brief from reading the house style to shipping.

## Quick start for a single page

1. Read `DESIGN.md` and `DESIGN.dark.md`, then open `previews/index.html` in a browser (see Development for the local server).
2. Copy `css/alo-fonts.css`, `css/alo-tokens.css`, `css/alo.css`, `assets/fonts/`, `assets/theme-init.js`, `assets/alo.js`, `assets/favicon.svg` and one template from `templates/` into the project. Keep `css/` and `assets/` side by side.
3. Set `<html data-theme-key="<project>-theme">`, the product name and the `PROJECT:` spots. Keep the ALPHA badge (`.badge-alpha`) while the project is in alpha. The accent is the house accent, unchanged.
4. Check it: lint the project's DESIGN.md if it has one, run the house accent checker, and look at the pages at 390 and 1440 px in both themes.

The skill has the full steps and the hard rules. Claude uses it when a request to build or restyle a page in this style matches its description.

## The house accent

The accent is one fixed house token set, shared by every project like the neutrals: `--accent-fill`, `--on-accent`, `--on-accent-large`, `--accent` and `--accent-soft`, each with a light and a dark value. A project uses it unchanged, and the favicon's accent fill is the same house value.

The checker verifies the pairs of the house accent before a change to it ships. It reads the five tokens for each theme from a JSON file. This is the shape, with the house accent values (hot pink `#F72585`):

```json
{
  "light": { "accent-fill": "#F72585", "on-accent": "#1A0610", "on-accent-large": "#1A0610", "accent": "#BC0261", "accent-soft": "rgba(247,37,133,.11)" },
  "dark": { "accent-fill": "#F72585", "on-accent": "#1A0610", "on-accent-large": "#FFFFFF", "accent": "#FF689E", "accent-soft": "rgba(247,37,133,.13)" }
}
```

```sh
node scripts/check-accent.mjs /path/to/accent.json
```

The checker prints `ok` and exits 0 when every pair reaches its ratio: 4.5:1 for text, and 3:1 for `on-accent-large` on `accent-fill`, which is large display text only. Exit 1 lists the failing pairs, and exit 2 means the file could not be read. The neutrals come from this repository's DESIGN files. Run without a file, the checker tests the shipped house accent.

## Token pipeline

1. Edit the front matter of `DESIGN.md` and `DESIGN.dark.md`, or the extra values in `tokens/extensions.json`.
2. Run `npm run build`. It runs `scripts/build-tokens.mjs`, which writes `css/alo-tokens.css`, `dist/tokens.dtcg.json` and `dist/theme.tailwind.css`. Do not edit those three files by hand.
3. Run `npm test`. It runs the Node tests in `tests/`. Among other things they check that the generated files match a fresh build, that both DESIGN files lint with no errors (the dark file's one expected large-text warning on the highlight is allowed, and no other warning), that every text and accent pair reaches its ratio (4.5:1, or 3:1 for the large-text highlight), and that the house components use only tokens.
4. Run `npm run test:browser` for the browser tests in `e2e/`. They open every preview and template in both themes at 360, 768 and 1440 px, and fail on sideways scrolling, console errors or any request to another host. The first time, run `npx playwright install chromium`.

## Fonts and licences

- Hanken Grotesk sets all text, at weights 400, 500 and 600. Its `latin-ext` file carries the Ā of Ālo Labs.
- Geist Mono sets code.
- Both are variable fonts from the `@fontsource-variable` packages, pinned in `package.json`. The files in `assets/fonts/` are byte-for-byte copies, which `tests/fonts.test.js` checks.
- Both fonts are under the SIL Open Font License 1.1. Their licence texts are in `assets/fonts/`.
- The rest of the repository is MIT licensed: see [LICENSE](LICENSE).

## Development

Requires Node.js 22 or later. Run `npm install` once before the build, the tests or the accent checker.

To look at the previews and templates in a browser, run `node e2e/server.mjs` and open `http://127.0.0.1:4319/previews/index.html`. The server takes a port as its argument; 4319 is the default.

`tests/drift.test.js` compares `css/alo-tokens.css` with the Optimax site's stylesheet when that checkout is present. Otherwise it skips the check.

## Checks for a project

- Lint a project's own DESIGN.md with `npx -p @google/design.md designmd lint DESIGN.md`. It must report no errors and no warnings.
- Run `node scripts/check-accent.mjs` from the repository root to check the shipped house accent, or pass it a JSON file in the same shape to check a proposed change to it.
