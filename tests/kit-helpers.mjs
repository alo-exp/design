// Shared by the kit tests (tests/kit-*.test.js).
import { execFile } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { ROOT } from './helpers.mjs';

const run = promisify(execFile);
export const KIT_FIXTURES = path.join(ROOT, 'tests', 'fixtures', 'kit');
// A repository root with a package.json (the version source), a site folder and an external doc source.
export const FIXTURE_REPO = path.join(KIT_FIXTURES, 'repo');
export const FIXTURE_SITE = path.join(FIXTURE_REPO, 'site');
export const fixtureContent = (name) => path.join(KIT_FIXTURES, 'content', name);
export const BIN = path.join(ROOT, 'kit', 'bin', 'alo-site.mjs');

// Playwright's chromium in this container is not at its default path.
export function chromiumEnv() {
  const env = { ...process.env };
  if (!env.ALO_SITE_CHROMIUM && existsSync('/opt/pw-browsers/chromium')) env.ALO_SITE_CHROMIUM = '/opt/pw-browsers/chromium';
  return env;
}

export const tempDir = (name = 'kit') => mkdtemp(path.join(os.tmpdir(), `alo-${name}-`));

// Runs the real CLI.
export function cli(args, { cwd = ROOT, env = chromiumEnv() } = {}) {
  return run(process.execPath, [BIN, ...args], { cwd, env });
}

export { canonical, decodeEntities, listFiles, meta, read, tags, textOf } from '../kit/suites/lib.mjs';
