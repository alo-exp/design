// Step 3 of the site kit: layouts, partials and the build engine. The sample site in
// tests/fixtures/kit/repo/site is built for a project path and for a domain root; the shared unit suite
// (kit/suites/unit.mjs) runs on it, and the checks below are specific to what the kit renders.
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { before, describe, test } from 'node:test';
import { FIXTURE_REPO, FIXTURE_SITE, canonical, fixtureContent, listFiles, meta, read, tags, textOf } from './kit-helpers.mjs';
import { ROOT } from './helpers.mjs';
import { build, normaliseSiteUrl } from '../kit/engine/build.mjs';
import { unitSuite } from '../kit/suites/unit.mjs';

unitSuite({ siteDir: FIXTURE_SITE });

const hrefs = (html) => tags(html).filter((t) => t.tag === 'a').map((t) => t.attrs.href);
const part = (html, re) => html.match(re)?.[0] ?? '';
const tmp = (name = 'build') => mkdtempSync(path.join(os.tmpdir(), `alo-kit-${name}-`));
// A copy of the fixture repository, so a test can change the site without touching the fixture.
function copySite(change = () => {}) {
  const repo = tmp('site');
  cpSync(FIXTURE_REPO, repo, { recursive: true });
  const site = path.join(repo, 'site');
  change(site, repo);
  return site;
}
const editConfig = (site, edit) => {
  const file = path.join(site, 'site.config.yaml');
  writeFileSync(file, edit(readFileSync(file, 'utf8')));
};

const TARGETS = [
  { name: 'project path', siteUrl: 'https://alo-exp.github.io/sample', root: 'https://alo-exp.github.io/sample/', base: '/sample/' },
  { name: 'custom domain root', siteUrl: 'https://sample.alolabs.dev/', root: 'https://sample.alolabs.dev/', base: '/' },
];

describe('normaliseSiteUrl', () => {
  test('accepts the root with or without a trailing slash', () => {
    assert.deepEqual(normaliseSiteUrl('https://x.example/p'), { root: 'https://x.example/p/', base: '/p/' });
    assert.deepEqual(normaliseSiteUrl('https://x.example'), { root: 'https://x.example/', base: '/' });
    assert.deepEqual(normaliseSiteUrl('  https://x.example/a/b/ '), { root: 'https://x.example/a/b/', base: '/a/b/' });
  });
  test('uses the fallback when there is no value, and rejects anything that is not an https origin and path', () => {
    assert.equal(normaliseSiteUrl('', 'https://f.example/x/').root, 'https://f.example/x/');
    assert.equal(normaliseSiteUrl(undefined, 'https://f.example/').base, '/');
    for (const bad of ['http://x.example/', 'https://x.example/?a=1', 'https://x.example/#a', 'https://u:p@x.example/', 'nope']) assert.throws(() => normaliseSiteUrl(bad, 'https://f.example/'), /SITE_URL/, bad);
    assert.throws(() => normaliseSiteUrl('', undefined), /SITE_URL/);
  });
});

