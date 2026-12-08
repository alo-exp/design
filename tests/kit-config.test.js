// Step 1 of the site kit: site.config.yaml is validated, unknown keys are rejected and every error
// is listed at once. Also pins the public interface the later steps build on.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FIXTURE_SITE } from './kit-helpers.mjs';
import { CONFIG_FILE, ConfigError, KIT_VERSION, loadConfig, parseConfig } from '../kit/engine/config.mjs';

const BASE = `kit: 0.3.0
name: Demo
slug: demo
tagline: A demo
description: A demo project.
stage: alpha
version: 1.2.3
repo: https://github.com/alo-exp/demo
`;
const dir = os.tmpdir();
const errorsOf = (text, where = dir) => {
  try { parseConfig(text, { dir: where }); } catch (error) { assert.ok(error instanceof ConfigError, String(error)); return error.errors; }
  return [];
};
const tmp = () => mkdtempSync(path.join(os.tmpdir(), 'alo-kit-config-'));

describe('the fixture site configuration', () => {
  const config = loadConfig(FIXTURE_SITE);

  test('loads, and the version is read from the file it names', () => {
    assert.equal(config.name, 'Sample');
    assert.equal(config.slug, 'sample');
    assert.equal(config.version, '1.4.2');
    assert.equal(config.kit, '0.3.2');
    assert.equal(config.stage, 'alpha');
    assert.equal(config.dir, FIXTURE_SITE);
  });

  test('derived values: repository blob root, edit root and site URL', () => {
    assert.equal(config.repoBlob, 'https://github.com/alo-exp/sample/blob/main/');
    assert.equal(config.editRoot, 'https://github.com/alo-exp/sample/blob/main/site/content/');
    assert.equal(config.url, 'https://alo-exp.github.io/sample/');
    assert.equal(config.themeKey, 'sample-theme');
  });

  test('lists, sections and external docs keep their fields', () => {
    assert.deepEqual(config.sections.map((s) => s.id), ['docs', 'help']);
    assert.deepEqual(config.nav.map((n) => n.href), ['#how', '#features', '#install']);
    assert.deepEqual(config.cta, { label: 'Install Sample', href: '#install' });
    assert.equal(config.externalDocs[0].slug, 'roadmap-notes');
    assert.equal(config.og.headline, 'Sample, *fast* and small');
    assert.deepEqual(config.allowedHosts, ['github.com', 'alolabs.dev']);
  });
});

describe('defaults', () => {
  const config = parseConfig(BASE, { dir });

  test('branch, siteDir, sections, nav, footer, external docs and hosts have defaults', () => {
    assert.equal(config.branch, 'main');
    assert.equal(config.siteDir, 'site');
    assert.deepEqual(config.sections.map((s) => s.id), ['docs', 'help']);
    for (const section of config.sections) assert.ok(section.summary.length > 20, section.id);
    assert.deepEqual(config.nav, []);
    assert.deepEqual(config.footer, []);
    assert.deepEqual(config.externalDocs, []);
    assert.deepEqual(config.allowedHosts, ['github.com', 'alolabs.dev']);
  });

  test('the call to action defaults to installing the project, and og to the tagline', () => {
    assert.deepEqual(config.cta, { label: 'Install Demo', href: '#install' });
    assert.equal(config.og.headline, 'A demo');
    assert.equal(config.og.subline, '');
  });

  test('the site URL comes from the repository, or from the domain when there is one', () => {
    assert.equal(config.url, 'https://alo-exp.github.io/demo/');
    const custom = parseConfig(`${BASE}domain: demo.alolabs.dev\n`, { dir });
    assert.equal(custom.url, 'https://demo.alolabs.dev/');
    assert.equal(custom.domain, 'demo.alolabs.dev');
    const explicit = parseConfig(`${BASE}url: https://example.org/x\n`, { dir });
    assert.equal(explicit.url, 'https://example.org/x/');
  });

  test('a literal version is kept; siteDir "." puts the content at the repository root', () => {
    assert.equal(config.version, '1.2.3');
    const flat = parseConfig(`${BASE}siteDir: .\n`, { dir });
    assert.equal(flat.editRoot, 'https://github.com/alo-exp/demo/blob/main/content/');
  });
});

