import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from './helpers.mjs';

const SCRIPT = path.join(ROOT, 'scripts', 'check-accent.mjs');
const run = (args = []) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

const OPTIMAX = {
  light: { 'accent-fill': '#D2400C', 'on-accent': '#FFFFFF', accent: '#AE3306', 'accent-soft': 'rgba(210,64,12,.11)' },
  dark: { 'accent-fill': '#FF6B35', 'on-accent': '#160703', accent: '#FF8A5C', 'accent-soft': 'rgba(255,107,53,.13)' },
};
const withFile = (json) => {
  const f = path.join(mkdtempSync(path.join(tmpdir(), 'alo-accent-')), 'accent.json');
  writeFileSync(f, JSON.stringify(json));
  return f;
};

describe('scripts/check-accent.mjs', () => {
  test('passes for the shipped accent (no arguments)', () => {
    const r = run();
    assert.equal(r.status, 0, r.stderr + r.stdout);
  });

  test('passes for an explicit good accent file', () => {
    const r = run([withFile(OPTIMAX)]);
    assert.equal(r.status, 0, r.stderr + r.stdout);
  });

  test('fails with a clear message when on-accent on accent-fill is under 4.5:1', () => {
    const bad = structuredClone(OPTIMAX);
    bad.light['on-accent'] = '#EEEEEE';
    const r = run([withFile(bad)]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /light/);
    assert.match(r.stderr, /on-accent on accent-fill/);
    assert.match(r.stderr, /4\.5/);
  });

  test('fails when accent text is under 4.5:1 on a surface', () => {
    const bad = structuredClone(OPTIMAX);
    bad.light.accent = '#FF8A5C'; // the dark-theme text accent is too pale on warm paper
    const r = run([withFile(bad)]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /accent on background/);
  });

  test('fails when a theme or a token is missing', () => {
    const bad = structuredClone(OPTIMAX);
    delete bad.dark['accent-soft'];
    const r = run([withFile(bad)]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /dark.*accent-soft/);
  });
});
