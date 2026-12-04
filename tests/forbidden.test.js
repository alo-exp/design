import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, walk, read } from './helpers.mjs';


// The words are assembled so that this file does not contain them itself.
const FORBIDDEN = [['silver', ' ', 'bullet'], ['silver', '-', 'bullet'], ['exo', '-', 'kernel']].map((p) => p.join(''));

test('forbidden spellings are absent from the whole repo (excluding node_modules and .git) (case-insensitive, file names too)', () => {
  const hits = [];
  for (const file of walk(ROOT)) {
    const rel = path.relative(ROOT, file);
    const haystacks = [rel, readFileSync(file, 'utf8')];
    for (const word of FORBIDDEN) if (haystacks.some((h) => h.toLowerCase().includes(word))) hits.push(`${rel}: "${word}"`);
  }
  assert.deepEqual(hits, []);
});

test('the prose spells it exokernel, without a hyphen', () => {
  assert.match(read('DESIGN.md'), /\bexokernel\b/);
});

test('nothing in the page CSS, scripts, templates or previews reads prefers-color-scheme (the favicon is the one exception)', () => {
  const files = [
    ...walk(path.join(ROOT, 'css')),
    ...walk(path.join(ROOT, 'assets')).filter((f) => f.endsWith('.js')),
    ...walk(path.join(ROOT, 'templates')),
    ...walk(path.join(ROOT, 'previews')),
  ];
  assert.ok(files.length > 15, 'expected files to check');
  const hits = files.filter((f) => readFileSync(f, 'utf8').includes('prefers-color-scheme')).map((f) => path.relative(ROOT, f));
  assert.deepEqual(hits, []);
  assert.match(read('assets/favicon.svg'), /prefers-color-scheme/, 'the favicon keeps its tab-strip exception');
});
