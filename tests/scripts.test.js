import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import { ROOT, existsSync, read } from './helpers.mjs';

// assets/theme-init.js runs in <head> before paint. It is run here against a minimal fake document.
function runInit({ key, stored = {}, storageThrows = false } = {}) {
  const classes = new Set();
  const html = {
    dataset: key ? { themeKey: key } : {},
    getAttribute: (name) => (name === 'data-theme-key' ? key ?? null : null),
    classList: { add: (c) => classes.add(c), contains: (c) => classes.has(c) },
  };
  const localStorage = {
    getItem(k) { if (storageThrows) throw new Error('denied'); return k in stored ? stored[k] : null; },
    setItem() {},
  };
  vm.runInNewContext(read('assets', 'theme-init.js'), { document: { documentElement: html }, localStorage });
  return { theme: html.dataset.theme, js: classes.has('js') };
}

describe('assets/theme-init.js', () => {
  test('exists', () => assert.ok(existsSync(path.join(ROOT, 'assets', 'theme-init.js'))));
  test('light by default, and adds class js', () => assert.deepEqual(runInit(), { theme: 'light', js: true }));
  test('applies a stored dark under the default key alo-theme', () => assert.equal(runInit({ stored: { 'alo-theme': 'dark' } }).theme, 'dark'));
  test('reads the key from <html data-theme-key>', () => {
    assert.equal(runInit({ key: 'demo-theme', stored: { 'demo-theme': 'dark' } }).theme, 'dark');
    assert.equal(runInit({ key: 'demo-theme', stored: { 'alo-theme': 'dark' } }).theme, 'light');
  });
  test('falls back to light on a bad value or when storage throws', () => {
    assert.equal(runInit({ stored: { 'alo-theme': 'sepia' } }).theme, 'light');
    assert.deepEqual(runInit({ storageThrows: true }), { theme: 'light', js: true });
  });
});

describe('assets/alo.js', () => {
  test('exists and handles the theme toggle, the menu toggle and copy buttons', () => {
    assert.ok(existsSync(path.join(ROOT, 'assets', 'alo.js')));
    const js = read('assets', 'alo.js');
    for (const hook of ['theme-toggle', 'menu-toggle', 'data-copy', 'aria-expanded', 'themeKey']) assert.ok(js.includes(hook), `alo.js lacks ${hook}`);
    assert.match(js, /'alo-theme'/);
    assert.doesNotThrow(() => new vm.Script(js));
  });
});

describe('generic scripts and favicon', () => {
  for (const file of ['assets/theme-init.js', 'assets/alo.js', 'assets/favicon.svg']) {
    test(`${file} names no project`, () => {
      assert.ok(existsSync(path.join(ROOT, file)), `${file} is missing`);
      assert.doesNotMatch(read(file), /optimax/i);
      assert.doesNotMatch(read(file), /https?:\/\/(?!www\.w3\.org\/2000\/svg)/, 'no URL to another host');
    });
  }

  test('favicon.svg has one accent hex, documented as the house accent shared by every project', () => {
    const svg = read('assets', 'favicon.svg');
    const NEUTRALS = new Set(['#16171a', '#f1f1ee']);
    const accents = [...new Set([...svg.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0].toLowerCase()))].filter((h) => !NEUTRALS.has(h));
    assert.deepEqual(accents, ['#f72585'], 'the only non-neutral colour is the house accent fill, hot pink #F72585');
    assert.doesNotMatch(svg, /PROJECT:/, 'the favicon names no per-project value');
    assert.match(svg, /<!--[\s\S]*house accent[\s\S]*every[\s\S]*-->/i, 'the comment says the house accent is the same in every project');
  });
});
