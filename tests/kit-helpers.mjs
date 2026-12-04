// Shared by the kit tests (tests/kit-*.test.js).
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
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

export async function listFiles(dir, prefix = '') {
  const out = [];
  for (const entry of await readdir(path.join(dir, prefix), { withFileTypes: true })) {
    const rel = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) out.push(...(await listFiles(dir, rel)));
    else out.push(rel);
  }
  return out.sort();
}

export const read = (dir, file) => readFile(path.join(dir, file), 'utf8');

export function decodeEntities(text) {
  return text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}
export const textOf = (html) => decodeEntities(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');

// Every tag with its attributes, e.g. { tag: 'a', attrs: { href: '#install' } }.
export function tags(html) {
  const out = [];
  for (const m of html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<([a-zA-Z][\w-]*)\b([^>]*)>/g)) {
    const attrs = {};
    for (const a of m[2].matchAll(/([:\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
      attrs[a[1].toLowerCase()] = decodeEntities(a[2] ?? a[3] ?? a[4] ?? '');
    }
    out.push({ tag: m[1].toLowerCase(), attrs });
  }
  return out;
}
export const meta = (html, key) => tags(html).find((t) => t.tag === 'meta' && (t.attrs.property === key || t.attrs.name === key))?.attrs.content;
export const canonical = (html) => tags(html).find((t) => t.tag === 'link' && t.attrs.rel === 'canonical')?.attrs.href;
