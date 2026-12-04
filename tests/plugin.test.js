import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { ROOT, read } from './helpers.mjs';

test('.claude-plugin/plugin.json describes the alo-design plugin', () => {
  const p = JSON.parse(read('.claude-plugin', 'plugin.json'));
  assert.equal(p.name, 'alo-design');
  assert.match(p.version, /^\d+\.\d+\.\d+$/);
  assert.ok(p.description.length > 20);
  assert.deepEqual(p.author, { name: 'Ālo Labs', url: 'https://alolabs.dev' });
  assert.equal(p.license, 'MIT');
  assert.equal(p.homepage, 'https://github.com/alo-exp/design');
  assert.equal(p.repository, 'https://github.com/alo-exp/design');
});

test('package.json is private ESM, node>=22, with exactly pinned devDependencies and the two scripts', () => {
  const pkg = JSON.parse(read('package.json'));
  const plugin = JSON.parse(read('.claude-plugin', 'plugin.json'));
  assert.equal(pkg.private, true);
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.engines.node, '>=22');
  assert.equal(pkg.version, plugin.version, 'package.json and plugin.json versions must agree');
  assert.equal(pkg.scripts.test, 'node --test tests/*.test.js');
  assert.equal(pkg.scripts.build, 'node scripts/build-tokens.mjs');
  for (const [name, version] of Object.entries(pkg.devDependencies)) assert.match(version, /^\d+\.\d+\.\d+$/, `${name} must be pinned exactly`);
  for (const [name, version] of Object.entries({ '@google/design.md': '0.4.0', '@fontsource-variable/hanken-grotesk': '5.3.0',
    '@fontsource-variable/geist-mono': '5.3.0', '@playwright/test': '1.65.0' })) assert.equal(pkg.devDependencies[name], version, name);
});

test('the site kit engine runs on exactly pinned dependencies: marked and yaml (yaml is no longer a devDependency)', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.deepEqual(pkg.dependencies, { marked: '18.4.0', yaml: '2.9.1' });
  assert.equal(pkg.devDependencies.yaml, undefined);
  for (const [name, version] of Object.entries(pkg.dependencies)) assert.match(version, /^\d+\.\d+\.\d+$/, `${name} must be pinned exactly`);
});

test('the package exposes the site kit: the alo-site command, the engine and the shared suites, and ships only what a site needs', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.deepEqual(pkg.bin, { 'alo-site': 'kit/bin/alo-site.mjs' });
  assert.deepEqual(pkg.exports, {
    './site': './kit/engine/build.mjs', './site/unit': './kit/suites/unit.mjs', './site/e2e': './kit/suites/e2e.mjs', './package.json': './package.json',
  });
  for (const file of [...Object.values(pkg.exports), pkg.bin['alo-site']]) assert.ok(existsSync(path.join(ROOT, file)), `${file} is missing`);
  for (const dir of ['kit', 'css', 'assets', 'templates']) assert.ok(pkg.files.includes(dir), `files lacks ${dir}`);
  assert.ok(!pkg.files.some((f) => /tests|node_modules|e2e/.test(f)));
  assert.match(read('kit', 'bin', 'alo-site.mjs'), /^#!\/usr\/bin\/env node\n/);
  assert.ok(statSync(path.join(ROOT, 'kit', 'bin', 'alo-site.mjs')).mode & 0o111, 'the command is executable');
});

test('the lockfile is committed and node_modules is ignored', () => {
  assert.ok(JSON.parse(read('package-lock.json')).packages['node_modules/@google/design.md']);
  assert.match(read('.gitignore'), /^node_modules\/?$/m);
});

test('the kit version is the package version: the sample site\'s kit: says so, and so does the scaffold\'s pin', () => {
  const pkg = JSON.parse(read('package.json'));
  const fixture = read('tests', 'fixtures', 'kit', 'repo', 'site', 'site.config.yaml');
  assert.equal(fixture.match(/^kit: (\S+)/m)[1], pkg.version);
  assert.match(read('kit', 'template', 'package.json'), /"alo-design": "github:alo-exp\/design#v@@kit@@"/);
  assert.equal(JSON.parse(read('package-lock.json')).version, pkg.version);
  assert.equal(JSON.parse(read('package-lock.json')).packages[''].version, pkg.version);
});
