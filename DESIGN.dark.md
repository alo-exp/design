---
version: alpha
name: "Ālo Labs"
description: "Ālo Labs design system, house style \"Quiet dark\": warm paper by default, a near-black theme on request, one house accent, Hanken Grotesk and Geist Mono."
colors:
  primary: "#f1f1ee"
  on-primary: "#0b0c0e"
  background: "#0b0c0e"
  background-alt: "#101114"
  surface: "#15171b"
  surface-alt: "#1c1f24"
  text: "#f1f1ee"
  text-muted: "#a2a6ad"
  border: "#2e2e30"
  border-faint: "#1d1e20"
  accent-fill: "#F72585"
  on-accent: "#1A0610"
  on-accent-large: "#FFFFFF"
  accent: "#FF689E"
  accent-soft: "#2a0f1d"
typography:
  display:
    fontFamily: Hanken Grotesk
    fontSize: 76px
    fontWeight: 500
    lineHeight: 1.02
    letterSpacing: -0.04em
  headline:
    fontFamily: Hanken Grotesk
    fontSize: 46px
    fontWeight: 500
    lineHeight: 1.08
    letterSpacing: -0.032em
  title:
    fontFamily: Hanken Grotesk
    fontSize: 20px
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: -0.015em
  lead:
    fontFamily: Hanken Grotesk
    fontSize: 19px
    fontWeight: 400
    lineHeight: 1.55
  body:
    fontFamily: Hanken Grotesk
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.6
  small:
    fontFamily: Hanken Grotesk
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: Hanken Grotesk
    fontSize: 13px
    fontWeight: 500
    lineHeight: 1.6
  mono:
    fontFamily: Geist Mono
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.7
rounded:
  sm: 6px
  md: 10px
  badge: 4px
  full: 9999px
spacing:
  gap: 24px
  gutter: 80px
  section: 120px
  nav: 72px
  wrap: 1280px
  columns: 12
components:
  page:
    backgroundColor: "{colors.background}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
  section-alt:
    backgroundColor: "{colors.background-alt}"
    textColor: "{colors.text}"
    padding: "{spacing.section}"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    padding: 28px
  code-inline:
    backgroundColor: "{colors.surface-alt}"
    textColor: "{colors.text}"
    typography: "{typography.mono}"
    rounded: "{rounded.badge}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    height: 48px
    padding: 22px
  button-primary-hover:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
  button-ghost:
    backgroundColor: "{colors.background}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    height: 48px
    padding: 22px
  label:
    backgroundColor: "{colors.background}"
    textColor: "{colors.text-muted}"
    typography: "{typography.label}"
  highlight:
    backgroundColor: "{colors.accent-fill}"
    textColor: "{colors.on-accent-large}"
    typography: "{typography.display}"
  badge-alpha:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.accent}"
    rounded: "{rounded.badge}"
  link-accent:
    backgroundColor: "{colors.background}"
    textColor: "{colors.accent}"
    typography: "{typography.body}"
  divider:
    backgroundColor: "{colors.border}"
    height: 1px
  divider-faint:
    backgroundColor: "{colors.border-faint}"
    height: 1px
---

# Ālo Labs design system

## Overview

This file is the **dark** theme of the Ālo Labs design system, applied only under `<html data-theme="dark">`. The canonical light theme is `DESIGN.md`: the same tokens and the same prose, with different colour values.

The house style is called **Quiet dark**. It is a calm, text-first system for developer and agent tooling: generous space, hairline rules instead of heavy boxes, one confident accent and nothing that moves without a reason. The look should read as printed paper in daylight and as a quiet terminal at night, never as a dashboard full of badges.

Everything is shared by every Ālo Labs project, the accent included. The accent is a fixed house token set: the five accent tokens (`accent-fill`, `on-accent`, `on-accent-large`, `accent` and `accent-soft`) are the house accent, the same in every project, and a project uses them unchanged. A project brings its own name and diagram. The hot pink `#F72585` is the house accent, and the values below are its values.

Principles:

- **Light is the default.** Warm paper for every visitor, whatever their system prefers. Dark applies only under `<html data-theme="dark">`, after the visitor picks it. Nothing in the page CSS or scripts reads `prefers-color-scheme`; the favicon is the one exception. It sits on the browser's tab strip, not on the page, so it follows the system's light or dark setting. `color-scheme` is set per theme so scrollbars and form controls match.
- **One accent only.** The house accent is one hue, the same in every project, used for the highlighted headline word, the current item in a list, hairline rules and small status marks. A second accent is a defect.
- **One highlighted word per headline.** The `highlight` component marks a single word of a page headline. More than one and nothing stands out.
- **Headings are weight 500, never bold.** Hierarchy comes from size and spacing.
- **Never dim text with opacity.** Secondary text uses `text-muted`, which keeps 4.5:1 on every surface. Opacity on text breaks contrast.
- **Self-hosted fonts, no requests to other hosts.** The page loads two variable fonts from its own files and nothing else from anywhere else.
- **Reach and comfort.** Main controls are at least 44px high and inline text links at least 24px (see Layout), focus is always visible, and motion respects `prefers-reduced-motion`.

