import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers.mjs';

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

test('the lockfile is committed and node_modules is ignored', () => {
  assert.ok(JSON.parse(read('package-lock.json')).packages['node_modules/@google/design.md']);
  assert.match(read('.gitignore'), /^node_modules\/?$/m);
});
