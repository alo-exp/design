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

// The retired Optimax accent and the stale token count. Assembled from pieces, as above.
const RETIRED = [
  ['d2', '400c'], ['ae', '3306'], ['ff', '6b35'], ['ff', '8a5c'], ['1607', '03'],
  ['rgba(210,', '64,12'], ['rgba(255,', '107,53'], ['vermi', 'lion'], ['fo', 'ur accent', ' tokens'],
].map((p) => p.join(''));

test('no retired accent value, no retired accent word, and no stale token count is left in the repo (case-insensitive, file names too)', () => {
  const hits = [];
  for (const file of walk(ROOT)) {
    const rel = path.relative(ROOT, file);
    const haystacks = [rel, readFileSync(file, 'utf8')];
    for (const word of RETIRED) if (haystacks.some((h) => h.toLowerCase().includes(word))) hits.push(`${rel}: "${word}"`);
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

// The site kit is shared by every Ālo Labs project: it must not carry any one project's name.
// Assembled from pieces, so this file does not contain the word itself.
test('the site kit and its fixtures never mention another project (kit/ and tests/fixtures/kit/, file names too)', () => {
  const word = ['opti', 'max'].join('');
  const files = [...walk(path.join(ROOT, 'kit')), ...walk(path.join(ROOT, 'tests', 'fixtures', 'kit'))];
  assert.ok(files.length > 5, 'expected kit files to check');
  const hits = files.filter((file) => [path.relative(ROOT, file), readFileSync(file, 'utf8')].some((h) => h.toLowerCase().includes(word))).map((f) => path.relative(ROOT, f));
  assert.deepEqual(hits, []);
});
