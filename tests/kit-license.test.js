// The licence a site names: `license` in site.config.yaml, MIT by default. The landing page's closing line and
// the footer of every page say it, so a project under another licence never ships "MIT licensed".
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { ConfigError, parseConfig } from '../kit/engine/config.mjs';
import { build } from '../kit/engine/build.mjs';
import { unitSuite } from '../kit/suites/unit.mjs';
import { FIXTURE_REPO, textOf } from './kit-helpers.mjs';

const BASE = `kit: 0.3.0
name: Demo
slug: demo
tagline: A demo
description: A demo project.
stage: alpha
version: 1.2.3
repo: https://github.com/alo-exp/demo
`;
const errorsOf = (text) => {
  try { parseConfig(text, { dir: os.tmpdir() }); } catch (error) { assert.ok(error instanceof ConfigError, String(error)); return error.errors; }
  return [];
};

// The fixture names every key, license: MIT among them; `license` replaces that line, and null removes it.
async function built(license) {
  const repo = mkdtempSync(path.join(os.tmpdir(), 'alo-kit-license-'));
  cpSync(FIXTURE_REPO, repo, { recursive: true });
  const site = path.join(repo, 'site');
  const file = path.join(site, 'site.config.yaml');
  const source = readFileSync(file, 'utf8');
  assert.match(source, /^license: MIT$/m);
  writeFileSync(file, source.replace(/^license: MIT\n/m, license === null ? '' : `license: ${license}\n`));
  const out = path.join(repo, 'dist');
  await build({ siteDir: site, outDir: out, siteUrl: 'https://sample.alolabs.dev/', externalRoot: repo });
  const page = (rel) => textOf(readFileSync(path.join(out, rel), 'utf8'));
  return { landing: page('index.html'), doc: page('docs/index.html') };
}

describe('license in site.config.yaml', () => {
  test('defaults to MIT', () => {
    assert.equal(parseConfig(BASE, { dir: os.tmpdir() }).license, 'MIT');
  });

  test('takes a short licence name, trimmed', () => {
    assert.equal(parseConfig(`${BASE}license: "  BUSL 1.1 "\n`, { dir: os.tmpdir() }).license, 'BUSL 1.1');
    assert.equal(parseConfig(`${BASE}license: Apache-2.0\n`, { dir: os.tmpdir() }).license, 'Apache-2.0');
  });

  test('rejects an empty, long, non-text or markup value', () => {
    for (const bad of ['""', '42', '[MIT]', 'MIT_2', `"${'x'.repeat(41)}"`, '"MIT <b>"', '"MIT & co"']) {
      const errors = errorsOf(`${BASE}license: ${bad}\n`);
      assert.equal(errors.length, 1, `${bad}: ${errors.join('; ')}`);
      assert.match(errors[0], /license: /);
    }
  });
});

describe('the licence on the built pages', () => {
  test('MIT by default, in the closing line and in the footer of the landing page and the content pages', async () => {
    const { landing, doc } = await built(null);
    assert.match(landing, /MIT licensed and built in the open\./);
    for (const page of [landing, doc]) assert.match(page, /· MIT licensed ·/);
  });

  test('another licence replaces MIT everywhere it was named', async () => {
    const { landing, doc } = await built('BUSL 1.1');
    assert.match(landing, /BUSL 1\.1 licensed and built in the open\./);
    for (const page of [landing, doc]) {
      assert.match(page, /· BUSL 1\.1 licensed ·/);
      assert.doesNotMatch(page, /MIT licensed/);
    }
  });
});

// The shared unit suite that every site runs must accept the licence the site names, not only MIT.
const buslSite = (() => {
  const repo = mkdtempSync(path.join(os.tmpdir(), 'alo-kit-license-suite-'));
  cpSync(FIXTURE_REPO, repo, { recursive: true });
  const file = path.join(repo, 'site', 'site.config.yaml');
  writeFileSync(file, readFileSync(file, 'utf8').replace(/^license: MIT$/m, 'license: BUSL 1.1'));
  return path.join(repo, 'site');
})();
unitSuite({ siteDir: buslSite });
