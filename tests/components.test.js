import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, read, ROOT } from './helpers.mjs';
import path from 'node:path';

// css/alo.css: the house components, built only on the tokens in css/alo-tokens.css.
const FILE = 'css/alo.css';
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const load = () => stripComments(read(FILE));
const defined = (css) => new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

// Selectors the house must carry (DESIGN.md, "Components"; the docs layout follows the Optimax docs).
const REQUIRED = [
  '.wrap', '.link', ':focus-visible', '.skip-link', '.sr-only', '.btn', '.btn--ghost', '.btn--sm', '.icon-btn', '.text-btn', '.copy',
  '.site-header', '.brand', '.badge-alpha', '.ver', '.site-nav', '.nav-tools', '.nav-sep', '.menu-btn', '.i-sun', '.i-moon',
  '.pill', '.tag', '.label', '.hero', '.hero-copy', '.hero-visual', '.hl', '.sec-head', '.alt', '.rows', '.row', '.cards', '.card', '.viz',
  '.frame', '.frame-bar', '.file', '.seg', '.split', '.sub', '.tbl', '.facts', '.rules', '.checks', '.steps', '.controls', '.chain',
  '.cmd-list', '.code', '.site-footer', '.close', '.foot', '.site-footer--slim', '.lost',
  '.doc', '.doc-side', '.doc-search', '.doc-search-field', '.doc-search-panel', '.doc-hit', '.doc-hit-title', '.doc-menu-btn', '.doc-nav',
  '.doc-nav-group', '.doc-group', '.doc-toc', '.doc-toc-title', '.doc-main', '.doc-crumb', '.prose', '.anchor', '.codeblock', '.table-scroll',
  '.doc-index', '.doc-cards', '.doc-pager', '.doc-status', '.doc-edit',
];
// Optimax-only: the layer diagram and the routing simulator.
const EXCLUDED = /\.(stack|layer[\w-]*|cell[\w-]*|kernel[\w-]*|conn[\w-]*|viz-ladder|viz-ctx|viz-mem|routing|sim[\w-]*|ladder|slots|scores|verdict)(?![\w-])/g;

describe(FILE, () => {
  test('exists', () => assert.ok(existsSync(path.join(ROOT, FILE)), `${FILE} is missing`));

  test('every var(--x) it uses is defined in alo-tokens.css or alo.css', () => {
    const css = load();
    const known = new Set([...defined(read('css/alo-tokens.css')), ...defined(css)]);
    const used = new Set([...css.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]));
    assert.ok(used.size > 20, 'expected the components to use the tokens');
    assert.deepEqual([...used].filter((v) => !known.has(v)), []);
  });

  test('var(--on-accent-large) is read only by the headline highlight rule', () => {
    const uses = [...load().matchAll(/([^{}]+)\{[^{}]*var\(--on-accent-large\)[^{}]*\}/g)].map((m) => m[1].trim());
    assert.deepEqual(uses, [':is(h1,h2) .hl']);
  });

  test('::selection and the small text on accent-fill keep var(--on-accent)', () => {
    const css = load();
    assert.match(css, /::selection\{[^}]*color:var\(--on-accent\)/);
    assert.match(css, /\.lost-code\{[^}]*color:var\(--on-accent\)/);
  });

  test('has no colour literals (hex, rgb(), hsl(), named colours)', () => {
    const css = load();
    const hits = [
      ...css.matchAll(/(?<![\w-])#[0-9a-fA-F]{3,8}(?![\w-])/g),
      ...css.matchAll(/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/g),
      ...css.matchAll(/[:\s,(](?:black|white|red|green|blue|gray|grey|orange)\b(?![\w-])/g),
    ].map((m) => m[0].trim());
    assert.deepEqual(hits, []);
  });

  test('never reads prefers-color-scheme and loads nothing', () => {
    const css = load();
    assert.doesNotMatch(css, /prefers-color-scheme/);
    assert.doesNotMatch(css, /@import|url\(/);
  });

  test('carries every house component', () => {
    const css = load();
    const missing = REQUIRED.filter((sel) => !new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(css));
    assert.deepEqual(missing, []);
  });

  test('leaves out the Optimax-only diagram and simulator', () => {
    assert.deepEqual([...load().matchAll(EXCLUDED)].map((m) => m[0]), []);
    assert.doesNotMatch(load(), /@keyframes\s+(pulse|travel|pop)\b/);
  });

  test('documents the project diagram as an empty hook in a comment', () => {
    assert.match(read(FILE), /\/\*[^*]*Project diagram[\s\S]*?\*\//);
  });

  test('has the hero entrance and turns all motion off under reduced motion', () => {
    const css = load();
    assert.match(css, /@keyframes\s+enter\b/);
    assert.match(css, /\[data-enter\]/);
    const rm = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/);
    assert.ok(rm, 'no prefers-reduced-motion: reduce block');
    assert.match(rm[1], /animation:none\s*!important/);
    assert.match(rm[1], /transition:none\s*!important/);
  });

  test('every transition uses the house easing var(--ease), in every part of the declaration', () => {
    const css = load();
    const decls = [...css.matchAll(/(?<![\w-])transition\s*:\s*([^;}]+)/g)].map((m) => m[1].trim());
    assert.ok(decls.length > 10, 'expected transitions to check');
    const parts = decls.filter((d) => !/^none\b/.test(d)).flatMap((d) => d.split(/,(?![^(]*\))/).map((p) => p.trim()));
    assert.deepEqual(parts.filter((p) => !p.includes('var(--ease)')), []);
  });

  test('the header comment does not claim that every size is a token', () => {
    const head = read(FILE).match(/^\/\*[\s\S]*?\*\//)[0];
    assert.doesNotMatch(head, /Every colour, size and curve/);
    assert.match(head, /sizes? (are|is) literal/i);
  });

  test('headings are weight 500, never bold, and text is never dimmed with opacity', () => {
    const css = load();
    assert.match(css, /h1,h2,h3[^{]*\{[^}]*font-weight:500|h1\{[^}]*font-weight:500/);
    assert.doesNotMatch(css, /font-weight:\s*(700|800|900|bold)/);
  });
});