for (const target of TARGETS) {
  describe(`kit rendering for ${target.name}`, () => {
    let dist; let files; let result; const html = {};
    before(async () => {
      dist = tmp('out');
      result = await build({ siteDir: FIXTURE_SITE, siteUrl: target.siteUrl, outDir: dist });
      files = await listFiles(dist);
      for (const file of files.filter((f) => f.endsWith('.html'))) html[file] = await read(dist, file);
    });

    test('build() reports where it built, for which root and base, the version and the page count', () => {
      assert.equal(result.outDir, dist);
      assert.equal(result.root, target.root);
      assert.equal(result.base, target.base);
      assert.equal(result.version, '1.4.2');
      assert.equal(result.pages, 10);
      assert.equal(result.config.slug, 'sample');
    });

    test('renders every Markdown page at its URL, with the title as the only h1 and the title format "Page: Name Section"', () => {
      const expected = {
        'docs/index.html': 'Sample documentation', 'docs/pipeline/index.html': 'The pipeline', 'docs/roadmap/index.html': 'Roadmap',
        'docs/research/benchmark-study/index.html': 'Benchmark study', 'docs/roadmap-notes/index.html': 'Roadmap notes',
        'docs/design-notes/index.html': 'Design notes (next version)',
        'help/index.html': 'Help', 'help/install/index.html': 'Install Sample', 'help/first-run/index.html': 'Run it for the first time', 'help/troubleshooting/index.html': 'Troubleshooting',
      };
      assert.deepEqual(files.filter((f) => /^(docs|help)\/.*index\.html$/.test(f)).sort(), Object.keys(expected).sort());
      for (const [file, title] of Object.entries(expected)) {
        const h1 = [...html[file].matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)];
        assert.equal(h1.length, 1, `${file} h1 count`);
        assert.equal(textOf(h1[0][1]).trim(), title);
        const label = file.startsWith('docs/') ? 'Docs' : 'Help';
        const escaped = title.replace(/&/g, '&amp;');
        assert.ok(html[file].includes(`<title>${title === label ? `Sample ${label}` : `${escaped}: Sample ${label}`}</title>`), `${file} title`);
      }
      assert.ok(!files.some((f) => f.endsWith('.md') || f.endsWith('.json')), 'Markdown or JSON leaked into dist');
    });

    test('the stylesheet is one hashed bundle: fonts, tokens, house CSS and project.css, with font URLs that resolve', async () => {
      const sheets = files.filter((f) => /^assets\/site\.[0-9a-f]{10}\.css$/.test(f));
      assert.equal(sheets.length, 1);
      const css = await read(dist, sheets[0]);
      const at = (needle) => { const i = css.indexOf(needle); assert.ok(i >= 0, `${needle} is missing from the bundle`); return i; };
      assert.ok(at('@font-face') < at('--accent-fill:') && at('--accent-fill:') < at('.site-header') && at('.site-header') < at('.sample-flow'), 'order: fonts, tokens, house CSS, project.css');
      assert.doesNotMatch(css, /\.\.\/assets\/fonts\//, 'font URLs still point out of assets/');
      const urls = [...css.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]);
      assert.deepEqual(urls.sort(), ['fonts/geist-mono-latin-wght-normal.woff2', 'fonts/hanken-grotesk-latin-ext-wght-normal.woff2', 'fonts/hanken-grotesk-latin-wght-normal.woff2']);
      for (const url of urls) assert.ok(existsSync(path.join(dist, 'assets', url)), `${url} is missing`);
    });

    test('fonts and their licences are copied from the kit', () => {
      for (const file of ['hanken-grotesk-latin-wght-normal.woff2', 'hanken-grotesk-latin-ext-wght-normal.woff2', 'geist-mono-latin-wght-normal.woff2', 'LICENSE-hanken-grotesk.txt', 'LICENSE-geist-mono.txt']) {
        assert.ok(files.includes(`assets/fonts/${file}`), file);
      }
    });

    test('the landing page runs the house script and project.js; other pages run the house script alone', async () => {
      const scripts = (file) => tags(html[file]).filter((t) => t.tag === 'script' && t.attrs.src).map((t) => t.attrs.src);
      const landing = scripts('index.html');
      assert.equal(landing.length, 1);
      assert.match(landing[0], new RegExp(`^assets/site\\.[0-9a-f]{10}\\.js$`));
      const house = scripts('404.html');
      assert.deepEqual(house.length, 1);
      assert.match(house[0], new RegExp(`^${target.base}assets/alo\\.[0-9a-f]{10}\\.js$`));
      assert.deepEqual(scripts('docs/index.html').slice(0, 1), house);
      const combined = await read(dist, landing[0]);
      const alo = await read(dist, house[0].slice(target.base.length));
      assert.ok(combined.includes(alo.trim()), 'the landing script contains the house script');
      assert.ok(combined.includes("dataset.sample = 'ready'"), 'and project.js');
      assert.ok(!alo.includes('dataset.sample'), 'the house script alone has no project code');
      for (const file of ['index.html', 'docs/index.html', '404.html']) for (const t of tags(html[file]).filter((x) => x.tag === 'script' && x.attrs.src)) assert.ok('defer' in t.attrs, `${t.attrs.src} is not deferred`);
    });

    test('docs pages load the house script, the section search index and the page script, all deferred, in that order', () => {
      const scripts = tags(html['docs/pipeline/index.html']).filter((t) => t.tag === 'script' && t.attrs.src).map((t) => t.attrs.src);
      assert.equal(scripts.length, 3);
      assert.match(scripts[0], /assets\/alo\.[0-9a-f]{10}\.js$/);
      assert.match(scripts[1], /assets\/search-docs\.[0-9a-f]{10}\.js$/);
      assert.match(scripts[2], /assets\/docs\.[0-9a-f]{10}\.js$/);
      for (const src of scripts) assert.ok(src.startsWith(`${target.base}assets/`), src);
    });

    test('the page script and the search index cannot reach the network, and build results as DOM nodes', async () => {
      const docsJs = files.find((f) => /^assets\/docs\.[0-9a-f]{10}\.js$/.test(f));
      const source = await read(dist, docsJs);
      assert.doesNotMatch(source, /https?:\/\/|fetch\(|XMLHttpRequest|sendBeacon|import\(/);
      assert.doesNotMatch(source, /innerHTML|insertAdjacentHTML|document\.write/);
      assert.match(source, /globalThis\.AloSearch = /);
      assert.ok(!source.includes('doc-menu-toggle'), 'the house script already folds the page list; the page script must not do it twice');
    });

    test('the header: brand with the stage, version link, in-page links, section links, repository and call to action', () => {
      const header = part(html['index.html'], /<header class="site-header">[\s\S]*?<\/header>/);
      assert.match(header, /<a class="brand" href="#top" aria-label="Ālo Labs Sample alpha, home">/);
      assert.match(header, /<span class="house">Ālo Labs<\/span><span class="slash" aria-hidden="true">\/<\/span><span>Sample<\/span><span class="badge-alpha">Alpha<\/span>/);
      assert.match(header, /<a class="ver" href="https:\/\/github\.com\/alo-exp\/sample\/releases" aria-label="Version 1\.4\.2, see releases" data-version="1\.4\.2">v1\.4\.2<\/a>/);
      const nav = part(header, /<nav id="site-nav"[\s\S]*?<\/nav>/);
      assert.deepEqual(hrefs(nav), ['#how', '#features', '#install', 'docs/', 'help/', 'https://github.com/alo-exp/sample', '#install']);
      assert.match(nav, /<a class="nav-sep" href="docs\/">Docs<\/a>/);
      assert.match(nav, /<a class="btn menu-only" href="#install">Install Sample<\/a>/);
      assert.match(header, /<a class="btn btn--sm nav-cta" href="#install">Install Sample<\/a>/);
      assert.match(header, /<a class="icon-btn nav-gh" href="https:\/\/github\.com\/alo-exp\/sample" aria-label="Sample on GitHub">/);
      for (const id of ['theme-toggle', 'menu-toggle']) assert.ok(tags(header).some((t) => t.attrs.id === id), id);
    });

    test('on other pages the in-page links point back at the landing page, and the current section is marked', () => {
      const header = part(html['docs/pipeline/index.html'], /<header class="site-header">[\s\S]*?<\/header>/);
      const nav = part(header, /<nav id="site-nav"[\s\S]*?<\/nav>/);
      assert.deepEqual(hrefs(nav).slice(0, 5), [`${target.base}#how`, `${target.base}#features`, `${target.base}#install`, `${target.base}docs/`, `${target.base}help/`]);
      assert.match(nav, /<a class="nav-sep" href="[^"]*docs\/" aria-current="true">Docs<\/a>/);
      assert.doesNotMatch(nav, /<a href="[^"]*help\/" aria-current/);
      assert.match(header, new RegExp(`<a class="brand" href="${target.base}" aria-label`));
      assert.match(header, /<a class="skip-link" href="#content">/);
      const landingNav = part(html['docs/index.html'], /<nav id="site-nav"[\s\S]*?<\/nav>/);
      assert.match(landingNav, /aria-current="page">Docs</, 'a section landing page is the current page');
    });

    test('the footer lists the sections, the repository, releases and the configured links, and credits Ālo Labs', () => {
      const foot = part(html['index.html'], /<div class="foot">[\s\S]*?<\/div>\s*<\/div>\s*<\/footer>/);
      assert.deepEqual(hrefs(foot), ['https://alolabs.dev', 'docs/', 'help/', 'https://github.com/alo-exp/sample', 'https://github.com/alo-exp/sample/releases',
        'https://github.com/alo-exp/sample/blob/main/CHANGELOG.md', 'https://github.com/alo-exp/sample/blob/main/INSTALL.md']);
      assert.match(textOf(foot), /Sample v1\.4\.2 · MIT licensed · By Ālo Labs/);
      const close = part(html['index.html'], /<div class="close">[\s\S]*?<\/div>\s*<\/div>/);
      assert.deepEqual(hrefs(close), ['#install', 'docs/']);
      const docFoot = part(html['docs/index.html'], /<footer[\s\S]*<\/footer>/);
      assert.ok(hrefs(docFoot).includes(`${target.base}docs/`) && hrefs(docFoot).includes(`${target.base}help/`));
    });

    test('the landing page is the project\'s main content inside main#top, with placeholders filled', () => {
      const main = part(html['index.html'], /<main id="top">[\s\S]*<\/main>/);
      assert.match(main, /<section class="hero"/);
      assert.match(main, /<span data-version="1\.4\.2">v1\.4\.2 · MIT · runs locally<\/span>/);
      assert.match(main, /<a class="pill e" href="https:\/\/github\.com\/alo-exp\/sample\/releases">/);
      assert.match(main, /Sample takes a job from the queue/);
      assert.ok(hrefs(main).includes('docs/') && hrefs(main).includes('help/install/'), 'links in the landing page use the root-relative form');
      assert.match(html['index.html'], /<link rel="canonical" href="[^"]+">/);
      assert.equal(meta(html['index.html'], 'description'), 'Sample is a made-up project that exercises every part of the site kit, from the landing page to Docs, Help, search and the build-time checks.');
      assert.match(html['index.html'], /<title>Sample: A sample project for the site kit<\/title>/);
      assert.equal(canonical(html['index.html']), target.root);
    });

    test('install tabs are a role="tablist" with panels that exist', () => {
      const all = tags(html['index.html']);
      const list = all.filter((t) => t.attrs.role === 'tablist');
      assert.equal(list.length, 1);
      for (const tab of all.filter((t) => t.attrs.role === 'tab')) assert.ok(all.some((t) => t.attrs.id === tab.attrs['aria-controls'] && t.attrs.role === 'tabpanel'), tab.attrs.id);
    });

    test('the 404 page spells out the base path, is not indexed and links to the landing page and every section', () => {
      const page = html['404.html'];
      assert.match(page, /<meta name="robots" content="noindex">/);
      assert.match(page, /<body class="lost">/);
      const links = hrefs(page);
      assert.ok(links.includes(target.base), 'brand and home link');
      assert.ok(links.includes(`${target.base}docs/`) && links.includes(`${target.base}help/`));
      assert.match(page, /<a class="btn" data-home href="[^"]*">Go to the Sample page<\/a>/);
      const sheet = tags(page).find((t) => t.tag === 'link' && t.attrs.rel === 'stylesheet').attrs.href;
      assert.match(sheet, new RegExp(`^${target.base}assets/site\\.[0-9a-f]{10}\\.css$`));
      assert.ok(tags(page).some((t) => t.attrs.id === 'theme-toggle'), 'a theme toggle');
    });

    test('docs pages: sidebar by group with the current page marked, previous and next, on-this-page, edit link, search box', () => {
      const page = html['docs/pipeline/index.html'];
      const side = part(page, /<nav id="doc-nav"[\s\S]*?<\/nav>/);
      assert.deepEqual(hrefs(side), ['', 'roadmap/', 'research/benchmark-study/', 'pipeline/', 'roadmap-notes/', 'design-notes/'].map((p) => `${target.base}docs/${p}`));
      assert.deepEqual([...side.matchAll(/class="doc-group"[^>]*>([^<]+)</g)].map((m) => m[1]), ['Research', 'Architecture', 'Plans']);
      assert.deepEqual(tags(side).filter((t) => t.attrs['aria-current'] === 'page').map((t) => t.attrs.href), [`${target.base}docs/pipeline/`]);
      assert.match(side, /<a href="[^"]*docs\/"[^>]*>Docs home<\/a>/, 'the landing page is listed as "<Section> home"');
      const pager = part(page, /<nav class="doc-pager"[\s\S]*?<\/nav>/);
      assert.deepEqual(hrefs(pager), [`${target.base}docs/research/benchmark-study/`, `${target.base}docs/roadmap-notes/`]);
      assert.match(textOf(pager), /Previous\s+Benchmark study\s+Next\s+Roadmap notes/);
      assert.match(pager, /rel="prev"/);
      const toc = part(page, /<nav class="doc-toc"[\s\S]*?<\/nav>/);
      assert.deepEqual(hrefs(toc), ['#how-the-stages-work', '#inputs--outputs']);
      assert.ok(hrefs(page).includes('https://github.com/alo-exp/sample/blob/main/site/content/docs/pipeline.md'), 'edit link');
      assert.match(page, /<p class="doc-edit"><a href="[^"]+" rel="noopener">Edit this page on GitHub<\/a><\/p>/);
      assert.match(page, /<p class="doc-crumb"><a href="[^"]*docs\/">Docs<\/a><span aria-hidden="true">\/<\/span><span>Architecture<\/span><\/p>/);
      const search = tags(page).find((t) => t.attrs.id === 'doc-search').attrs;
      assert.equal(search['data-root'], `${target.base}docs/`);
      assert.equal(search['data-section'], 'Docs');
      assert.equal(search['data-other-root'], `${target.base}help/`);
      assert.equal(search['data-other'], 'Help');
    });

    test('a page with fewer than two h2s has no on-this-page list; a section without index.md gets a generated landing', () => {
      assert.doesNotMatch(html['help/first-run/index.html'], /class="doc-toc"/);
      const landing = part(html['help/index.html'], /<main\b[\s\S]*<\/main>/);
      assert.deepEqual(hrefs(part(landing, /<div class="doc-index"[\s\S]*<\/div>/)), ['install/', 'first-run/', 'troubleshooting/'].map((p) => `${target.base}help/${p}`));
      for (const text of ['Getting started', 'Fixing problems', 'Add the package and run it once.']) assert.ok(textOf(landing).includes(text), `landing lacks "${text}"`);
      assert.doesNotMatch(html['help/index.html'], /doc-edit/, 'a generated page has no source to edit');
    });

    test('external doc sources are published under Docs with their banner and in the sitemap', async () => {
      const page = html['docs/roadmap-notes/index.html'];
      assert.match(page, /<div class="doc-status" role="note"><span class="tag">Note<\/span><p>Plan for the next version\. Not yet shipped; details may change\. <a href="https:\/\/github\.com\/alo-exp\/sample\/blob\/main\/docs\/next\/roadmap-notes\.md" rel="noopener">View the source on GitHub<\/a><\/p><\/div>/);
      assert.ok(hrefs(page).includes(`${target.base}docs/design-notes/#4-components`));
      const sitemap = await read(dist, 'sitemap.xml');
      const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
      const pages = files.filter((f) => /^(docs|help)\/.*index\.html$/.test(f)).map((f) => target.root + f.replace(/index\.html$/, ''));
      assert.deepEqual(locs.sort(), [target.root, ...pages].sort());
    });

    test('the search index of a section lists its pages', async () => {
      const found = files.find((f) => /^assets\/search-help\.[0-9a-f]{10}\.js$/.test(f));
      const script = await read(dist, found);
      assert.match(script, /^window\.ALO_SEARCH_INDEX=/);
      assert.match(script, /"section":"help"/);
      assert.match(script, /"url":"install\/"/);
    });

    test('the inline theme script ships without the kit\'s source comments', () => {
      for (const file of ['index.html', 'docs/index.html', '404.html']) {
        const script = html[file].match(/<script>([\s\S]*?)<\/script>/)[1];
        assert.doesNotMatch(script, /PROJECT|\/\//);
        assert.match(script, /^\(function \(\) \{/);
      }
    });
  });
}

describe('configuration changes what the kit renders', () => {
  const built = async (site, siteUrl = 'https://alo-exp.github.io/sample') => {
    const out = tmp('cfg');
    const result = await build({ siteDir: site, siteUrl, outDir: out });
    return { out, result, html: (file) => read(out, file) };
  };

  test('stage beta shows a Beta badge; stable shows none and drops the stage from the brand label', async () => {
    const beta = await built(copySite((site) => editConfig(site, (t) => t.replace('stage: alpha', 'stage: beta'))));
    assert.match(await beta.html('index.html'), /<span class="badge-alpha">Beta<\/span>/);
    assert.match(await beta.html('index.html'), /aria-label="Ālo Labs Sample beta, home"/);
    const stable = await built(copySite((site) => editConfig(site, (t) => t.replace('stage: alpha', 'stage: stable'))));
    const index = await stable.html('index.html');
    assert.doesNotMatch(index, /badge-alpha/);
    assert.match(index, /aria-label="Ālo Labs Sample, home"/);
  });

  test('a literal version is shown; the name is escaped everywhere it appears', async () => {
    const site = copySite((s) => editConfig(s, (t) => t.replace('name: Sample', 'name: "Fish & <i>Chips"').replace('version: { file: ../package.json, key: version }', 'version: 2.0.0-rc.1')));
    const { html } = await built(site);
    const index = await html('index.html');
    assert.match(index, /<title>Fish &amp; &lt;i&gt;Chips: /);
    assert.doesNotMatch(index, /<i>Chips/);
    assert.match(index, /data-version="2\.0\.0-rc\.1">v2\.0\.0-rc\.1</);
    assert.equal(meta(index, 'og:site_name'), 'Fish & <i>Chips');
  });

  test('nav, call to action and footer links take anchors, https URLs and site paths', async () => {
    const site = copySite((s) => editConfig(s, (t) => t.replace(/nav:[\s\S]*?cta:.*\n/, `nav:
  - { label: Why, href: "#why" }
  - { label: Guide, href: "docs/pipeline/" }
  - { label: Blog, href: https://example.org/blog }
cta: { label: Get it, href: "help/install/" }
`)));
    const { html } = await built(site);
    const index = await html('index.html');
    const nav = part(index, /<nav id="site-nav"[\s\S]*?<\/nav>/);
    assert.deepEqual(hrefs(nav).slice(0, 3), ['#why', 'docs/pipeline/', 'https://example.org/blog']);
    assert.match(index, /<a class="btn btn--sm nav-cta" href="help\/install\/">Get it<\/a>/);
    const doc = await html('docs/index.html');
    assert.deepEqual(hrefs(part(doc, /<nav id="site-nav"[\s\S]*?<\/nav>/)).slice(0, 3), ['/sample/#why', '/sample/docs/pipeline/', 'https://example.org/blog']);
  });

  test('section labels and ids come from the configuration', async () => {
    const site = copySite((s, repo) => {
      editConfig(s, (t) => t.replaceAll('id: help, label: Help', 'id: guide, label: Guide').replace(/externalDocs:[\s\S]*?og:/, 'og:'));
      rmSync(path.join(s, 'content', 'docs', 'roadmap.md'));
      cpSync(path.join(s, 'content', 'help'), path.join(s, 'content', 'guide'), { recursive: true });
      rmSync(path.join(s, 'content', 'help'), { recursive: true });
      writeFileSync(path.join(s, 'content', 'guide', 'troubleshooting.md'), readFileSync(path.join(s, 'content', 'guide', 'troubleshooting.md'), 'utf8').replace('../docs/pipeline.md#how-the-stages-work', '../docs/pipeline.md'));
      writeFileSync(path.join(s, 'content', 'docs', 'index.md'), readFileSync(path.join(s, 'content', 'docs', 'index.md'), 'utf8').replace('../help/install.md#linux', '../guide/install.md#linux'));
      assert.ok(repo);
    });
    const { out } = await built(site);
    const files = await listFiles(out);
    assert.ok(files.includes('guide/install/index.html'));
    assert.ok(!files.some((f) => f.startsWith('help/')));
    const page = await read(out, 'docs/pipeline/index.html');
    assert.match(page, /data-other-root="\/sample\/guide\/" data-other="Guide"/);
    assert.match(await read(out, '404.html'), /<a class="btn btn--ghost" href="\/sample\/guide\/">Guide<\/a>/);
  });

  test('a configured domain writes CNAME, whatever the base the site is built for', async () => {
    const site = copySite((s) => editConfig(s, (t) => t.replace('url: https://alo-exp.github.io/sample/\n', 'domain: sample.alolabs.dev\n')));
    const { out, result } = await built(site, 'https://sample.alolabs.dev/');
    assert.equal(await read(out, 'CNAME'), 'sample.alolabs.dev\n');
    assert.equal((await build({ siteDir: site, outDir: out })).root, 'https://sample.alolabs.dev/', 'the domain is also the default url');
    assert.equal(result.config.domain, 'sample.alolabs.dev');
    const none = await built(copySite());
    assert.ok(!(await listFiles(none.out)).includes('CNAME'));
  });

  test('project.css and project.js are optional', async () => {
    const site = copySite((s) => { rmSync(path.join(s, 'project.css')); rmSync(path.join(s, 'project.js')); });
    const { out } = await built(site);
    const files = await listFiles(out);
    assert.ok(!files.some((f) => /^assets\/site\.[0-9a-f]{10}\.js$/.test(f)), 'no separate landing script without project.js');
    const index = await read(out, 'index.html');
    const alo = files.find((f) => /^assets\/alo\.[0-9a-f]{10}\.js$/.test(f));
    assert.ok(index.includes(`src="${alo}"`));
    const css = await read(out, files.find((f) => /^assets\/site\.[0-9a-f]{10}\.css$/.test(f)));
    assert.ok(!css.includes('.sample-flow'));
  });

  test('SITE_URL overrides the configured url, and the configured url is the default', async () => {
    const site = copySite();
    const before = process.env.SITE_URL;
    try {
      delete process.env.SITE_URL;
      const out = tmp('env');
      assert.equal((await build({ siteDir: site, outDir: out })).root, 'https://alo-exp.github.io/sample/');
      process.env.SITE_URL = 'https://other.example/x';
      assert.equal((await build({ siteDir: site, outDir: out })).root, 'https://other.example/x/');
      assert.equal((await build({ siteDir: site, outDir: out, siteUrl: 'https://given.example/' })).root, 'https://given.example/');
    } finally { if (before === undefined) delete process.env.SITE_URL; else process.env.SITE_URL = before; }
  });

  test('siteDir defaults to the working directory, and outDir to <siteDir>/dist', async () => {
    const site = copySite();
    const here = process.cwd();
    try {
      process.chdir(site);
      const result = await build({ siteUrl: 'https://x.example/' });
      assert.equal(await realpath(result.outDir), await realpath(path.join(site, 'dist')));
      assert.ok(existsSync(path.join(site, 'dist', 'index.html')));
    } finally { process.chdir(here); }
  });
});

async function realpath(p) { return (await import('node:fs/promises')).realpath(p); }

describe('a broken site fails before anything is written', () => {
  const sentinelDir = () => { const out = tmp('sentinel'); writeFileSync(path.join(out, 'sentinel.txt'), 'keep'); return out; };

  test('broken content: every problem is listed, the old output is left alone and no half-built output appears', async () => {
    const out = sentinelDir();
    await assert.rejects(build({ siteDir: FIXTURE_SITE, siteUrl: 'https://x.example/', outDir: out, contentDir: fixtureContent('bad-content'), externalRoot: null }), (error) => {
      assert.match(error.message, /content problems/);
      assert.match(error.message, /is an h1/);
      return true;
    });
    assert.deepEqual(await listFiles(out), ['sentinel.txt']);
  });

  test('a missing external doc source', async () => {
    const out = sentinelDir();
    await assert.rejects(build({ siteDir: FIXTURE_SITE, siteUrl: 'https://x.example/', outDir: out, externalRoot: tmp('empty') }), /external doc source is missing/);
    assert.deepEqual(await listFiles(out), ['sentinel.txt']);
  });

  test('an invalid configuration is reported with every problem, citing site.config.yaml', async () => {
    const site = copySite((s) => editConfig(s, (t) => t.replace('stage: alpha', 'stage: gold').replace('slug: sample', 'slug: Sample')));
    const out = sentinelDir();
    await assert.rejects(build({ siteDir: site, siteUrl: 'https://x.example/', outDir: out }), (error) => {
      assert.match(error.message, /site\.config\.yaml has 2 problems/);
      return true;
    });
    assert.deepEqual(await listFiles(out), ['sentinel.txt']);
  });

  test('a missing landing.html, and a placeholder the layout does not know, name the file', async () => {
    const out = sentinelDir();
    const none = copySite((s) => rmSync(path.join(s, 'landing.html')));
    await assert.rejects(build({ siteDir: none, siteUrl: 'https://x.example/', outDir: out }), /landing\.html/);
    const typo = copySite((s) => writeFileSync(path.join(s, 'landing.html'), '<section><h1>{{nmae}}</h1></section>'));
    await assert.rejects(build({ siteDir: typo, siteUrl: 'https://x.example/', outDir: out }), /landing\.html.*\{\{nmae\}\}/s);
    assert.deepEqual(await listFiles(out), ['sentinel.txt']);
  });

  test('a SITE_URL that is not https is rejected', async () => {
    await assert.rejects(build({ siteDir: FIXTURE_SITE, siteUrl: 'http://x.example/', outDir: tmp('http') }), /SITE_URL must be an https origin/);
  });

  test('the output folder may not be the site folder, the repository or anything above them', async () => {
    for (const outDir of [FIXTURE_SITE, FIXTURE_REPO, path.dirname(FIXTURE_REPO), ROOT, path.join(FIXTURE_SITE, 'content')]) {
      await assert.rejects(build({ siteDir: FIXTURE_SITE, siteUrl: 'https://x.example/', outDir }), /outDir|output folder/i, outDir);
    }
    assert.ok(existsSync(path.join(FIXTURE_SITE, 'landing.html')), 'nothing was deleted');
  });
});
