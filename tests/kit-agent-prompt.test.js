// The agent prompt the kit ships (kit/AGENT-PROMPT.md) and the AGENTS.md every site gets from it. The prompt names
// commands, configuration keys, placeholders, house classes and tokens, paths and managed files: each must be one the
// code has. The paths a site makes are checked against a site that `alo-site create` has just written.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { TOP_KEYS, loadConfig } from '../kit/engine/config.mjs';
import { houseTokens } from '../kit/engine/doctor.mjs';
import { managedFiles, scaffold } from '../kit/engine/scaffold.mjs';
import { LANDING_KEYS } from '../kit/engine/shared.mjs';
import { pathsIn, read, ROOT, siteFileExists } from './helpers.mjs';
import { tempDir } from './kit-helpers.mjs';

const text = read('kit/AGENT-PROMPT.md');
const TEMPLATE_PKG = JSON.parse(read('kit/template/package.json'));
const COMMANDS = ['create', 'build', 'preview', 'og', 'doctor', 'upgrade'];
const COUNT = { one: 1, two: 2, three: 3, four: 4, five: 5 };
const REPO = 'https://github.com/alo-exp/sample';
// Paths the prompt names that exist only in a site after npm install, or in the site's own tree, not in the kit.
const SITE_OWN = new Set(['site/', 'dist/', 'index.md', 'package-lock.json', '../package.json']);

// The text of one "## " section of the prompt, from its heading up to the next.
function section(heading) {
  const from = text.indexOf(`## ${heading}`);
  assert.ok(from >= 0, `the prompt has no "## ${heading}" section`);
  const rest = text.slice(from + 3);
  const next = rest.search(/\n## /);
  return next < 0 ? rest : rest.slice(0, next);
}

// GitHub's id for a heading: lower case, punctuation dropped, spaces turned into hyphens.
const slug = (heading) => heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s/g, '-');

// A site as `alo-site create` writes it: the files it holds are the ones the prompt may name.
async function freshSite() {
  const root = await tempDir('agent-prompt');
  const dir = path.join(root, 'site');
  const { files } = await scaffold({ dir, name: 'Sample', repo: REPO });
  return { root, dir, config: loadConfig(dir), files };
}

