// Step 2 of the site kit: Markdown under content/docs and content/help becomes pages, a sidebar and a
// search index; content that breaks the contract is rejected with every problem listed.
import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, test } from 'node:test';
import vm from 'node:vm';
import { FIXTURE_REPO, FIXTURE_SITE, fixtureContent, tags, textOf } from './kit-helpers.mjs';
import { loadConfig } from '../kit/engine/config.mjs';
import { escapeHtml, loadContent, searchIndexScript } from '../kit/engine/content.mjs';

const config = loadConfig(FIXTURE_SITE);
const VALID = path.join(FIXTURE_SITE, 'content');
const NETWORK = /https?:\/\/|fetch\(|XMLHttpRequest|sendBeacon|import\(/;
const hrefs = (html) => tags(html).filter((t) => t.tag === 'a').map((t) => t.attrs.href);
const load = (contentDir, base = '/sample/', options = {}) => loadContent({ contentDir, base, config, externalRoot: FIXTURE_REPO, ...options });
const pageOf = (sections, url) => sections.flatMap((s) => s.pages).find((p) => p.url === url);

for (const base of ['/sample/', '/']) {
  describe(`content for base ${base}`, async () => {
    const sections = await load(VALID, base);
    const docs = sections.find((s) => s.id === 'docs');
    const help = sections.find((s) => s.id === 'help');

    test('the sections are the configured ones, with their labels and summaries', () => {
      assert.deepEqual(sections.map((s) => [s.id, s.label]), [['docs', 'Docs'], ['help', 'Help']]);
      assert.equal(help.summary, config.sections[1].summary);
    });

    test('every Markdown page has a URL under its section; index.md is the landing page', () => {
      assert.deepEqual(docs.pages.map((p) => p.url).sort(), ['docs/', 'docs/design-notes/', 'docs/pipeline/', 'docs/research/benchmark-study/', 'docs/roadmap-notes/', 'docs/roadmap/'].sort());
      assert.ok(docs.pages.find((p) => p.url === 'docs/').landing);
      assert.deepEqual(help.pages.map((p) => p.url).sort(), ['help/', 'help/first-run/', 'help/install/', 'help/troubleshooting/'].sort());
    });

    test('pages are arranged: landing, then ungrouped pages, then each group by its first page, by order', () => {
      assert.deepEqual(docs.groups.map((g) => g.name), ['', 'Research', 'Architecture', 'Plans']);
      assert.deepEqual(docs.groups[0].pages.map((p) => p.url), ['docs/', 'docs/roadmap/']);
      assert.deepEqual(help.groups.map((g) => g.name), ['', 'Getting started', 'Fixing problems']);
      assert.deepEqual(help.pages.map((p) => p.url), ['help/', 'help/install/', 'help/first-run/', 'help/troubleshooting/']);
    });

    test('a section without index.md gets a generated landing page', () => {
      const landing = help.pages[0];
      assert.equal(landing.generated, true);
      assert.equal(landing.title, 'Help');
      assert.equal(landing.edit, null, 'a generated page has no source to edit');
      assert.equal(docs.pages[0].generated, undefined);
    });

    test('relative .md links become page URLs under the base, with their anchors', () => {
      const start = hrefs(pageOf(sections, 'docs/').html);
      for (const href of [`${base}docs/pipeline/`, `${base}docs/research/benchmark-study/#method`, `${base}help/install/#linux`]) assert.ok(start.includes(href), `${href} not in ${start}`);
      assert.ok(hrefs(pageOf(sections, 'docs/research/benchmark-study/').html).includes(`${base}docs/`), 'a link to index.md reaches the landing page');
      assert.ok(hrefs(pageOf(sections, 'help/troubleshooting/').html).includes(`${base}docs/pipeline/#how-the-stages-work`), 'cross-section link');
      assert.ok(hrefs(pageOf(sections, 'docs/pipeline/').html).includes('#example'), 'same-page anchor');
      for (const page of [...docs.pages, ...help.pages]) assert.doesNotMatch(page.html, /href="(?!https:)[^"]*\.md[#"]/, `${page.url} still links to a .md file`);
    });
  });
}

describe('rendering', async () => {
  const sections = await load(VALID);
  const pipeline = pageOf(sections, 'docs/pipeline/');

  test('external https links pass through with rel="noopener"', () => {
    const links = tags(pipeline.html).filter((t) => t.tag === 'a' && /^https:/.test(t.attrs.href));
    assert.deepEqual(links.map((t) => t.attrs.href), ['https://example.org/paper', 'https://github.com/alo-exp/sample/blob/main/src/README.md', 'https://example.org/plain'], 'a bare URL is linked too');
    for (const link of links) assert.match(link.attrs.rel, /\bnoopener\b/);
  });

  test('raw HTML in Markdown is escaped, and code blocks are escaped', () => {
    assert.doesNotMatch(pipeline.html, /<script>alert\(1\)/);
    assert.doesNotMatch(pipeline.html, /<b>bold<\/b>/);
    assert.ok(pipeline.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.match(pipeline.html, /<pre tabindex="0"><code class="language-html">&lt;div class=&quot;x&quot;&gt;SECRETCODETOKEN&lt;\/div&gt;\n<\/code><\/pre>/);
  });

  test('a code block has the house file bar: the language and a copy button holding the text', () => {
    assert.match(pipeline.html, /<div class="codeblock"><div class="file"><span>html<\/span><button class="copy" type="button" data-copy="&lt;div class=&quot;x&quot;&gt;SECRETCODETOKEN&lt;\/div&gt;">Copy<\/button><\/div>/);
  });

  test('headings get deterministic, unique ids; h2 and h3 get an anchor link', () => {
    const headings = [...pipeline.html.matchAll(/<h([23]) id="([^"]+)"/g)].map((m) => [Number(m[1]), m[2]]);
    assert.deepEqual(headings, [[2, 'how-the-stages-work'], [3, 'example'], [2, 'inputs--outputs'], [3, 'example-1']]);
    for (const [, id] of headings) assert.ok(pipeline.html.includes(`<a class="anchor" href="#${id}" aria-label="Link to this section">#</a>`), id);
    assert.deepEqual(pipeline.headings.map((h) => h.id), ['how-the-stages-work', 'example', 'inputs--outputs', 'example-1']);
  });

  test('a heading may not take an id the page layout uses', async () => {
    const { default: fs } = await import('node:fs');
    const os = await import('node:os');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alo-ids-'));
    fs.mkdirSync(path.join(dir, 'docs'));
    fs.writeFileSync(path.join(dir, 'docs', 'a.md'), '---\ntitle: A\nsummary: A page.\norder: 1\nkeywords: [a, b, c]\n---\n\n## Content\n\n## Doc nav\n');
    const page = pageOf(await load(dir), 'docs/a/');
    assert.deepEqual(page.headings.map((h) => h.id), ['content-1', 'doc-nav-1']);
  });

  test('tables sit in a scrollable, focusable region with a label', () => {
    assert.match(pipeline.html, /<div class="table-scroll" tabindex="0" role="region" aria-label="Table: Stage, Input, Notes"><table>/);
  });

  test('every page has an edit link to its source on GitHub, built from the configuration', () => {
    assert.equal(pipeline.edit, 'https://github.com/alo-exp/sample/blob/main/site/content/docs/pipeline.md');
    assert.equal(pageOf(sections, 'docs/research/benchmark-study/').edit, 'https://github.com/alo-exp/sample/blob/main/site/content/docs/research/benchmark-study.md');
    assert.equal(pageOf(sections, 'docs/').edit, 'https://github.com/alo-exp/sample/blob/main/site/content/docs/index.md');
  });

  test('escapeHtml escapes the five characters that matter', () => assert.equal(escapeHtml('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;'));
});

describe('the search index', async () => {
  const sections = await load(VALID);
  const indexOf = (section) => {
    const script = searchIndexScript(section);
    const sandbox = { window: {} };
    vm.runInNewContext(script, sandbox);
    return { script, index: JSON.parse(JSON.stringify(sandbox.window.ALO_SEARCH_INDEX)) };
  };

  test('is a script that sets window.ALO_SEARCH_INDEX, and cannot reach the network', () => {
    for (const section of sections) {
      const { script, index } = indexOf(section);
      assert.match(script, /^window\.ALO_SEARCH_INDEX=\{/);
      assert.doesNotMatch(script, NETWORK);
      assert.equal(index.section, section.id);
      assert.deepEqual(index.pages.map((p) => p.url), section.pages.map((p) => p.url.slice(section.id.length + 1)));
      for (const page of index.pages) {
        for (const key of ['url', 'title', 'summary', 'group', 'body']) assert.equal(typeof page[key], 'string', `${page.url} ${key}`);
        assert.ok(Array.isArray(page.keywords) && Array.isArray(page.headings));
        assert.ok(page.body.length <= 1500);
      }
    }
  });

  test('a page record holds the documented fields; code is left out and prose survives the escaping', () => {
    const { index } = indexOf(sections.find((s) => s.id === 'docs'));
    const page = index.pages.find((p) => p.url === 'pipeline/');
    assert.equal(page.title, 'The pipeline');
    assert.equal(page.group, 'Architecture');
    assert.deepEqual(page.keywords, ['pipeline', 'queue', 'stages', 'report']);
    assert.deepEqual(page.headings, [['How the stages work', 'how-the-stages-work'], ['Example', 'example'], ['Inputs & outputs', 'inputs--outputs'], ['Example', 'example-1']]);
    assert.match(page.body, /The pipeline runs three stages/);
    assert.match(page.body, /fetch\(url\) and https:\/\/example\.org\/plain/);
    assert.doesNotMatch(page.body, /SECRETCODETOKEN/);
  });
});

describe('content that breaks the contract is rejected, with every problem listed', () => {
  const fails = (name, patterns) => assert.rejects(load(fixtureContent(name)), (error) => {
    for (const pattern of patterns) assert.match(error.message, pattern);
    return true;
  });

  test('a link to a page that does not exist', () => fails('broken-link', [/docs\/a\.md/, /missing\.md/, /no such page/i]));
  test('a link to a heading that does not exist', () => fails('broken-anchor', [/docs\/a\.md/, /b\.md#nope/, /no heading/i]));
  test('missing and mistyped frontmatter, all reported at once', () => fails('bad-frontmatter', [/help\/a\.md/, /summary/, /order.*integer/i, /keywords.*3/, /3 content problems/]));
  test('file names must be lowercase kebab-case', () => fails('bad-names', [/docs\/Bad_Name\.md.*kebab-case/]));
  test('an h1, an image, a scheme other than https and a missing same-page anchor', () => fails('bad-content', [
    /is an h1/, /image "pic\.png" is not allowed/, /mailto:a@b\.c.*https:\/\//, /http:\/\/example\.org.*https:\/\//, /no heading with the id "nowhere"/,
  ]));
  test('the first line of the error says how many problems there are', async () => {
    await assert.rejects(load(fixtureContent('bad-content')), (error) => /^\d+ content problems:\n/.test(error.message));
  });
  test('two files at one URL are reported', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alo-twin-'));
    fs.mkdirSync(path.join(dir, 'docs', 'a'), { recursive: true });
    const page = '---\ntitle: A\nsummary: A page.\norder: 1\nkeywords: [a, b, c]\n---\n\nText.\n';
    fs.writeFileSync(path.join(dir, 'docs', 'a.md'), page);
    fs.writeFileSync(path.join(dir, 'docs', 'a', 'index.md'), page);
    await assert.rejects(load(dir), /would both be published at \/docs\/a\//);
  });
  test('textOf and tags helpers read the rendered article', async () => {
    const pipeline = pageOf(await load(VALID), 'docs/pipeline/');
    assert.match(textOf(pipeline.html), /The pipeline runs three stages/);
  });
});
