import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HOUSE_CSS, existsSync, read } from './helpers.mjs';

// Anti-drift: every custom property the Optimax site declares must be declared, with the same value,
// by css/alo-tokens.css, in both themes and in both breakpoints, and vice versa.
const norm = (v) => v.replace(/\s+/g, ' ').replace(/\s*,\s*/g, ',').trim().toLowerCase();

function decls(body) {
  const map = {};
  for (const m of body.matchAll(/(--[\w-]+|color-scheme)\s*:\s*([^;]+);?/g)) map[m[1]] = norm(m[2]);
  return map;
}
const merge = (blocks) => Object.assign({}, ...blocks.map(decls));

// Reads `:root{...}` (light), `:root[data-theme="dark"]{...}` and the two `@media (max-width:N)` overrides.
export function parseTokens(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const media = {};
  for (const m of src.matchAll(/@media\s*\(max-width:\s*(\d+)px\)\s*\{\s*:root\s*\{([^}]*)\}\s*\}/g)) media[m[1]] = decls(m[2]);
  const flat = src.replace(/@media[^{]*\{\s*:root\s*\{[^}]*\}\s*\}/g, '');
  const light = [...flat.matchAll(/(?:^|\})\s*:root\s*\{([^}]*)\}/g)].map((m) => m[1]);
  const dark = [...flat.matchAll(/:root\[data-theme="dark"\]\s*\{([^}]*)\}/g)].map((m) => m[1]);
  return { light: merge(light), dark: merge(dark), media };
}

const HOUSE_VARS = ['--bg', '--bg-2', '--surface', '--surface-2', '--ink', '--muted', '--line', '--line-2', '--btn-bg', '--btn-ink',
  '--shadow', '--sans', '--mono', '--t-h1', '--t-h2', '--t-h3', '--t-lead', '--t-body', '--t-small', '--t-label', '--nav', '--gut',
  '--padt', '--padb', '--gap', '--r-1', '--r-2', '--ease', '--accent-fill', '--on-accent', '--accent', '--accent-soft'];

describe('alo-tokens.css matches the Optimax site', { skip: existsSync(HOUSE_CSS) ? false : `${HOUSE_CSS} is absent; anti-drift check skipped` }, () => {
  const house = () => parseTokens(readFileSync(HOUSE_CSS, 'utf8'));
  const ours = () => parseTokens(read('css/alo-tokens.css'));

  test('the source parses into the variables this system must carry', () => {
    const h = house();
    for (const v of HOUSE_VARS) assert.ok(v in h.light, `styles.css light block lacks ${v}`);
  });

  // The accent block is each project's own (the Optimax site keeps its own accent), so the shared tokens are
  // compared and the accent block is checked for presence only.
  const ACCENT_BLOCK = ['--accent-fill', '--on-accent', '--on-accent-large', '--accent', '--accent-soft'];
  const shared = (props) => Object.fromEntries(Object.entries(props).filter(([k]) => !ACCENT_BLOCK.includes(k)));

  for (const theme of ['light', 'dark']) {
    test(`${theme}: same properties and same values outside the accent block`, () => {
      const h = shared(house()[theme]);
      const o = shared(ours()[theme]);
      assert.deepEqual(Object.keys(o).sort(), Object.keys(h).sort(), `${theme} property set differs`);
      for (const k of Object.keys(h)) assert.equal(o[k], h[k], `${theme} ${k}`);
    });

    test(`${theme}: alo-tokens.css declares the five accent tokens`, () => {
      for (const k of ACCENT_BLOCK) assert.ok(k in ours()[theme], `${theme} ${k} is missing`);
    });
  }

  test('breakpoint overrides match', () => {
    assert.deepEqual(ours().media, house().media);
  });
});