describe('validation', () => {
  test('a valid minimal file raises nothing', () => assert.deepEqual(errorsOf(BASE), []));

  test('every problem is listed in one error, and each cites site.config.yaml', () => {
    const errors = errorsOf(`kit: soon
name: ""
slug: Not A Slug
tagline: 7
description: ok
stage: gold
version: 1.2
repo: http://example.org/x
`);
    assert.ok(errors.length >= 7, errors.join('\n'));
    for (const key of ['kit', 'name', 'slug', 'tagline', 'stage', 'version', 'repo']) {
      assert.ok(errors.some((e) => e.startsWith(`${CONFIG_FILE}: ${key}`)), `no error for ${key}: ${errors.join(' | ')}`);
    }
    try { parseConfig('name: 1\n', { dir }); assert.fail('should throw'); } catch (error) {
      assert.match(error.message, /site\.config\.yaml/);
      assert.match(error.message, /\d+ problems?/);
      assert.ok(error.message.split('\n').length > 3, 'the message lists one line per problem');
    }
  });

  test('required keys are required', () => {
    const errors = errorsOf('kit: 0.3.0\n');
    for (const key of ['name', 'slug', 'tagline', 'description', 'stage', 'version', 'repo']) {
      assert.ok(errors.some((e) => e.includes(`${key}: is required`)), `${key} is not reported missing`);
    }
  });

  test('unknown keys are rejected at every level', () => {
    assert.ok(errorsOf(`${BASE}colour2: red\n`).some((e) => /unknown key "colour2"/.test(e)));
    assert.ok(errorsOf(`${BASE}nav:\n  - { label: A, href: "#a", icon: x }\n`).some((e) => /nav\[0\]: unknown key "icon"/.test(e)));
    assert.ok(errorsOf(`${BASE}cta: { label: A, href: "#a", style: big }\n`).some((e) => /cta: unknown key "style"/.test(e)));
    assert.ok(errorsOf(`${BASE}og: { headline: A, size: 3 }\n`).some((e) => /og: unknown key "size"/.test(e)));
    assert.ok(errorsOf(`${BASE}sections:\n  - { id: docs, label: Docs, summary: Words here, order: 1 }\n`).some((e) => /sections\[0\]: unknown key "order"/.test(e)));
  });

  test('there is no colour or accent setting: every project uses the house tokens', () => {
    for (const key of ['accent', 'color', 'colour', 'colors', 'palette', 'theme', 'brand']) {
      const errors = errorsOf(`${BASE}${key}: "#ff0000"\n`);
      assert.equal(errors.length, 1, key);
      assert.match(errors[0], new RegExp(`unknown key "${key}"`));
      assert.match(errors[0], /house accent/i, 'the message says why');
    }
  });

  test('stage is alpha, beta or stable', () => {
    for (const stage of ['alpha', 'beta', 'stable']) assert.deepEqual(errorsOf(BASE.replace('stage: alpha', `stage: ${stage}`)), []);
    assert.ok(errorsOf(BASE.replace('stage: alpha', 'stage: rc')).some((e) => /stage: must be one of alpha, beta, stable/.test(e)));
  });

  test('slug is lowercase kebab-case; repo is a GitHub repository over https', () => {
    for (const slug of ['Demo', 'my_app', '-x', 'x-', '1abc', 'a b']) assert.ok(errorsOf(BASE.replace('slug: demo', `slug: ${JSON.stringify(slug)}`)).some((e) => /slug:/.test(e)), slug);
    for (const repo of ['https://gitlab.com/a/b', 'http://github.com/a/b', 'https://github.com/a', 'https://github.com/a/b/c', 'git@github.com:a/b.git', 'https://github.com/a/b?x=1']) {
      assert.ok(errorsOf(BASE.replace('https://github.com/alo-exp/demo', repo)).some((e) => /repo:/.test(e)), repo);
    }
  });

  test('version: a literal x.y.z, or a file and key that exist', () => {
    assert.ok(errorsOf(BASE.replace('version: 1.2.3', 'version: latest')).some((e) => /version:/.test(e)));
    const where = tmp();
    writeFileSync(path.join(where, 'package.json'), JSON.stringify({ version: '3.4.5', meta: { v: '0.0.1' }, bad: 'x' }));
    const ok = (version) => parseConfig(BASE.replace('version: 1.2.3', `version: ${version}`), { dir: where }).version;
    assert.equal(ok('{ file: package.json, key: version }'), '3.4.5');
    assert.equal(ok('{ file: package.json, key: meta.v }'), '0.0.1');
    for (const version of ['{ file: nope.json, key: version }', '{ file: package.json, key: nope }', '{ file: package.json, key: bad }',
      '{ file: package.json }', '{ key: version }', '{ file: ../../etc/x.json, key: version, extra: 1 }']) {
      assert.ok(errorsOf(BASE.replace('version: 1.2.3', `version: ${version}`), where).some((e) => /version/.test(e)), version);
    }
  });

  test('the version file must be JSON', () => {
    const where = tmp();
    writeFileSync(path.join(where, 'package.json'), '{not json');
    assert.ok(errorsOf(BASE.replace('version: 1.2.3', 'version: { file: package.json, key: version }'), where).some((e) => /version:.*JSON/.test(e)));
  });

  test('url is https with no query or fragment; domain is a bare host name', () => {
    for (const url of ['http://x.example/', 'https://x.example/?a=1', 'https://x.example/#a', 'not a url']) {
      assert.ok(errorsOf(`${BASE}url: ${JSON.stringify(url)}\n`).some((e) => /url:/.test(e)), url);
    }
    for (const domain of ['https://demo.alolabs.dev', 'demo.alolabs.dev/x', 'Demo', 'demo', 'a b.dev']) {
      assert.ok(errorsOf(`${BASE}domain: ${JSON.stringify(domain)}\n`).some((e) => /domain:/.test(e)), domain);
    }
  });

  test('siteDir is a relative path inside the repository', () => {
    for (const siteDir of ['/abs', '../up', 'a/../../b', 'C:\\x']) assert.ok(errorsOf(`${BASE}siteDir: ${JSON.stringify(siteDir)}\n`).some((e) => /siteDir:/.test(e)), siteDir);
    assert.deepEqual(errorsOf(`${BASE}siteDir: docs/site\n`), []);
  });

  test('links: in-page anchor, https URL or site-relative path; never another scheme', () => {
    const link = (href) => errorsOf(`${BASE}nav:\n  - { label: A, href: ${JSON.stringify(href)} }\n`);
    for (const href of ['#how', 'https://example.org/x', 'docs/', 'help/install/#a']) assert.deepEqual(link(href), [], href);
    for (const href of ['', 'javascript:alert(1)', 'http://example.org', '//example.org', '/docs/', '../x', 'mailto:a@b.c', 'data:text/html,x']) {
      assert.ok(link(href).some((e) => /nav\[0\]\.href/.test(e)), `"${href}" should be rejected`);
    }
    assert.ok(errorsOf(`${BASE}nav:\n  - { href: "#a" }\n`).some((e) => /nav\[0\]\.label: is required/.test(e)));
    assert.ok(errorsOf(`${BASE}nav: nope\n`).some((e) => /nav: must be a list/.test(e)));
    assert.ok(errorsOf(`${BASE}footer:\n  - { label: A, href: "#x" }\n`).some((e) => /footer\[0\]\.href/.test(e)), 'a footer link cannot be an in-page anchor');
  });

  test('sections: kebab-case ids, unique, with a label and a summary', () => {
    const sections = (body) => errorsOf(`${BASE}sections:\n${body}`);
    assert.ok(sections('  - { id: Docs, label: Docs, summary: Some words here }\n  - { id: help, label: Help, summary: Some words here }\n').some((e) => /sections\[0\]\.id/.test(e)));
    assert.ok(sections('  - { id: docs, label: Docs, summary: Some words here }\n  - { id: docs, label: Other, summary: Some words here }\n').some((e) => /duplicate section id "docs"/.test(e)));
    assert.ok(sections('  - { id: assets, label: Assets, summary: Some words here }\n  - { id: help, label: Help, summary: Some words here }\n').some((e) => /sections\[0\]\.id: "assets" is reserved/.test(e)));
    assert.ok(sections('  - { id: docs, label: "", summary: Some words here }\n  - { id: help, label: Help, summary: Some words here }\n').some((e) => /sections\[0\]\.label/.test(e)));
    assert.ok(sections('  []\n').some((e) => /sections: must list 2 to 4 sections/.test(e)));
    assert.ok(sections('  - { id: guide, label: Guide, summary: Some words here }\n').some((e) => /sections: must list 2 to 4 sections/.test(e)), 'each section searches the other, so there are at least two');
    assert.deepEqual(sections('  - { id: guide, label: Guide, summary: Some words here }\n  - { id: faq, label: FAQ, summary: Some words here }\n'), []);
    assert.ok(sections(['a', 'b', 'c', 'd', 'e'].map((id) => `  - { id: ${id}, label: ${id}, summary: Some words here }\n`).join('')).some((e) => /must list 2 to 4 sections/.test(e)));
  });

  test('external docs: file, section, slug, title, order, summary and 3 to 12 keywords', () => {
    const doc = (extra = '') => `${BASE}externalDocs:\n  - file: docs/a.md\n    section: docs\n    slug: a-plan\n    title: A plan\n    order: 5\n    summary: What the plan is.\n    keywords: [one, two, three]\n${extra}`;
    assert.deepEqual(errorsOf(doc()), []);
    assert.ok(errorsOf(doc('    nope: 1\n')).some((e) => /externalDocs\[0\]: unknown key "nope"/.test(e)));
    assert.ok(errorsOf(doc().replace('section: docs', 'section: blog')).some((e) => /externalDocs\[0\]\.section: "blog" is not one of the sections/.test(e)));
    assert.ok(errorsOf(doc().replace('slug: a-plan', 'slug: A_Plan')).some((e) => /externalDocs\[0\]\.slug/.test(e)));
    assert.ok(errorsOf(doc().replace('file: docs/a.md', 'file: ../a.md')).some((e) => /externalDocs\[0\]\.file/.test(e)));
    assert.ok(errorsOf(doc().replace('order: 5', 'order: five')).some((e) => /externalDocs\[0\]\.order/.test(e)));
    assert.ok(errorsOf(doc().replace('[one, two, three]', '[one]')).some((e) => /externalDocs\[0\]\.keywords: must list 3 to 12/.test(e)));
    assert.ok(errorsOf(`${doc()}  - file: docs/b.md\n    section: docs\n    slug: a-plan\n    title: B\n    order: 6\n    summary: S words.\n    keywords: [a, b, c]\n`).some((e) => /duplicate external doc slug "a-plan"/.test(e)));
  });

  test('og and allowedHosts', () => {
    assert.ok(errorsOf(`${BASE}og: { headline: "" }\n`).some((e) => /og\.headline/.test(e)));
    assert.ok(errorsOf(`${BASE}allowedHosts: [https://github.com]\n`).some((e) => /allowedHosts\[0\]/.test(e)));
    assert.ok(errorsOf(`${BASE}allowedHosts: github.com\n`).some((e) => /allowedHosts: must be a list/.test(e)));
    assert.deepEqual(errorsOf(`${BASE}allowedHosts: [github.com, docs.example.org]\n`), []);
  });
});

