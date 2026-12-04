// Step 2 of the site kit: external doc sources, Markdown that lives elsewhere in the repository and is
// read at build time, are listed under externalDocs in site.config.yaml and published under a section.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { FIXTURE_REPO, FIXTURE_SITE, tags, textOf } from './kit-helpers.mjs';
import { loadConfig } from '../kit/engine/config.mjs';
import { loadContent, searchIndexScript } from '../kit/engine/content.mjs';
import vm from 'node:vm';

const config = loadConfig(FIXTURE_SITE);
const BLOB = 'https://github.com/alo-exp/sample/blob/main/';
const NOTICE = 'Plan for the next version. Not yet shipped; details may change.';
const hrefs = (html) => tags(html).filter((t) => t.tag === 'a').map((t) => t.attrs.href);
const headings = (html, depth) => [...html.matchAll(new RegExp(`<h${depth}\\b([^>]*)>([\\s\\S]*?)</h${depth}>`, 'g'))]
  .map((m) => ({ id: m[1].match(/id="([^"]*)"/)?.[1], text: textOf(m[2].replace(/<a class="anchor"[\s\S]*?<\/a>/, '')).trim() }));
const load = (base, options = {}) => loadContent({ contentDir: path.join(FIXTURE_SITE, 'content'), base, config, externalRoot: FIXTURE_REPO, ...options });

for (const base of ['/', '/sample/']) {
  describe(`external doc sources for base ${base}`, async () => {
    const sections = await load(base);
    const docs = sections.find((s) => s.id === 'docs');
    const roadmap = docs.pages.find((p) => p.url === 'docs/roadmap-notes/');
    const design = docs.pages.find((p) => p.url === 'docs/design-notes/');
    const content = docs.pages.find((p) => p.url === 'docs/roadmap/');

    test('each source becomes a page titled from the mapping, with the source h1 dropped', () => {
      assert.equal(roadmap.title, 'Roadmap notes');
      assert.equal(design.title, 'Design notes (next version)');
      for (const page of [roadmap, design]) {
        assert.deepEqual(headings(page.html, 1), [], `${page.url} keeps no h1: the layout writes it`);
        assert.doesNotMatch(textOf(page.html), /Sample roadmap notes|Sample design notes/);
        assert.match(page.summary, /next version of Sample/);
        assert.equal(page.external, true);
      }
    });

    test('both pages carry the banner from the mapping, with a link to the source on GitHub', () => {
      for (const [page, file] of [[roadmap, 'docs/next/roadmap-notes.md'], [design, 'docs/next/design-notes.md']]) {
        const banner = page.html.match(/<div class="doc-status" role="note">([\s\S]*?)<\/div>/)?.[1];
        assert.ok(banner, `${page.url} has no .doc-status banner`);
        assert.ok(textOf(banner).includes(NOTICE));
        assert.match(textOf(banner), /View the source on GitHub/);
        assert.ok(page.html.startsWith('<div class="doc-status"'), 'the banner is the first thing in the article');
        assert.ok(hrefs(banner).includes(BLOB + file));
        assert.equal(page.edit, BLOB + file);
      }
    });

    test('headings keep stable GitHub ids; later h1s are demoted', () => {
      assert.deepEqual(headings(roadmap.html, 2), [
        { id: 'summary', text: 'Summary' }, { id: '1-the-problem', text: '1. The problem' }, { id: '3-principles', text: '3. Principles' },
        { id: 'a-second-top-level-heading', text: 'A second top-level heading' },
      ]);
      assert.deepEqual(headings(roadmap.html, 4), [{ id: 'a-deep-note', text: 'A deep note' }]);
      assert.deepEqual(headings(design.html, 3), [{ id: '41-ledger', text: '4.1 Ledger' }]);
    });

    test('raw HTML is text, tables and code blocks use the house rendering', () => {
      assert.doesNotMatch(roadmap.html, /<script>alert/);
      assert.ok(textOf(roadmap.html).includes('<script>alert("x")</script> stays text.'));
      assert.match(roadmap.html, /<div class="table-scroll"[^>]*aria-label="Table: Principle, Meaning"/);
      assert.match(roadmap.html, /<div class="codeblock"><div class="file"><span>bash<\/span>/);
    });

    test('relative links to repository files go to GitHub; links between the two documents stay on the site', () => {
      const links = hrefs(roadmap.html);
      for (const expected of [`${BLOB}src/README.md#layout`, `${BLOB}docs/GUIDE.md`, `${BLOB}LICENSE`, `${base}docs/design-notes/#4-components`,
        `${base}docs/design-notes/`, '#3-principles', 'https://alolabs.dev']) assert.ok(links.includes(expected), `missing ${expected} in ${JSON.stringify(links)}`);
      assert.ok(hrefs(design.html).includes(`${base}docs/roadmap-notes/#1-the-problem`));
      for (const { tag, attrs } of tags(roadmap.html)) {
        if (tag === 'a' && attrs.href.startsWith(BLOB)) assert.match(attrs.rel ?? '', /\bnoopener\b/, attrs.href);
        if (tag === 'a' && /\.md($|#)/.test(attrs.href)) assert.ok(attrs.href.startsWith(BLOB), `unrewritten link ${attrs.href}`);
      }
    });

    test('content pages link to them with a relative .md path, as to any other page', () => {
      assert.ok(hrefs(content.html).includes(`${base}docs/roadmap-notes/#1-the-problem`));
      assert.ok(hrefs(content.html).includes(`${base}docs/design-notes/`));
    });

    test('both are in the section under Plans, in order', () => {
      const plans = docs.groups.find((g) => g.name === 'Plans');
      assert.deepEqual(plans.pages.map((p) => p.url), ['docs/roadmap-notes/', 'docs/design-notes/']);
    });

    test('both are in the search index with headings, summary, keywords and a capped body', () => {
      const sandbox = { window: {} };
      vm.runInNewContext(searchIndexScript(docs), sandbox);
      const index = JSON.parse(JSON.stringify(sandbox.window.ALO_SEARCH_INDEX));
      const entry = index.pages.find((p) => p.url === 'roadmap-notes/');
      assert.equal(entry.title, 'Roadmap notes');
      assert.equal(entry.group, 'Plans');
      for (const keyword of ['roadmap', 'plan', 'next version']) assert.ok(entry.keywords.includes(keyword), keyword);
      assert.ok(entry.headings.some(([text, id]) => text === '1. The problem' && id === '1-the-problem'));
      assert.ok(!entry.headings.some(([, id]) => id === 'a-deep-note'), 'h4 headings stay out of the index');
      assert.ok(entry.body.includes('Sample will do more with less'));
      assert.ok(entry.body.length <= 1500);
      assert.ok(index.pages.find((p) => p.url === 'design-notes/').headings.some(([, id]) => id === '41-ledger'));
    });
  });
}

describe('external doc sources: failure and isolation', () => {
  test('the build fails, naming the file and site.config.yaml, when a source is missing', async () => {
    const empty = mkdtempSync(path.join(os.tmpdir(), 'alo-empty-'));
    await assert.rejects(load('/', { externalRoot: empty }), (error) => {
      assert.match(error.message, /docs\/next\/roadmap-notes\.md/);
      assert.match(error.message, /docs\/next\/design-notes\.md/);
      assert.match(error.message, /external doc source is missing/);
      assert.match(error.message, /externalDocs in site\.config\.yaml/);
      return true;
    });
  });

  test('without an external root no external page is published', async () => {
    const fs = await import('node:fs');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alo-noext-'));
    fs.cpSync(path.join(FIXTURE_SITE, 'content'), dir, { recursive: true });
    fs.rmSync(path.join(dir, 'docs', 'roadmap.md'));
    const sections = await load('/', { externalRoot: null, contentDir: dir });
    const urls = sections.flatMap((s) => s.pages.map((p) => p.url));
    assert.ok(urls.includes('docs/pipeline/'));
    assert.ok(!urls.includes('docs/roadmap-notes/') && !urls.includes('docs/design-notes/'));
  });

  test('a content page that links to an external page fails when the sources are not read', async () => {
    await assert.rejects(load('/', { externalRoot: null }), /roadmap-notes\.md.*no such page/s);
  });

  test('a link out of the repository, to a missing file or to a missing heading fails the build', async () => {
    const fs = await import('node:fs');
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'alo-ext-'));
    fs.mkdirSync(path.join(root, 'docs', 'next'), { recursive: true });
    fs.writeFileSync(path.join(root, 'docs', 'next', 'roadmap-notes.md'), '# R\n\n## One\n\n[out](../../../x.md) [gone](../nothing.md) [bad](design-notes.md#nope) [web](http://example.org)\n');
    fs.writeFileSync(path.join(root, 'docs', 'next', 'design-notes.md'), '# D\n');
    await assert.rejects(load('/', { externalRoot: root, contentDir: path.join(FIXTURE_SITE, 'content') }), (error) => {
      assert.match(error.message, /points outside the repository/);
      assert.match(error.message, /no such file/);
      assert.match(error.message, /no heading with the id "nope"/);
      assert.match(error.message, /must be an https:\/\/ URL/);
      return true;
    });
  });
});
