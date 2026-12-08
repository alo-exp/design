import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from './helpers.mjs';
import * as checkAccent from '../scripts/check-accent.mjs';

const SCRIPT = path.join(ROOT, 'scripts', 'check-accent.mjs');
const run = (args = []) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

// The house accent (magenta #B5179E) as the checker reads it from a JSON file: five tokens per theme.
const REFERENCE = {
  light: { 'accent-fill': '#B5179E', 'on-accent': '#FFFFFF', 'on-accent-large': '#FFFFFF', accent: '#B5179E', 'accent-soft': 'rgba(181,23,158,.07)' },
  dark: { 'accent-fill': '#B5179E', 'on-accent': '#FFFFFF', 'on-accent-large': '#FFFFFF', accent: '#CF68C0', 'accent-soft': 'rgba(181,23,158,.13)' },
};
const withFile = (json) => {
  const f = path.join(mkdtempSync(path.join(tmpdir(), 'alo-accent-')), 'accent.json');
  writeFileSync(f, JSON.stringify(json));
  return f;
};

describe('scripts/check-accent.mjs', () => {
  test('checks five accent tokens: 4.5:1 for text, 3:1 for on-accent-large (large text only)', () => {
    assert.deepEqual(checkAccent.TOKENS, ['accent-fill', 'on-accent', 'on-accent-large', 'accent', 'accent-soft']);
    assert.equal(checkAccent.MIN, 4.5);
    assert.equal(checkAccent.MIN_LARGE, 3);
  });

  test('passes for the shipped accent (no arguments)', () => {
    const r = run();
    assert.equal(r.status, 0, r.stderr + r.stdout);
  });

  test('passes for an explicit good accent file', () => {
    const r = run([withFile(REFERENCE)]);
    assert.equal(r.status, 0, r.stderr + r.stdout);
  });

  test('fails with a clear message when on-accent on accent-fill is under 4.5:1', () => {
    const bad = structuredClone(REFERENCE);
    bad.light['on-accent'] = '#1A0610'; // near-black ink is 3.32:1 on the magenta fill
    const r = run([withFile(bad)]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /light/);
    assert.match(r.stderr, /on-accent on accent-fill/);
    assert.match(r.stderr, /4\.5/);
  });

  test('fails when on-accent-large on accent-fill is under 3:1 (the large-text rule)', () => {
    const bad = structuredClone(REFERENCE);
    bad.dark['on-accent-large'] = '#DD8FD0'; // 2.49:1 on the accent fill
    const r = run([withFile(bad)]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /dark: on-accent-large on accent-fill/);
    assert.match(r.stderr, /needs 3:1/);
  });

  test('fails when on-accent-large is missing from a theme', () => {
    const bad = structuredClone(REFERENCE);
    delete bad.light['on-accent-large'];
    const r = run([withFile(bad)]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /light.*on-accent-large/);
  });

  test('fails when accent text is under 4.5:1 on a surface', () => {
    const bad = structuredClone(REFERENCE);
    bad.light.accent = '#CF68C0'; // the dark-theme text accent is too pale on warm paper
    const r = run([withFile(bad)]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /accent on background/);
  });

  test('fails when a theme or a token is missing', () => {
    const bad = structuredClone(REFERENCE);
    delete bad.dark['accent-soft'];
    const r = run([withFile(bad)]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /dark.*accent-soft/);
  });
});
