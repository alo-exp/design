---
name: alo-design
description: "Use when building or restyling a website, landing page, docs site, 404 page or visual for an Ālo Labs open source project, or when asked to apply the Ālo Labs design system; not for other brands."
---

# Ālo Labs design system

Apply the Ālo Labs house style, "Quiet dark", to a project. `DESIGN.md` (light, the default) and `DESIGN.dark.md` (dark) are the source of truth for every value. This skill says how to use them. It does not repeat their values, so read the files for a value.

Paths below are relative to the plugin root. In Claude Code that root is `${CLAUDE_PLUGIN_ROOT}`.

## 1. Read first

1. `DESIGN.md` and `DESIGN.dark.md`. The front matter holds the tokens; the Overview principles and "Do's and Don'ts" hold the rules. Read them before you write CSS.
2. `previews/index.html`, then the cards for the parts you build: `previews/colors.html`, `previews/type.html`, `previews/buttons.html`, `previews/header.html`, `previews/hero.html`, `previews/cards.html`, `previews/lists.html`, `previews/code.html` and `previews/docs.html`. Each card has the theme toggle, so you can see its components in both themes.
3. The header comment of `css/alo.css`: its contents, its load order and the project hooks.

## 2. Set up a new project

Keep `css/` and `assets/` side by side. `css/alo-fonts.css` loads the fonts from ../assets/fonts/, so the layout has to match.

```sh
mkdir -p css assets
cp "${CLAUDE_PLUGIN_ROOT}/css/alo-fonts.css" "${CLAUDE_PLUGIN_ROOT}/css/alo-tokens.css" "${CLAUDE_PLUGIN_ROOT}/css/alo.css" css/
cp -r "${CLAUDE_PLUGIN_ROOT}/assets/fonts" "${CLAUDE_PLUGIN_ROOT}/assets/theme-init.js" "${CLAUDE_PLUGIN_ROOT}/assets/alo.js" "${CLAUDE_PLUGIN_ROOT}/assets/favicon.svg" assets/
cp "${CLAUDE_PLUGIN_ROOT}/templates/landing.html" .
```

Copy `templates/doc.html` or `templates/404.html` instead when that is the page you need.

1. The templates and previews load ../css/ and ../assets/. At the site root, change those prefixes to `css/` and `assets/` in each page you copy. Copy any other template a page links to; the templates link to each other by file name.
2. Set the storage key on the root element: `<html data-theme-key="<project>-theme">`. `assets/theme-init.js` reads it before first paint, so a visitor's choice is kept per project.
3. Replace the `PROJECT:` spots: the product name in the brand and the wordmark, the version, the description, the hero copy, the closing statement and the footer links. Remove the comments when you are done.
4. Keep `<span class="badge-alpha">` after the wordmark while the project is in alpha. Delete it when the stage ends.
5. Don't edit `css/alo-tokens.css` (generated) or `css/alo.css` (the house components). Put project rules in a project stylesheet loaded after `css/alo.css`.

## 3. Choose the project accent

Override the five accent tokens and nothing else: `--accent-fill`, `--on-accent`, `--on-accent-large`, `--accent` and `--accent-soft`.

1. In the project stylesheet, set the five tokens on `:root` to the light values, and the same five on `:root[data-theme="dark"]` to the dark values. That selector outranks `:root`, so the dark values need it.
2. Change the one accent colour in `assets/favicon.svg` to the light `--accent-fill` value.
3. Put the ten values (five per theme) in a JSON file shaped like this:

```json
{"light": {"accent-fill": "...", "on-accent": "...", "on-accent-large": "...", "accent": "...", "accent-soft": "..."}, "dark": {"accent-fill": "...", "on-accent": "...", "on-accent-large": "...", "accent": "...", "accent-soft": "..."}}
```

Then run the checker on that file:

```sh
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-accent.mjs" /path/to/accent.json
```

4. Read the result. `ok` with exit 0 means every pair reaches 4.5:1. Exit 1 lists the failing pairs; change the accent and run it again. Exit 2 means the file could not be read. The checker tests `on-accent` on `accent-fill` at 4.5:1; `on-accent-large` on `accent-fill` at 3:1, the large-text minimum for the headline highlight; `accent` on `background`, `background-alt` and `surface` at 4.5:1; and `accent` on the tint over both page backgrounds at 4.5:1. With no argument it checks the shipped reference accent, not your project's.
5. Run `npm install` in the plugin root once before the first check. The checker imports the `yaml` package; without it the script stops with "Cannot find package 'yaml'".

## 4. Build pages with the house classes

Use the classes in `css/alo.css`, and the tokens for anything else. Don't write colour values in page styles, and don't invent type sizes or spacing that the tokens do not give. The main classes, by area:

