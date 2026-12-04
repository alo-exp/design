#!/usr/bin/env node
// Checks the house accent, its five tokens per theme, against the house neutrals. The accent is shared by every Ālo Labs project.
//   node scripts/check-accent.mjs                 checks the house accent shipped in DESIGN.md / DESIGN.dark.md
//   node scripts/check-accent.mjs accent.json     checks a proposed set in that shape: {"light":{...},"dark":{...}} (or "-" for stdin)
// Each theme needs "accent-fill", "on-accent", "on-accent-large", "accent" and "accent-soft" (hex or rgba()).
// Rules (WCAG AA): on-accent on accent-fill at 4.5:1; on-accent-large on accent-fill at 3:1, the large-text
// minimum, for the headline highlight only; accent on background, background-alt and surface at 4.5:1;
// accent on accent-soft composited over background and background-alt at 4.5:1 (the alpha badge).
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { THEME_FILES, frontMatter, loadExtensions, contrast, flatten } from './lib.mjs';

export const TOKENS = ['accent-fill', 'on-accent', 'on-accent-large', 'accent', 'accent-soft'];
export const MIN = 4.5;
export const MIN_LARGE = 3;
const HEX = /^#[0-9a-fA-F]{6}$/;

// themes: { light: {accent tokens}, dark: {...} }; neutrals: { light: {background,...}, dark: {...} }
export function checkAccent(themes, neutrals) {
  const problems = [];
  for (const theme of ['light', 'dark']) {
    const a = themes?.[theme];
    if (!a) { problems.push(`${theme}: no accent tokens given`); continue; }
    const missing = TOKENS.filter((t) => !a[t]);
    for (const t of missing) problems.push(`${theme}: missing ${t}`);
    const bad = TOKENS.filter((t) => a[t] && t !== 'accent-soft' && !HEX.test(a[t]));
    for (const t of bad) problems.push(`${theme}: ${t} must be #rrggbb, got ${a[t]}`);
    if (missing.length || bad.length) continue;
    const n = neutrals[theme];
    const need = (fg, bg, what, min = MIN) => {
      const got = contrast(fg, bg);
      if (got < min) problems.push(`${theme}: ${what} is ${got.toFixed(2)}:1 (${fg} on ${bg}), needs ${min}:1`);
    };
    need(a['on-accent'], a['accent-fill'], 'on-accent on accent-fill');
    need(a['on-accent-large'], a['accent-fill'], 'on-accent-large on accent-fill (large text only)', MIN_LARGE);
    for (const s of ['background', 'background-alt', 'surface']) need(a.accent, n[s], `accent on ${s}`);
    for (const s of ['background', 'background-alt']) {
      need(a.accent, flatten(a['accent-soft'], n[s]), `accent on accent-soft over ${s}`);
    }
  }
  return problems;
}

export function shippedAccent() {
  const ext = loadExtensions();
  const themes = {}; const neutrals = {};
  for (const [theme, file] of Object.entries(THEME_FILES)) {
    const c = frontMatter(file).colors;
    themes[theme] = {
      'accent-fill': c['accent-fill'], 'on-accent': c['on-accent'], 'on-accent-large': c['on-accent-large'],
      accent: c.accent, 'accent-soft': ext.rgba[theme]['accent-soft'],
    };
    neutrals[theme] = c;
  }
  return { themes, neutrals };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { themes: shipped, neutrals } = shippedAccent();
  const arg = process.argv[2];
  let themes = shipped;
  if (arg) {
    try { themes = JSON.parse(readFileSync(arg === '-' ? 0 : arg, 'utf8')); }
    catch (e) { console.error(`check-accent: cannot read accent file ${arg}: ${e.message}`); process.exit(2); }
  }
  const problems = checkAccent(themes, neutrals);
  if (problems.length) {
    console.error(`check-accent: ${problems.length} problem(s)\n` + problems.map((p) => `  - ${p}`).join('\n'));
    process.exit(1);
  }
  console.log('check-accent: ok (every accent pair reaches its ratio: 4.5:1 for text, 3:1 for large text)');
}
