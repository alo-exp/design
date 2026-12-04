import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, existsSync, walk } from './helpers.mjs';

// Claude Design cards (previews/) and page templates (templates/).
const GROUPS = {
  'colors.html': 'Colors', 'type.html': 'Type', 'spacing.html': 'Spacing & Radius', 'buttons.html': 'Buttons',
  'header.html': 'Header & Badge', 'hero.html': 'Hero & Highlight', 'cards.html': 'Cards & Frames',
  'lists.html': 'Lists & Tables', 'code.html': 'Code', 'docs.html': 'Docs layout',
};
const TEMPLATES = ['landing.html', 'doc.html', '404.html'];
const dir = (d) => path.join(ROOT, d);
const html = (d) => (existsSync(dir(d)) ? readdirSync(dir(d)).filter((f) => f.endsWith('.html')) : []);
const text = (d, f) => readFileSync(path.join(dir(d), f), 'utf8');
const STYLES = ['../css/alo-fonts.css', '../css/alo-tokens.css', '../css/alo.css'];
// A loaded resource: src=, href= on <link>, url(), @import. Plain <a href> links are not loaded.
const loaded = (src) => [
  ...src.matchAll(/\bsrc\s*=\s*["']([^"']+)["']/g),
  ...src.matchAll(/<link\b[^>]*\bhref\s*=\s*["']([^"']+)["']/g),
  ...src.matchAll(/url\(\s*["']?([^"')]+)/g),
  ...src.matchAll(/@import\s+["']([^"']+)/g),
].map((m) => m[1]);

describe('previews/', () => {
  test('one card per group, and an index', () => {
    const have = html('previews');
    for (const f of [...Object.keys(GROUPS), 'index.html']) assert.ok(have.includes(f), `previews/${f} is missing`);
  });

  test('every card starts with its dsCard line, and groups are unique', () => {
    const seen = new Map();
    for (const f of html('previews').filter((x) => x !== 'index.html')) {
      const first = text('previews', f).split('\n')[0];
      const m = first.match(/^<!-- @dsCard group="([^"]+)" -->$/);
      assert.ok(m, `previews/${f}: first line is not a dsCard line: ${first}`);
      if (GROUPS[f]) assert.equal(m[1], GROUPS[f], `previews/${f} group`);
      assert.ok(!seen.has(m[1]), `group "${m[1]}" used by ${seen.get(m[1])} and ${f}`);
      seen.set(m[1], f);
    }
  });

  test('every card links the three stylesheets and theme-init, and has a theme toggle', () => {
    for (const f of html('previews')) {
      const src = text('previews', f);
      for (const href of STYLES) assert.ok(src.includes(`href="${href}"`), `previews/${f} lacks ${href}`);
      assert.ok(src.includes('src="../assets/theme-init.js"'), `previews/${f} lacks theme-init.js`);
      assert.ok(src.includes('src="../assets/alo.js"'), `previews/${f} lacks alo.js`);
      assert.match(src, /id="theme-toggle"/, `previews/${f} has no theme toggle`);
    }
  });

  test('the index links every card', () => {
    const src = text('previews', 'index.html');
    for (const f of Object.keys(GROUPS)) assert.ok(src.includes(`href="${f}"`), `index does not link ${f}`);
  });

  test('colors.html names every DESIGN.md colour and its token', () => {
    const src = text('previews', 'colors.html');
    for (const token of ['--bg', '--bg-2', '--surface', '--surface-2', '--ink', '--muted', '--line', '--line-2', '--btn-bg', '--btn-ink', '--accent-fill', '--on-accent', '--on-accent-large', '--accent', '--accent-soft']) {
      assert.ok(src.includes(token), `colors.html lacks ${token}`);
    }
  });

  test('colors.html shows the values in css/alo-tokens.css, in both themes', () => {
    const css = readFileSync(path.join(ROOT, 'css', 'alo-tokens.css'), 'utf8');
    const block = (re) => Object.fromEntries([...css.match(re)[1].matchAll(/(--[\w-]+):([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
    const want = { light: block(/:root\{([^}]*)\}/) };
    want.dark = { ...want.light, ...block(/:root\[data-theme="dark"\]\{([^}]*)\}/) };
    const src = text('previews', 'colors.html');
    const shown = [...src.matchAll(/data-token="(--[\w-]+)" data-(light|dark)="([^"]+)"/g)];
    assert.equal(shown.filter(([, , theme]) => theme === 'light').length, 15, '15 colours in the light theme');
    assert.equal(shown.filter(([, , theme]) => theme === 'dark').length, 15, '15 colours in the dark theme');
    for (const [, token, theme, value] of shown) assert.equal(value, want[theme][token], `${theme} ${token}`);
  });

  test('header.html has the ALPHA badge beside the wordmark; hero.html has exactly one .hl word', () => {
    assert.match(text('previews', 'header.html'), /class="brand"[\s\S]*?<\/span><span class="badge-alpha">Alpha<\/span>/);
    assert.equal([...text('previews', 'hero.html').matchAll(/class="hl"/g)].length, 1);
  });
});

describe('templates/', () => {
  test('landing, doc and 404 exist, use the house files and mark project spots', () => {
    for (const f of TEMPLATES) {
      assert.ok(html('templates').includes(f), `templates/${f} is missing`);
      const src = text('templates', f);
      for (const href of STYLES) assert.ok(src.includes(`href="${href}"`), `templates/${f} lacks ${href}`);
      assert.ok(src.includes('src="../assets/theme-init.js"'), `templates/${f} lacks theme-init.js`);
      assert.match(src, /<!-- PROJECT:/, `templates/${f} marks no project spot`);
    }
  });

  test('landing has wordmark, badge, nav, toggle, one highlighted word, an empty hero-visual and the closing footer', () => {
    const src = text('templates', 'landing.html');
    for (const needle of ['class="brand"', 'class="badge-alpha"', 'id="site-nav"', 'id="theme-toggle"', 'id="menu-toggle"', 'class="rows"', 'class="cards"', 'class="split"', 'class="code"', 'class="close"', 'class="foot"']) {
      assert.ok(src.includes(needle), `landing lacks ${needle}`);
    }
    assert.equal([...src.matchAll(/class="hl"/g)].length, 1);
    assert.match(src, /<div class="hero-visual"[^>]*>\s*(<!--[\s\S]*?-->\s*)*<\/div>/, 'hero-visual must be empty apart from comments');
  });

  test('doc has sidebar, article, on this page and pager, and needs no script to navigate', () => {
    const src = text('templates', 'doc.html');
    for (const needle of ['class="doc-side"', 'class="doc-nav"', 'class="doc-main"', 'class="prose"', 'class="doc-toc"', 'class="doc-pager"', 'aria-current="page"']) {
      assert.ok(src.includes(needle), `doc lacks ${needle}`);
    }
  });
});

describe('nothing loads from another host, and no forbidden names', () => {
  const files = () => [
    ...walk(dir('css')), ...walk(dir('previews')), ...walk(dir('templates')),
    ...readdirSync(dir('assets')).filter((f) => /\.(js|svg)$/.test(f)).map((f) => path.join(dir('assets'), f)),
  ];
  test('no loaded resource points off the local origin', () => {
    const hits = [];
    for (const f of files()) {
      for (const ref of loaded(readFileSync(f, 'utf8'))) {
        if (/^(https?:)?\/\//i.test(ref) && !ref.startsWith('http://www.w3.org/')) hits.push(`${path.relative(ROOT, f)}: ${ref}`);
      }
    }
    assert.deepEqual(hits, []);
  });
  test('no http(s) URL at all in css/ or the scripts', () => {
    const hits = files().filter((f) => /\.(css|js)$/.test(f)).filter((f) => /https?:\/\//.test(readFileSync(f, 'utf8')));
    assert.deepEqual(hits.map((f) => path.relative(ROOT, f)), []);
  });
  test('previews and templates do not mention Optimax', () => {
    const hits = files().filter((f) => f.endsWith('.html')).filter((f) => /optimax/i.test(readFileSync(f, 'utf8')));
    assert.deepEqual(hits.map((f) => path.relative(ROOT, f)), []);
  });
});