describe('kit/AGENT-PROMPT.md: what it names is what the kit has', () => {
  test('the commands it names are CLI commands, and upgrade is always given a version', () => {
    const named = [...text.matchAll(/alo-site(?:\.mjs")?\s+([a-z]+)/g)].map((m) => m[1]);
    assert.ok(named.includes('create') && named.includes('upgrade'), 'the prompt names create and upgrade');
    assert.deepEqual(named.filter((c) => !COMMANDS.includes(c)), [], 'commands the CLI does not have');
    const versions = [...text.matchAll(/alo-site upgrade([^\n`]*)/g)].map((m) => m[1].trim());
    assert.ok(versions.length >= 2, 'the prompt shows upgrade more than once');
    assert.deepEqual(versions.filter((v) => !/^(<version>|\d+\.\d+\.\d+)/.test(v)), [], 'upgrade without a version: the CLI needs one');
  });

  test('the npm scripts it runs are scripts a site defines', () => {
    const scripts = [...text.matchAll(/\bnpm run ([\w:-]+)/g)].map((m) => m[1]);
    if (/\bnpm test\b/.test(text)) scripts.push('test');
    assert.ok(scripts.length >= 5, 'the prompt runs the site scripts');
    assert.deepEqual(scripts.filter((s) => !(s in TEMPLATE_PKG.scripts)), []);
    assert.ok('@playwright/test' in TEMPLATE_PKG.devDependencies, 'npx playwright install needs the package a site installs');
  });

  test('the configuration keys it names are keys the kit reads, and the og keys are headline and subline', () => {
    // The values and sub-keys the Configure section names in backticks. Every other bare word there is a top-level key.
    const VALUES = ['alpha', 'beta', 'stable', 'docs', 'help', 'id', 'summary'];
    const named = [...section('Configure').matchAll(/`([a-z][A-Za-z]*)`/g)].map((m) => m[1]);
    assert.ok(named.includes('sections') && named.includes('externalDocs'), 'the Configure section names the lists');
    assert.deepEqual(named.filter((w) => !TOP_KEYS.includes(w) && !VALUES.includes(w)), [], 'keys the kit does not read');
    // og.png is the social preview file, not a key.
    const og = [...text.matchAll(/`og\.(\w+)`/g)].map((m) => m[1]).filter((k) => k !== 'png');
    assert.ok(og.length >= 1, 'the prompt names an og key');
    assert.deepEqual(og.filter((k) => !['headline', 'subline'].includes(k)), []);
  });

  test('the placeholders it uses are landing values the build fills', () => {
    const used = [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
    assert.ok(used.length >= 4, 'the prompt names the placeholders');
    assert.deepEqual(used.filter((k) => !LANDING_KEYS.includes(k)), []);
  });

  test('the house classes it names are in css/alo.css, and the custom properties are house tokens', () => {
    const css = read('css/alo.css');
    // A bare extension, such as `.md`, names a kind of file; only class names are checked here.
    const classes = [...text.matchAll(/`\.([a-z][\w-]*)`/g)].map((m) => m[1]).filter((c) => !/^(md|html|css|js|mjs|json|svg|png|yaml|woff2)$/.test(c));
    assert.ok(classes.length >= 8, 'the prompt names house classes');
    assert.deepEqual(classes.filter((c) => !new RegExp(`\\.${c}(?![\\w-])`).test(css)), []);
    const tokens = houseTokens();
    const named = [...text.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]);
    assert.ok(named.length >= 3, 'the prompt names tokens');
    assert.deepEqual(named.filter((t) => !tokens.has(t)), []);
  });

  test('the paths it names exist in the repository, or are files that create writes', async () => {
    const { files } = await freshSite();
    const made = new Set([...files, ...files.map((f) => f.replace(/^site\//, ''))]);
    const exists = (p) => SITE_OWN.has(p) || made.has(p) || siteFileExists(p);
    // A markdown link is checked on its own below, so its label alone is read here.
    const bare = text.replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, '$1');
    // A bare extension, such as `.md`, names a kind of file, not a path.
    const named = pathsIn(bare, exists).filter((p) => !/^\.\w+$/.test(p));
    assert.ok(named.length >= 8, 'the prompt names paths');
    assert.deepEqual([...new Set(named.filter((p) => !exists(p)))], []);
  });

  test('its links resolve: anchors name headings of the prompt, and page links name pages of the sample site', () => {
    const headings = [...text.matchAll(/^## (.+)$/gm)].map((m) => slug(m[1]));
    for (const [, , target] of text.matchAll(/\[([^\]\n]+)\]\(([^)\s]+)\)/g)) {
      if (/^https?:\/\//.test(target)) continue;
      if (target.startsWith('#')) {
        assert.ok(headings.includes(target.slice(1)), `${target} names no heading of the prompt`);
        continue;
      }
      // A relative page link is written from a Docs page, so it resolves from content/docs/.
      const [file, anchor] = target.split('#');
      const page = path.join(ROOT, 'kit/template/content/docs', file);
      assert.ok(existsSync(page), `${target} names no page of the sample site`);
      if (anchor) {
        const ids = [...readFileSync(page, 'utf8').matchAll(/^## (.+)$/gm)].map((m) => slug(m[1]));
        assert.ok(ids.includes(anchor), `${target} names no heading with that id`);
      }
    }
  });
});

describe('kit/AGENT-PROMPT.md: what it says about the site that create makes', () => {
  test('the managed files it names are the ones the kit renders, and the number is right', async () => {
    const { config } = await freshSite();
    const labels = managedFiles(config).map((m) => m.label.replace(/^site\//, ''));
    assert.ok(labels.includes('AGENTS.md'), 'the kit manages AGENTS.md');
    const sentence = text.match(/It is one of (\w+) managed files/);
    assert.ok(sentence, 'the prompt says how many managed files there are');
    assert.equal(COUNT[sentence[1]], labels.length, `the prompt says ${sentence[1]}; the kit manages ${labels.length}: ${labels.join(', ')}`);
    for (const label of labels) assert.ok(text.includes(`\`${label}\``), `${label} is managed, but the prompt does not name it`);
  });

  test('Create says what create writes at the repository root, and that it refuses to replace it', () => {
    const create = section('Create the site');
    for (const needle of ['`AGENTS.md`', '`CLAUDE.md`', '`.github/workflows/pages.yml`', 'refuses']) {
      assert.ok(create.includes(needle), `Create lacks ${needle}`);
    }
  });

  test('Ship commits the agent brief with the workflow', () => {
    const ship = section('Ship');
    for (const needle of ['`AGENTS.md`', '`CLAUDE.md`', '`package-lock.json`', '`.github/workflows/pages.yml`']) {
      assert.ok(ship.includes(needle), `Ship lacks ${needle}`);
    }
  });

  test('Keep it current says where a coding agent\'s own notes go', () => {
    const keep = section('Keep it current');
    assert.ok(keep.includes('`AGENTS.md`') && keep.includes('`CLAUDE.md`'), 'Keep it current names both files');
  });

  test('it says the commands run in the site folder, which is site/ by default', () => {
    assert.doesNotMatch(text, /\b(?:in|inside) `site\/`/);
    assert.match(text, /the site folder \(`site\/` by default\)/);
  });

  test('the widths it names for the browser checks are the widths the suite checks', () => {
    assert.match(read('kit/suites/e2e-checks.js'), /const WIDTHS = \[360, 768, 1440\];/);
    assert.ok(text.includes('360, 768 and 1440 px'), 'the prompt names the widths');
  });
});
