// Step 4 of the site kit: the static server behaves like GitHub Pages: files live under a base path and
// anything missing gets 404.html with status 404.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { serve } from '../kit/engine/serve.mjs';

describe('serve', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'alo-kit-serve-'));
  mkdirSync(path.join(dir, 'docs', 'a'), { recursive: true });
  writeFileSync(path.join(dir, 'index.html'), '<h1>home</h1>');
  writeFileSync(path.join(dir, '404.html'), '<h1>lost</h1>');
  writeFileSync(path.join(dir, 'docs', 'a', 'index.html'), '<h1>a</h1>');
  writeFileSync(path.join(dir, 'x.css'), 'a{}');
  writeFileSync(path.join(dir, 'f.woff2'), 'font');
  writeFileSync(path.join(dir, 'o.png'), 'png');
  writeFileSync(path.join(dir, 'CNAME'), 'x.example\n');
  let project; let rooted;
  before(async () => { project = await serve(dir, '/proj/'); rooted = await serve(dir, '/'); });
  after(async () => { await project.close(); await rooted.close(); });

  const get = async (server, pathname, init) => { const r = await fetch(new URL(pathname, server.url), init); return { status: r.status, type: r.headers.get('content-type'), body: await r.text() }; };

  test('the url ends with the base path, on 127.0.0.1', () => {
    assert.match(project.url, /^http:\/\/127\.0\.0\.1:\d+\/proj\/$/);
    assert.match(rooted.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
  });
  test('serves files and directory indexes under the base path, with their types', async () => {
    const at = (p) => `${project.url.replace(/\/proj\/$/, '')}/proj/${p}`;
    assert.deepEqual(await get(project, at('')), { status: 200, type: 'text/html; charset=utf-8', body: '<h1>home</h1>' });
    assert.equal((await get(project, at('docs/a/'))).body, '<h1>a</h1>');
    assert.equal((await get(project, at('x.css'))).type, 'text/css; charset=utf-8');
    assert.equal((await get(project, at('f.woff2'))).type, 'font/woff2');
    assert.equal((await get(project, at('o.png'))).type, 'image/png');
    assert.equal((await get(project, at('CNAME'))).status, 200);
  });
  test('outside the base path, for a missing file, and for a directory without its slash: 404.html with status 404', async () => {
    const root = project.url.replace(/\/proj\/$/, '');
    for (const p of ['/', '/index.html', '/proj/nope', '/proj/docs/a', '/proj/docs/']) {
      const r = await get(project, `${root}${p}`);
      assert.equal(r.status, 404, p);
      assert.equal(r.body, '<h1>lost</h1>', p);
    }
  });
  test('cannot read outside the folder', async () => {
    const root = rooted.url;
    for (const p of ['/../etc/passwd', '/%2e%2e/etc/passwd', '/..%2f..%2fetc/passwd']) assert.equal((await get(rooted, new URL(p, root).href)).status, 404, p);
    const raw = await new Promise((resolve, reject) => {
      import('node:net').then(({ createConnection }) => {
        const socket = createConnection(Number(new URL(root).port), '127.0.0.1', () => socket.write('GET /../../../../etc/passwd HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'));
        let data = ''; socket.on('data', (c) => { data += c; }); socket.on('end', () => resolve(data)); socket.on('error', reject);
      });
    });
    assert.match(raw, /^HTTP\/1\.1 404/);
  });
  test('HEAD has no body, and nothing is cached', async () => {
    const r = await fetch(new URL('', project.url), { method: 'HEAD' });
    assert.equal(r.status, 200);
    assert.equal(await r.text(), '');
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });
  test('a malformed path is a 404, not a crash', async () => {
    assert.equal((await get(rooted, new URL('/%E0%A4%A', rooted.url).href)).status, 404);
    assert.equal((await get(rooted, rooted.url)).status, 200);
  });
});
