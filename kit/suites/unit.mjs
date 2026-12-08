// The shared unit checks of an Ālo Labs site: a site runs them in its own `npm test` so the house
// rules are checked the same way everywhere. Each check builds the site, for a project path and for a
// custom domain root, and reads the result.
//
//   unitSuite({ siteDir, describe, test, before }) -> void
//   doctorSuite({ siteDir, describe, test }) -> void       one test: the site has not drifted from the kit (alo-site doctor)
//
// `siteDir` is the folder with site.config.yaml. `describe`, `test` and `before` default to node:test's;
// they are parameters so a site can wrap them. The interface of unitSuite was frozen in plan step 1.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as nodeTest from 'node:test';
import { build } from '../engine/build.mjs';
import { loadConfig } from '../engine/config.mjs';
import { checkSite } from '../engine/doctor.mjs';
import { canonical, listFiles, meta, read, servedAt, tags, textOf } from './lib.mjs';

const ALLOWED_EXTENSIONS = new Set(['.html', '.css', '.js', '.svg', '.png', '.woff2', '.txt', '.xml']);
const NETWORK = /https?:\/\/|fetch\(|XMLHttpRequest|sendBeacon|import\(/;
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function unitSuite({ siteDir, describe = nodeTest.describe, test = nodeTest.test, before = nodeTest.before }) {
  const config = loadConfig(siteDir);
  const sectionIds = config.sections.map((s) => s.id);
  const isContentPage = (file) => new RegExp(`^(${sectionIds.join('|')})/(.*/)?index\\.html$`).test(file);
  const isSearchIndex = (file) => new RegExp(`^assets/search-(${sectionIds.join('|')})\\.[0-9a-f]{10}\\.js$`).test(file);
  // Hosts a page may link to: the configured ones, the house site and the repository's host.
  const hosts = new Set(['alolabs.dev', new URL(config.repo).hostname, ...config.allowedHosts]);
  const targets = [
    { name: 'project path, no trailing slash', siteUrl: `https://${config.repoOwner.toLowerCase()}.github.io/${config.repoName}` },
    { name: 'custom domain root', siteUrl: `https://${config.domain ?? `${config.slug}.alolabs.dev`}/` },
  ].map((target) => ({ ...target, root: target.siteUrl.endsWith('/') ? target.siteUrl : `${target.siteUrl}/` }));

  for (const target of targets) {
    describe(`${config.name} site build for ${target.name}`, () => {
      let dist; let files; let index; let notFound; let pages;
      before(async () => {
        dist = await mkdtemp(path.join(os.tmpdir(), `alo-${config.slug}-`));
        await build({ siteDir, siteUrl: target.siteUrl, outDir: dist });
        files = await listFiles(dist);
        index = await read(dist, 'index.html');
        notFound = await read(dist, '404.html');
        // Every HTML page in the build: the landing page, the 404 page and each content page.
        pages = await Promise.all(files.filter((f) => f.endsWith('.html')).map(async (file) => ({ file, html: await read(dist, file), at: servedAt(file, target.root) })));
      });

      test('emits the deployable file set', () => {
        for (const file of ['index.html', '404.html', 'favicon.svg', 'og.png', 'robots.txt', 'sitemap.xml']) assert.ok(files.includes(file), `missing ${file}`);
        for (const section of sectionIds) assert.ok(files.includes(`${section}/index.html`), `missing the ${section} landing page`);
        assert.equal(files.includes('CNAME'), Boolean(config.domain), 'CNAME is written when, and only when, a domain is configured');
      });

      test('contains only allowlisted public file types', () => {
        for (const file of files) {
          if (file === 'CNAME') continue;
          assert.ok(ALLOWED_EXTENSIONS.has(path.extname(file)), `unexpected file in dist: ${file}`);
          assert.doesNotMatch(file, /node_modules|package(-lock)?\.json|\.map$|\.md$|\.ya?ml$/);
        }
      });

      test('stylesheet and script names carry their content hash', async () => {
        const sheets = files.filter((f) => /^assets\/site\.[0-9a-f]{10}\.css$/.test(f));
        assert.equal(sheets.length, 1, `expected one hashed stylesheet, got ${sheets}`);
        for (const file of files.filter((f) => /^assets\/[\w-]+\.[0-9a-f]{10}\.(css|js)$/.test(f))) {
          const digest = createHash('sha256').update(await readFile(path.join(dist, file))).digest('hex');
          assert.ok(file.includes(digest.slice(0, 10)), `${file} does not match its content`);
        }
        for (const { file, html } of pages) {
          if (file === 'index.html' || file === '404.html' || isContentPage(file)) assert.ok(html.includes(sheets[0]), `${file} does not load ${sheets[0]}`);
        }
      });

      test('every reference resolves to a file under the base path, or is an allowed external link', async () => {
        assert.ok(pages.length >= 2 + sectionIds.length, 'expected the landing page, the 404 page and a landing page per section');
        const refs = [];
        for (const page of pages) {
          for (const { tag, attrs } of tags(page.html)) {
            for (const key of ['href', 'src']) {
              if (attrs[key] === undefined) continue;
              const identity = tag === 'link' && attrs.rel === 'canonical';
              refs.push({ from: page.file, at: page.at, tag, value: attrs[key], rel: attrs.rel ?? '', link: tag === 'a' || identity });
            }
          }
        }
        for (const css of files.filter((f) => f.endsWith('.css'))) {
          const source = await read(dist, css);
          assert.doesNotMatch(source, /@import/);
          for (const m of source.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
            if (m[1].startsWith('data:')) continue;
            refs.push({ from: css, at: target.root + css, tag: 'css', value: m[1], link: false });
          }
        }
        assert.ok(refs.length > 10, 'expected the site to reference its assets and links');
        for (const ref of refs) {
          if (ref.value.startsWith('#')) continue;
          const url = new URL(ref.value, ref.at);
          const where = `${ref.from}: <${ref.tag}> ${ref.value}`;
          if (!url.href.startsWith(target.root)) {
            assert.ok(ref.link, `${where} loads a resource from outside the site`);
            assert.equal(url.protocol, 'https:', where);
            // A content page may cite any https source in a text link, opened without an opener.
            if (isContentPage(ref.from) && !hosts.has(url.hostname)) assert.match(ref.rel, /\bnoopener\b/, `${where} lacks rel="noopener"`);
            else assert.ok(hosts.has(url.hostname), `${where} is not an allowed external link (allowedHosts in site.config.yaml)`);
            continue;
          }
          let local = decodeURIComponent(url.pathname.slice(new URL(target.root).pathname.length)) || 'index.html';
          if (local.endsWith('/')) local += 'index.html';
          assert.ok(existsSync(path.join(dist, local)), `${where} points at missing ${local}`);
          if (url.hash && local.endsWith('.html')) {
            const ids = tags(await read(dist, local)).map((t) => t.attrs.id);
            assert.ok(ids.includes(decodeURIComponent(url.hash.slice(1))), `${where} points at a missing anchor in ${local}`);
          }
        }
      });

      test('makes no external runtime requests, and never reads prefers-color-scheme', async () => {
        for (const { file, html } of pages) {
          for (const { tag, attrs } of tags(html)) {
            const loads = (tag === 'link' && attrs.rel !== 'canonical') || ['script', 'img', 'source', 'iframe', 'use'].includes(tag);
            const value = attrs.src ?? attrs.href ?? '';
            if (loads) assert.doesNotMatch(value, /^(https?:)?\/\//, `${file}: <${tag}> loads ${value}`);
          }
          for (const inline of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) assert.doesNotMatch(inline[1], /https?:\/\/|fetch\(|import\(/);
          assert.ok(!html.includes('prefers-color-scheme'), `${file} reads prefers-color-scheme`);
        }
        for (const file of files.filter((f) => /\.(css|js)$/.test(f))) {
          const source = await read(dist, file);
          assert.doesNotMatch(source, NETWORK, `${file} can reach the network`);
          assert.ok(!source.includes('prefers-color-scheme'), `${file} reads prefers-color-scheme`);
        }
      });

      test('light is the default: the stored choice key is this project\'s, and nothing follows the system', () => {
        for (const { file, html } of pages) {
          assert.match(html, new RegExp(`<html lang="en" data-theme-key="${escapeRe(config.themeKey)}">`), `${file} theme key`);
          assert.equal(meta(html, 'color-scheme'), 'light', `${file} color-scheme`);
          const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '';
          assert.match(script, /localStorage\.getItem\(key\)/, `${file} theme script`);
          assert.match(script, /theme = 'light'/, `${file} defaults to light`);
          assert.doesNotMatch(html, /data-theme="dark"/);
        }
      });

      test('canonical, Open Graph, sitemap and robots are absolute for this base', async () => {
        assert.equal(canonical(index), target.root);
        assert.equal(meta(index, 'og:url'), target.root);
        const image = meta(index, 'og:image');
        assert.equal(image, `${target.root}og.png`);
        assert.ok(files.includes('og.png'), 'og:image file is missing');
        assert.equal(meta(index, 'og:image:width'), '1200');
        assert.equal(meta(index, 'og:image:height'), '630');
        assert.equal(meta(index, 'og:site_name'), config.name);
        assert.equal(meta(index, 'twitter:card'), 'summary_large_image');
        const sitemap = await read(dist, 'sitemap.xml');
        assert.match(sitemap, new RegExp(`<loc>${escapeRe(target.root)}</loc>`));
        for (const page of pages.filter((p) => isContentPage(p.file))) {
          assert.ok(sitemap.includes(`<loc>${page.at}</loc>`), `sitemap.xml does not list ${page.at}`);
          assert.equal(canonical(page.html), page.at, `${page.file} canonical`);
          assert.equal(meta(page.html, 'og:url'), page.at, `${page.file} og:url`);
          assert.equal(meta(page.html, 'og:image'), `${target.root}og.png`, `${page.file} og:image`);
        }
        assert.match(await read(dist, 'robots.txt'), new RegExp(`^Sitemap: ${escapeRe(target.root)}sitemap\\.xml$`, 'm'));
        assert.match(notFound, /<meta name="robots" content="noindex">/);
      });

      test('shows the version from the configuration, and leaves no placeholder behind', () => {
        const shown = [...index.matchAll(/data-version="([^"]*)">([^<]*)</g)];
        assert.ok(shown.length >= 1, 'no element displays the version');
        for (const [, attr, shownText] of shown) {
          assert.equal(attr, config.version);
          assert.ok(shownText.includes(config.version), `displayed "${shownText}" lacks ${config.version}`);
        }
        assert.doesNotMatch(index, /\{\{\w+\}\}/, 'unfilled template placeholder');
        assert.doesNotMatch(notFound, /\{\{\w+\}\}/, 'unfilled template placeholder in 404.html');
        for (const page of pages.filter((p) => isContentPage(p.file))) {
          // Page text may quote braces, so only the layout's own {{name}} placeholders are checked.
          assert.doesNotMatch(page.html.replace(/<main\b[\s\S]*?<\/main>/, ''), /\{\{\w+\}\}/, `unfilled template placeholder in ${page.file}`);
          assert.match(page.html, new RegExp(`data-version="${escapeRe(config.version)}">v`), `${page.file} does not show the version`);
        }
      });

      test('credits Ālo Labs and states the licence', () => {
        const page = textOf(index);
        assert.match(page, /By\s+Ālo Labs(?!\w)/, 'the landing page no longer credits Ālo Labs');
        assert.match(page, new RegExp(`${escapeRe(config.license)} licensed`), 'the landing page no longer states the licence');
        assert.ok(tags(index).some((t) => t.tag === 'a' && t.attrs.href === 'https://alolabs.dev'), 'the Ālo Labs credit does not link to https://alolabs.dev');
      });

      test('every landing page has one h1 and the landing page is main#top; every internal anchor resolves to a unique id', () => {
        for (const { file, html } of pages) {
          const ids = tags(html).map((t) => t.attrs.id).filter(Boolean);
          assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], `duplicate id in ${file}`);
          for (const href of tags(html).map((t) => t.attrs.href).filter((h) => h?.startsWith('#'))) assert.ok(ids.includes(decodeURIComponent(href.slice(1))), `${file}: ${href} has no target`);
          for (const { attrs } of tags(html)) {
            for (const key of ['aria-controls', 'aria-labelledby', 'aria-describedby']) {
              for (const id of (attrs[key] ?? '').split(/\s+/).filter(Boolean)) assert.ok(ids.includes(id), `${file}: ${key}="${id}" has no target`);
            }
          }
          assert.equal((html.match(/<h1\b/g) ?? []).length, 1, `${file} should have exactly one h1`);
        }
        assert.ok(tags(index).some((t) => t.attrs.id === 'top' && t.tag === 'main'));
        assert.ok(tags(index).filter((t) => t.attrs.href?.startsWith('#')).length >= 3, 'expected in-page navigation');
      });

      test('Docs, Help and the other sections: one hashed search index each, loaded by exactly that section\'s pages', async () => {
        for (const section of sectionIds) {
          const found = files.filter((f) => new RegExp(`^assets/search-${escapeRe(section)}\\.[0-9a-f]{10}\\.js$`).test(f));
          assert.equal(found.length, 1, `search index for ${section}: ${found}`);
          for (const { file, html } of pages) {
            const loads = html.includes(`<script src="${new URL(target.root).pathname}${found[0]}" defer>`);
            assert.equal(loads, file.startsWith(`${section}/`), `${file} and ${found[0]}`);
          }
        }
        assert.ok(files.filter(isSearchIndex).length === sectionIds.length);
      });
    });
  }
}

// The drift check of `alo-site doctor`, as a test: managed files as the installed kit renders them, no copy of a
// house file, no colour in project.css, and the kit version the site says it is on.
export function doctorSuite({ siteDir, describe = nodeTest.describe, test = nodeTest.test }) {
  describe('Drift from the kit', () => {
    test('the site has not drifted from the kit (npx alo-site doctor)', async () => {
      const problems = await checkSite(siteDir);
      assert.equal(problems.length, 0, `${problems.length} ${problems.length === 1 ? 'problem' : 'problems'}:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    });
  });
}
