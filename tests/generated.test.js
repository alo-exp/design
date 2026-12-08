import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, read } from './helpers.mjs';

const GENERATED = ['css/alo-tokens.css', 'dist/tokens.dtcg.json', 'dist/theme.tailwind.css'];

describe('generated files', () => {
  const out = mkdtempSync(path.join(tmpdir(), 'alo-tokens-'));
  const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build-tokens.mjs'), '--out', out], { encoding: 'utf8' });

  test('the build script runs', () => {
    assert.equal(run.status, 0, `build-tokens failed:\n${run.stderr}${run.stdout}`);
  });

  for (const file of GENERATED) {
    test(`${file} equals fresh output (no drift)`, () => {
      assert.equal(readFileSync(path.join(out, file), 'utf8'), read(file), `${file} is stale: run npm run build`);
    });
  }

  test('css/alo-tokens.css defines both themes with color-scheme and never reads prefers-color-scheme', () => {
    const css = read('css/alo-tokens.css');
    assert.match(css, /^:root\{/m);
    assert.match(css, /^:root\[data-theme="dark"\]\{/m);
    assert.match(css, /color-scheme:light/);
    assert.match(css, /color-scheme:dark/);
    assert.match(css, /@media \(max-width:1100px\)/);
    assert.match(css, /@media \(max-width:640px\)/);
    assert.doesNotMatch(css, /prefers-color-scheme/);
    assert.doesNotMatch(css, /@import|url\(/, 'no requests to other hosts');
  });

  test('css/alo-tokens.css carries the five house accent tokens in each theme', () => {
    const css = read('css/alo-tokens.css');
    const block = (re) => Object.fromEntries([...css.match(re)[1].matchAll(/(--[\w-]+):([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
    const accent = (b) => Object.fromEntries(Object.entries(b).filter(([k]) => /^--(accent|on-accent)/.test(k)));
    assert.deepEqual(accent(block(/:root\{([^}]*)\}/)), {
      '--accent-fill': '#B5179E', '--on-accent': '#FFFFFF', '--on-accent-large': '#FFFFFF', '--accent': '#B5179E',
      '--accent-soft': 'rgba(181,23,158,.07)',
    });
    assert.deepEqual(accent(block(/:root\[data-theme="dark"\]\{([^}]*)\}/)), {
      '--accent-fill': '#B5179E', '--on-accent': '#FFFFFF', '--on-accent-large': '#FFFFFF', '--accent': '#CF68C0',
      '--accent-soft': 'rgba(181,23,158,.13)',
    });
  });

  test('dist/tokens.dtcg.json is W3C design-token JSON with the colours', () => {
    const json = JSON.parse(read('dist/tokens.dtcg.json'));
    assert.ok(json.colors ?? json.color, 'no colour group');
  });

  test('dist/theme.tailwind.css is a Tailwind v4 @theme block', () => {
    assert.match(read('dist/theme.tailwind.css'), /@theme\b/);
  });

  after(() => rmSync(out, { recursive: true, force: true }));
});
