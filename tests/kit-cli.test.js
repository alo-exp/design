// Step 4 of the site kit: the alo-site command. build, preview and og are here; create, doctor and
// upgrade arrive with step 5 and are dispatched to their own modules.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { BIN, FIXTURE_REPO, chromiumEnv, cli, listFiles, read } from './kit-helpers.mjs';

const copy = () => {
  const repo = mkdtempSync(path.join(os.tmpdir(), 'alo-kit-cli-'));
  cpSync(FIXTURE_REPO, repo, { recursive: true });
  return path.join(repo, 'site');
};
const fails = (promise, pattern, code = 1) => assert.rejects(promise, (error) => {
  assert.equal(error.code, code);
  assert.match(error.stderr, pattern);
  return true;
});

describe('alo-site build', () => {
  test('builds the site in the working directory into dist, and says what it built', async () => {
    const site = copy();
    const { stdout } = await cli(['build'], { cwd: site });
    assert.match(stdout, /^Built Sample 1\.4\.2 site for https:\/\/alo-exp\.github\.io\/sample\/ in dist \(10 Docs and Help pages\)$/m);
    assert.ok((await listFiles(path.join(site, 'dist'))).includes('index.html'));
  });

  test('--site, --out and --url choose the site, the folder and the address; SITE_URL works too', async () => {
    const site = copy();
    const out = path.join(os.tmpdir(), `alo-kit-cli-out-${process.pid}`);
    const { stdout } = await cli(['build', '--site', site, '--out', out, '--url', 'https://x.example/p'], { cwd: os.tmpdir() });
    assert.match(stdout, /for https:\/\/x\.example\/p\//);
    assert.match(await read(out, 'index.html'), /<link rel="canonical" href="https:\/\/x\.example\/p\/">/);
    const viaEnv = await cli(['build', '--site', site, '--out', out], { cwd: os.tmpdir(), env: { ...chromiumEnv(), SITE_URL: 'https://y.example/' } });
    assert.match(viaEnv.stdout, /for https:\/\/y\.example\//);
  });

  test('a failing build exits 1 with "Build failed:" and the problems', async () => {
    const site = copy();
    writeFileSync(path.join(site, 'content', 'docs', 'bad.md'), '---\ntitle: Bad\n---\n\n# h1\n');
    await fails(cli(['build'], { cwd: site }), /^Build failed: .*content problems?/s);
    assert.ok(!(await listFiles(site)).includes('dist/index.html'));
    const broken = copy();
    writeFileSync(path.join(broken, 'site.config.yaml'), 'name: 1\n');
    await fails(cli(['build'], { cwd: broken }), /Build failed: site\.config\.yaml has \d+ problems/);
  });
});

describe('alo-site og', () => {
  test('draws og.png into the site folder', async () => {
    const site = copy();
    rmSync(path.join(site, 'og.png'));
    const { stdout } = await cli(['og'], { cwd: site });
    assert.match(stdout, /Wrote og\.png/);
    const bytes = readFileSync(path.join(site, 'og.png'));
    assert.equal(bytes.readUInt32BE(16), 1200);
    assert.equal(bytes.readUInt32BE(20), 630);
  });
});

describe('alo-site preview', () => {
  test('builds, then serves the site at the path of its url, with a 404 page', async () => {
    const site = copy();
    const child = spawn(process.execPath, [BIN, 'preview', '--port', '0'], { cwd: site, env: chromiumEnv() });
    try {
      const url = await new Promise((resolve, reject) => {
        let text = '';
        child.stdout.on('data', (chunk) => { text += chunk; const m = text.match(/Serving .* at (http:\/\/127\.0\.0\.1:\d+\/\S*)/); if (m) resolve(m[1]); });
        child.on('exit', (code) => reject(new Error(`exited ${code}: ${text}`)));
        setTimeout(() => reject(new Error(`no URL after 20s: ${text}`)), 20000);
      });
      assert.match(url, /\/sample\/$/);
      assert.equal((await fetch(url)).status, 200);
      assert.match(await (await fetch(`${url}docs/`)).text(), /<h1>Sample documentation<\/h1>/);
      const lost = await fetch(`${url}nothing/here`);
      assert.equal(lost.status, 404);
      assert.match(await lost.text(), /No page at this address/);
    } finally { child.kill(); }
  });
});

describe('alo-site usage', () => {
  test('no command, --help and an unknown command print the usage with every command and exit non-zero or zero', async () => {
    const help = await cli(['--help']);
    for (const command of ['create', 'build', 'preview', 'og', 'doctor', 'upgrade']) assert.match(help.stdout, new RegExp(`\\b${command}\\b`));
    await fails(cli([]), /Usage: alo-site/, 2);
    await fails(cli(['frobnicate']), /unknown command "frobnicate"[\s\S]*Usage: alo-site/, 2);
    await fails(cli(['build', '--nope']), /Usage: alo-site/, 2);
  });
});