describe('loading from disk', () => {
  test('a missing file, a file that is not YAML and a file that is not a mapping are reported with their name', () => {
    const where = tmp();
    assert.throws(() => loadConfig(where), (e) => e instanceof ConfigError && /site\.config\.yaml: not found/.test(e.message));
    writeFileSync(path.join(where, CONFIG_FILE), 'a: [unclosed\n');
    assert.throws(() => loadConfig(where), (e) => e instanceof ConfigError && /site\.config\.yaml: .*YAML/.test(e.message));
    writeFileSync(path.join(where, CONFIG_FILE), '- a\n- b\n');
    assert.throws(() => loadConfig(where), (e) => e instanceof ConfigError && /must be a mapping/.test(e.message));
    writeFileSync(path.join(where, CONFIG_FILE), '');
    assert.throws(() => loadConfig(where), (e) => e instanceof ConfigError);
  });

  test('duplicate YAML keys are an error, not a silent last-one-wins', () => {
    assert.ok(errorsOf(`${BASE}name: Other\n`).length > 0);
  });

  test('the version of the kit is the version of this package', async () => {
    const pkg = JSON.parse((await import('node:fs')).readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    assert.equal(KIT_VERSION, pkg.version);
    mkdirSync(path.join(tmp(), 'x'));
  });
});

// The interfaces the later steps and the sites build on. Their bodies arrive in later steps; the
// names and arities are fixed here.
describe('frozen public interfaces', () => {
  test('build, loadContent and the two suites are exported with their final signatures', async () => {
    const { build } = await import('../kit/engine/build.mjs');
    const { loadContent, searchIndexScript } = await import('../kit/engine/content.mjs');
    const { unitSuite } = await import('../kit/suites/unit.mjs');
    const { e2eSuite } = await import('../kit/suites/e2e.mjs');
    for (const fn of [build, loadContent, searchIndexScript, unitSuite, e2eSuite]) assert.equal(typeof fn, 'function');
    assert.equal(build.length, 0, 'build takes one optional options object');
    assert.equal(loadContent.length, 1, 'loadContent takes one options object');
    assert.equal(unitSuite.length, 1);
    assert.equal(e2eSuite.length, 1);
  });
});
