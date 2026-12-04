import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { ROOT, walk, read, frontMatter } from './helpers.mjs';

// One house accent. The five accent tokens are a fixed house token set, shared by every Ālo Labs project like the
// neutrals: no project chooses, changes or overrides them. The first test rejects the per-project wording the docs
// used to carry, in every file of the repo. The others require the docs and the favicon to say that the accent is
// the house accent, shared by every project. The phrases are written out here, so this file is left out of the scan.
const SELF = path.join('tests', 'house-accent.test.js');
const SHARED = /shared by every (Ālo Labs )?project/i;

// Each pattern is one way of making the accent a per-project choice. Matched case-insensitively against a whole file.
const PER_PROJECT = [
  /accent per (project|site)/i,
  /per[- ]project accent/i,
  /project[- ]owned/i,
  /project overrides?/i,
  /project tokens?/i,
  /\b(a|each|any) project('s)? (changes?|overrides?|edits?|restyles?|chooses?|picks?)\b/i,
  /project'?s (own |five |light |dark |)?accent/i,
  /\bthe project accent\b/i,
  /\bown accent\b/i,
  /reference accent/i,
  /changing the (five )?accent/i,
  /\bchanges? (only )?the (five |one )?accent/i,
  /\boverrides? the (five |one )?accent/i,
];

// A line that mentions both the accent and a project must also say that the accent is the house's, shared or the same.
const HOUSE_WORD = /house|shared|the same|unchanged/i;

function perProjectHits(rel, text) {
  const hits = PER_PROJECT.flatMap((re) => {
    const m = text.match(re);
    return m ? [`${rel}: "${m[0]}"`] : [];
  });
  text.split('\n').forEach((line, i) => {
    if (/accent/i.test(line) && /\bprojects?\b/i.test(line) && !HOUSE_WORD.test(line)) {
      hits.push(`${rel}:${i + 1}: ${line.trim().slice(0, 140)}`);
    }
  });
  return hits;
}

describe('one house accent, shared by every Ālo Labs project', () => {
  test('no file in the repo makes the accent a per-project choice', () => {
    const hits = [];
    for (const file of walk(ROOT)) {
      const rel = path.relative(ROOT, file);
      if (rel === SELF || path.basename(rel) === 'package-lock.json') continue;
      hits.push(...perProjectHits(rel, read(rel)));
    }
    assert.deepEqual(hits, []);
  });

  for (const file of ['DESIGN.md', 'DESIGN.dark.md', 'README.md', 'skills/alo-design/SKILL.md']) {
    test(`${file} says the house accent is shared by every project`, () => {
      const t = read(file);
      assert.match(t, /house accent/i);
      assert.match(t, SHARED);
    });
  }

  for (const file of ['DESIGN.md', 'DESIGN.dark.md']) {
    test(`${file}: one house accent in the description, and a fixed house token set in the prose`, () => {
      assert.match(frontMatter(path.join(ROOT, file)).description, /one house accent/);
      assert.match(read(file), /fixed house token set/);
    });
  }

  for (const file of ['assets/favicon.svg', 'css/alo.css', 'previews/colors.html', 'scripts/check-accent.mjs']) {
    test(`${file} names the house accent`, () => {
      assert.match(read(file), /house accent/i);
    });
  }

  test('the skill tells a project to keep the house accent unchanged', () => {
    assert.match(read('skills/alo-design/SKILL.md'), /house accent[^\n]*unchanged|unchanged[^\n]*house accent/i);
  });
});