- Text: `.lead`, `.label`, `.muted` (secondary text), `.mono`, `.measure`, `.link`, `.link--accent`.
- Controls: `.btn` (one primary per view), `.btn--ghost`, `.btn--sm`, `.actions`, `.icon-btn`, `.text-btn`, `.copy`, `.skip-link`.
- Header: `.site-header`, `.brand`, `.badge-alpha`, `.ver`, `.site-nav`, `.nav-sep`, `.nav-tools`, `.menu-btn`. `#theme-toggle`, `#menu-toggle` and `#site-nav` are wired by `assets/alo.js`.
- Sections: `main > section`, `.alt` for an alternate background, `.sec-head` (the headline in 8 columns, a `.lead` in 4), `.hero`, `.hero-copy`, `.hero-visual`, `.pill`, `.hl`. `data-enter` on the hero plays the entrance through `.e` to `.e4` and `.s1` to `.s4`.
- Content: `.rows` and `.row`, `.cards`, `.card` and `.viz`, `.frame`, `.frame-bar`, `.file`, `.seg`, `.split` (7 + 4), `.sub` (8 + 4), `.note`, `.tag` and `.tag--accent`, `.tbl`, `.facts`, `.rules`, `.checks`, `.steps`, `.controls`, `.chain`, `.cmd-list`, `.code`.
- Footer and 404: `.site-footer` (`.site-footer--slim` for docs), `.close`, `.foot`, `.lost`, `.lost-code`.
- Docs: `.doc`, `.doc-side`, `.doc-menu-btn`, `.doc-nav`, `.doc-group`, `.doc-toc`, `.doc-main`, `.doc-crumb`, `.prose`, `.doc-status`, `.codeblock`, `.table-scroll`, `.doc-cards`, `.doc-pager`, `.doc-edit`, `.anchor`. `.doc-search` styles a search box, but the house ships no search script, so a project supplies one.

The house has no diagram rules. Draw a project diagram inside `.hero-visual` and style it in the project stylesheet with `var(--…)` tokens only. A `.hero-visual` with no child nodes takes its minimum height from `:empty`, and whitespace inside it stops that rule from applying.

Target sizes: every main control in the house (`.btn`, `.btn--sm`, `.icon-btn`, `.copy`, the `.seg` buttons, the docs search field, the `.doc-nav` links) is at least 44px high. Inline text links (`.doc-crumb` and `.doc-toc` links, `.ver`, `.pill`) are smaller but at least 24px, which meets WCAG 2.2 AA 2.5.8. Keep a project's own controls to the same rule.

## 5. Hard rules

- Light is the default for every visitor. Dark applies only under `<html data-theme="dark">`, which the theme toggle sets. Nothing in the page CSS or scripts reads `prefers-color-scheme`; the favicon is the one exception. Never add one.
- One accent. Don't add a second hue, and don't hard-code an accent colour outside the accent block.
- One `.hl` word per headline, and none on body text.
- Headings are weight 500. Never bold them.
- Never dim text with `opacity`. Use `.muted` for secondary text.
- Fonts are self-hosted. Make no request to another host: no CDN fonts, scripts, images or analytics.
- Main controls are at least 44px high; inline text links at least 24px (WCAG 2.2 AA 2.5.8). Keep a visible focus ring; never remove the outline. Honour `prefers-reduced-motion`: animation and transition are off under it. Don't animate on a loop.
- Layouts must not scroll sideways from 360 to 1440 px wide.
- In a layered stack diagram, the agent host layer (for example Claude Code or Codex) sits at the bottom, and the layers that depend on it are drawn above.
- Write "exokernel" as one word.

## 6. Checks before you finish

1. If the project keeps its own DESIGN.md, lint it: `npx -p @google/design.md designmd lint DESIGN.md`. It must report zero errors and zero warnings. The command exits 1 on an error but still exits 0 with warnings, so read the output.
2. Run the accent checker from section 3. It must print `ok`.
3. Look at the site in a browser. Serve the folder with any static server, then open each page at 390 and 1440 px wide, in light and then in dark (use the theme toggle). Check that:
   - the page is no wider than the window: `document.documentElement.scrollWidth` equals `document.documentElement.clientWidth`;
   - nothing requests a host other than its own;
   - each headline has one highlighted word, and the text is Hanken Grotesk and the code is Geist Mono.

## 7. A project's own DESIGN.md

A project that keeps its own design file copies `DESIGN.md` and `DESIGN.dark.md` from the plugin root into its repository, then changes these in both files:

- `name` and `description` in the front matter, and the Overview sentence that names the reference accent.
- The five accent colours in the front matter. `accent-soft` is stored opaque, so use the colour the tint makes over `background` (over the dark background in `DESIGN.dark.md`).

Leave the neutrals, the type and the spacing as they are, so the project stays on the house system. Then lint `DESIGN.md` with the command in step 6, and run the accent checker on the four tokens per theme. The linter checks contrast only for the pairs its components declare, so the accent checker is the check for every accent pair.