In a layered stack diagram, the agent host layer (for example Claude Code and Codex) sits at the bottom, and the layers that depend on it are drawn above. The exokernel idea is written `exokernel`, one word, never hyphenated.

## Colors

The palette is warm neutrals plus one house accent. Neutrals change per theme. The accent is a fixed house token set, shared by every project like the neutrals, with its own light and dark values. Light values are in `DESIGN.md`, dark values in `DESIGN.dark.md`; both files use the same token names.

- **Primary** (`primary`, #f1f1ee): the ink of the primary button's fill.
- **On primary** (`on-primary`, #0b0c0e): text and icons on the primary button.
- **Background** (`background`, #0b0c0e): the page.
- **Background alt** (`background-alt`, #101114): alternate sections, the footer and wells.
- **Surface** (`surface`, #15171b): cards, frames and cells.
- **Surface alt** (`surface-alt`, #1c1f24): inline code.
- **Text** (`text`, #f1f1ee): body and heading text.
- **Text muted** (`text-muted`, #a2a6ad): secondary text and labels; keeps 4.5:1 on every surface.
- **Border** (`border`, #2e2e30): hairlines on cards and frames (composited; true value `rgba(241,241,238,.15)`).
- **Border faint** (`border-faint`, #1d1e20): faint dividers and list rows (composited; true value `rgba(241,241,238,.08)`).
- **Accent fill** (`accent-fill`, #F72585): solid accent surfaces: the headline highlight, the current step, dots.
- **On accent** (`on-accent`, #1A0610): text and icons on `accent-fill`.
- **On accent large** (`on-accent-large`, #FFFFFF): the text of the headline highlight on `accent-fill`, near-black in light, white in dark. The dark lint reports one expected warning here (3.78:1 against the linter's flat 4.5:1, which does not model text size); the 3:1 large-text rule applies to this display text, and `scripts/check-accent.mjs` enforces it.
- **Accent** (`accent`, #FF689E): accent used as text or as a hairline on a neutral.
- **Accent soft** (`accent-soft`, #2a0f1d): tinted panel behind accented content (composited; true value `rgba(247,37,133,.13)`).

Two details are easy to miss:

- **The accent is split in two on purpose.** `accent-fill` is a solid surface and carries `on-accent` text; `accent` is the accent used as text or a hairline on the neutrals. They are different colours because one value cannot reach contrast in both jobs. `on-accent` on `accent-fill` must reach 4.5:1, and `accent` must reach 4.5:1 on `background`, `background-alt` and `surface`. `scripts/check-accent.mjs` enforces this. The headline highlight is the one exception: it carries `on-accent-large` instead, because it is large display text, so `on-accent-large` on `accent-fill` need only reach 3:1. It is near-black in light, white in dark.
- **Hairlines and tints are stored opaque.** `border`, `border-faint` and `accent-soft` are the translucent house values composited over `background`, because the DESIGN.md linter cannot composite alpha. The true `rgba()` values, which the CSS uses, live in `tokens/extensions.json`.

## Typography

Two families, both variable, both self-hosted from the `@fontsource-variable` packages under the SIL Open Font License.

- **Hanken Grotesk** carries all text at weights 400, 500 and 600. Headings are 500, never bold. The `latin-ext` file carries the Ā of Ālo Labs.
- **Geist Mono**, weight 400, carries code, versions and counters.

The scale in the front matter lists the desktop maximum for each level. On screen the two large levels are fluid, which a DESIGN.md dimension cannot express, so the CSS uses these values from `tokens/extensions.json`:

| Level | Token | Desktop | Fluid value | Notes |
| --- | --- | --- | --- | --- |
| h1 | `display` | 76px | `clamp(42px, 5.1vw, 76px)` | line-height 1.02, tracking -0.04em, balanced wrapping |
| h2 | `headline` | 46px | `clamp(30px, 3.3vw, 46px)` | line-height 1.08, tracking -0.032em, at most 22ch wide |
| h3 | `title` | 20px | fixed | line-height 1.25, tracking -0.015em |
| lead | `lead` | 19px | fixed, 17px up to 640px wide | line-height 1.55, at most 56ch wide |
| body | `body` | 16px | fixed | line-height 1.6 |
| small | `small` | 14px | fixed | notes and footer |
| label | `label` | 13px | fixed | weight 500, in `text-muted` |
| code | `mono` | 14px | fixed | Geist Mono 400 |

## Layout

A 12-column grid sits inside a centred wrapper at most 1280px wide, plus the page gutter. Sections are separated by generous vertical padding and hairline rules, not by boxes. Section headings take 8 columns with a lead on the other 4; common splits are 7 + 4 and 8 + 4.

Spacing tokens (desktop values):

- `gap` 24px between grid cells.
- `gutter` 80px at the page edge.
- `section` 120px of padding above and below each section.
- `nav` 72px, the fixed header height.
- `wrap` 1280px, the widest the content column grows.
- `columns` 12.

Breakpoints reduce the large values. These overrides are in `tokens/extensions.json` and in the generated CSS:

| Width | Changes |
| --- | --- |
| up to 1100px | gutter 40px |
| up to 640px | nav 56px, gutter 20px, section padding 72px above and 64px below, lead 17px |

Layouts must not scroll sideways from 360px to 1440px wide. The header becomes a full-screen menu on narrow screens.

Main controls, the ones a person taps as an action (buttons including `.btn--sm`, `.icon-btn`, `.copy`, the `.seg` buttons, the docs search field and the `.doc-nav` page links), are at least 44px high. Inline text links (the `.doc-crumb` and `.doc-toc` links, and `.ver` and `.pill` used as links) may be smaller, but each is at least 24px high, which meets WCAG 2.2 AA 2.5.8 (Target Size, Minimum).

## Elevation & Depth

Depth is mostly **tonal and ruled**, not shadowed. The page sits on `background`; alternate sections and wells use `background-alt`; cards, frames and cells sit on `surface`; inline code uses `surface-alt`. Hairlines in `border` separate cards, and `border-faint` separates list rows.

The one shadow, `--shadow`, is used in two places: on frames (app-window surfaces) and on the docs search panel, which floats over the page. It is theme-specific, because a dark page cannot show a dark drop:

- Light: a 1px top line at 4% ink plus a soft drop, `0 1px 0 rgba(22,23,26,.04), 0 24px 48px -32px rgba(22,23,26,.25)`.
- Dark: a 3% white inset highlight plus a deep drop, `0 1px 0 rgba(255,255,255,.03) inset, 0 32px 64px -40px rgba(0,0,0,.9)`.

Motion is short and happens once: a hero entrance on load and a small pulse in a diagram. Every transition uses the single easing `cubic-bezier(.2,.7,.2,1)`. Under `prefers-reduced-motion: reduce`, all animation and transition is off.

## Shapes

Corners are small and quiet. `sm` (6px) is for controls and cells, `md` (10px) for cards and frames, `badge` (4px) for the release-stage badge and inline code, and `full` (9999px) for pills and tags. Do not mix sharp and rounded corners on one surface.

## Components

The components in the front matter map to the house classes in the Optimax stylesheet.

- **page** and **section-alt**: the page on `background`, and alternate sections, the footer and wells on `background-alt`.
- **card**: `surface`, a `border` hairline, `md` corners and 28px padding (22px on narrow screens).
- **code-inline**: `surface-alt` with a `border-faint` hairline, 4px corners, Geist Mono.
- **button-primary**: the one solid button, `primary` fill with `on-primary` text, 48px high, 6px corners. On hover it lifts 1px; it does not change colour. **button-ghost** is its pair: transparent, with a `border` hairline that darkens to `text` on hover. A page has one primary button per view.
- **label**: 13px, weight 500, `text-muted`.
- **highlight**: the `.hl` word in a headline, `accent-fill` behind `on-accent-large` text (near-black in light, white in dark). One per headline.
- **badge-alpha**: the release stage after the wordmark, 11px, weight 600, capitals, `accent` on `accent-soft`, 4px corners. Remove it when the stage ends.
- **link-accent**: an inline link in `accent`; ordinary links inherit the text colour and underline on an animated rule.
- **divider** and **divider-faint**: 1px rules in `border` and `border-faint`.

## Do's and Don'ts

- Do use `text-muted` for secondary text. Don't dim text with `opacity`.
- Do keep the light theme as the default and switch dark only with `data-theme="dark"`. Don't read `prefers-color-scheme` in page CSS or scripts. Nothing in the page CSS or scripts reads `prefers-color-scheme`; the favicon is the one exception.
- Do use the five house accent tokens as they are, in every project. Don't change, override or add an accent, and don't hard-code an accent colour outside the accent block.
- Do highlight one word per headline. Don't highlight more, and don't highlight body text.
- Do set headings at weight 500. Don't use bold headings.
- Do verify 4.5:1 for `on-accent` on `accent-fill` and for `accent` on `background`, `background-alt` and `surface`, and 3:1 for `on-accent-large` on `accent-fill` (large text only), before shipping a change to the house accent.
- Do self-host the two fonts. Don't request fonts, scripts, images or analytics from another host.
- Do give every main control (`.btn--sm`, `.copy`, the `.seg` buttons, the docs search field, the `.doc-nav` links) at least 44px, and every inline text link (`.doc-crumb`, `.doc-toc`, `.ver`, `.pill`) at least 24px, per WCAG 2.2 AA 2.5.8. Keep a visible focus ring. Don't remove the focus outline.
- Do honour `prefers-reduced-motion`. Don't animate on a loop.
- Do draw the agent host layer (for example Claude Code and Codex) at the bottom of a layered stack diagram.
- Do write `exokernel` as one word. Don't hyphenate it.
