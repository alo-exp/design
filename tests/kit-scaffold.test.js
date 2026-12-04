// Step 5 of the site kit: `alo-site create` writes the template, `alo-site upgrade` moves a site to
// another kit version. The scaffold is the sample site in kit/template/; the result must pass the
// kit's own shared unit checks and the doctor.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { before, describe, test } from 'node:test';
import { KIT_ROOT, KIT_VERSION, loadConfig } from '../kit/engine/config.mjs';
import { build } from '../kit/engine/build.mjs';
import { checkSite } from '../kit/engine/doctor.mjs';
import { create, scaffold, upgrade } from '../kit/engine/scaffold.mjs';
import { doctorSuite, unitSuite } from '../kit/suites/unit.mjs';
import { cli, listFiles, read, tempDir } from './kit-helpers.mjs';

const REPO = 'https://github.com/alo-exp/sample';
const make = async (options = {}) => {
  const root = await tempDir('scaffold');
  const dir = path.join(root, 'site');
  const result = await scaffold({ dir, name: 'Sample', repo: REPO, ...options });
  return { root, dir, result };
};
const fails = (promise, pattern, code = 1) => assert.rejects(promise, (error) => {
  assert.equal(error.code, code);
  assert.match(error.stderr, pattern);
  return true;
});

const TREE = ['.gitignore', 'content/CONTRACT.md', 'content/docs/architecture.md', 'content/docs/index.md', 'content/help/faq.md', 'content/help/index.md',
  'content/help/quick-start.md', 'e2e/site.spec.js', 'landing.html', 'og.png', 'package.json', 'playwright.config.js', 'project.css', 'site.config.yaml', 'tests/site.test.js'];

describe('scaffold: the files it writes', () => {
  test('the site folder holds the sample site, and the Pages workflow goes to the repository root', async () => {
    const { root, dir, result } = await make();
    assert.deepEqual(await listFiles(dir), TREE);
    assert.deepEqual(await listFiles(root), ['.github/workflows/pages.yml', 'AGENTS.md', 'CLAUDE.md', ...TREE.map((f) => `site/${f}`)].sort());
    assert.equal(result.root, root);
    assert.equal(result.dir, dir);
  });

  test('package.json pins alo-design at the kit version and defines the npm scripts a site runs', async () => {
    const { dir } = await make();
    const pkg = JSON.parse(await read(dir, 'package.json'));
    assert.equal(pkg.devDependencies['alo-design'], `github:alo-exp/design#v${KIT_VERSION}`);
    assert.equal(pkg.devDependencies['@playwright/test'], '1.65.0');
    assert.equal(pkg.name, 'sample-site');
    assert.equal(pkg.private, true);
    assert.equal(pkg.type, 'module');
    assert.equal(pkg.engines.node, '>=22');
    assert.deepEqual(pkg.scripts, {
      test: 'node --test tests/*.test.js', build: 'alo-site build', preview: 'alo-site preview', og: 'alo-site og',
      'test:browser': 'playwright test', doctor: 'alo-site doctor',
    });
    for (const version of Object.values(pkg.devDependencies).filter((v) => !v.startsWith('github:'))) assert.match(version, /^\d+\.\d+\.\d+$/, 'pinned exactly');
  });

  test('site.config.yaml is valid, carries the kit version and the answers given, and has no colour setting', async () => {
    const { dir } = await make({ tagline: 'Plain "quoted": tagline', description: 'A: tricky, "quoted" description.', domain: 'sample.alolabs.dev' });
    const config = loadConfig(dir);
    assert.equal(config.kit, KIT_VERSION);
    assert.equal(config.name, 'Sample');
    assert.equal(config.slug, 'sample');
    assert.equal(config.tagline, 'Plain "quoted": tagline');
    assert.equal(config.description, 'A: tricky, "quoted" description.');
    assert.equal(config.domain, 'sample.alolabs.dev');
    assert.equal(config.stage, 'alpha');
    assert.equal(config.siteDir, 'site');
    assert.equal(config.repo, REPO);
    assert.deepEqual(config.sections.map((s) => s.id), ['docs', 'help']);
    assert.doesNotMatch((await read(dir, 'site.config.yaml')).replace(/^#.*$/gm, ''), /accent|colou?r|palette/i, 'no colour setting');
  });

  test('the slug comes from the name unless given; a domain is optional and then not set', async () => {
    const a = await make({ name: 'Moon Base 9' });
    assert.equal(loadConfig(a.dir).slug, 'moon-base-9');
    const b = await make({ name: 'Moon Base 9', slug: 'mb9' });
    assert.equal(loadConfig(b.dir).slug, 'mb9');
    assert.equal(loadConfig(b.dir).domain, undefined);
    assert.ok(loadConfig(b.dir).tagline.length > 0 && loadConfig(b.dir).description.length > 0, 'a tagline and a description are filled in');
  });

  test('content: Docs has a landing page and a page, Help has a landing page, a quick start and a FAQ', async () => {
    const { dir } = await make();
    for (const file of ['content/docs/index.md', 'content/docs/architecture.md', 'content/help/index.md', 'content/help/quick-start.md', 'content/help/faq.md']) {
      assert.match(await read(dir, file), /^---\ntitle: .+\nsummary: .+\norder: \d+\nkeywords: \[.+\]\n/, file);
    }
    assert.match(await read(dir, 'content/CONTRACT.md'), /Content contract/);
  });

  test('project.css is layout only; the tests and the browser spec are the short calls into the kit; the template holds no placeholder', async () => {
    const { root, dir } = await make();
    const css = await read(dir, 'project.css');
    assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|hwb)\(/);
    const unit = await read(dir, 'tests/site.test.js');
    assert.match(unit, /from 'alo-design\/site\/unit'/);
    assert.match(unit, /unitSuite\(/);
    assert.match(unit, /doctorSuite\(/);
    const e2e = await read(dir, 'e2e/site.spec.js');
    assert.match(e2e, /from 'alo-design\/site\/e2e'/);
    assert.match(e2e, /e2eSuite\(\{ test, expect, siteDir/);
    assert.ok(e2e.trim().split('\n').length <= 4, 'the browser spec is three lines of code');
    assert.match(await read(dir, '.gitignore'), /^node_modules\/$/m);
    for (const file of [...(await listFiles(dir)).filter((f) => !f.endsWith('.png')).map((f) => path.join(dir, f)), path.join(root, '.github/workflows/pages.yml'), path.join(root, 'AGENTS.md'), path.join(root, 'CLAUDE.md')]) {
      assert.doesNotMatch(readFileSync(file, 'utf8'), /@@\w+@@/, `${file} has an unfilled placeholder`);
    }
  });

  test('the placeholder social preview is a 1200x630 PNG', async () => {
    const { dir } = await make();
    const bytes = readFileSync(path.join(dir, 'og.png'));
    assert.equal(bytes.readUInt32BE(16), 1200);
    assert.equal(bytes.readUInt32BE(20), 630);
  });
});

describe('scaffold: where it writes', () => {
  test('--site-dir names the site folder relative to the repository root; the workflow filters follow it', async () => {
    const root = await tempDir('scaffold-nested');
    const dir = path.join(root, 'web', 'docs');
    const result = await scaffold({ dir, name: 'Sample', repo: REPO, siteDir: 'web/docs' });
    assert.equal(result.root, root);
    assert.equal(loadConfig(dir).siteDir, 'web/docs');
    const workflow = await read(root, '.github/workflows/pages.yml');
    assert.match(workflow, /- 'web\/docs\/\*\*'/);
    assert.match(workflow, /working-directory: web\/docs\n/);
    assert.match(workflow, /path: web\/docs\/dist\n/);
  });

  test('a site folder that does not end in --site-dir is refused, and nothing is written', async () => {
    const root = await tempDir('scaffold-mismatch');
    await assert.rejects(scaffold({ dir: path.join(root, 'other'), name: 'Sample', repo: REPO, siteDir: 'web/docs' }), /must end in "web\/docs"/);
    assert.deepEqual(await listFiles(root), []);
  });

  test('a folder that is not called "site" is the repository root unless --site-dir says otherwise', async () => {
    const root = await tempDir('scaffold-root');
    const dir = path.join(root, 'my-site');
    const result = await scaffold({ dir, name: 'Sample', repo: REPO });
    assert.equal(result.root, dir);
    assert.equal(loadConfig(dir).siteDir, '.');
    assert.ok(existsSync(path.join(dir, '.github/workflows/pages.yml')));
    const workflow = await read(dir, '.github/workflows/pages.yml');
    assert.doesNotMatch(workflow, /working-directory/);
    assert.match(workflow, /path: dist\n/);
  });

  test('a non-empty folder is refused and left untouched; so is an existing Pages workflow', async () => {
    const root = await tempDir('scaffold-busy');
    const dir = path.join(root, 'site');
    mkdirSync(dir);
    writeFileSync(path.join(dir, 'notes.txt'), 'mine');
    await assert.rejects(scaffold({ dir, name: 'Sample', repo: REPO }), /not empty/);
    assert.deepEqual(await listFiles(root), ['site/notes.txt']);

    const other = await tempDir('scaffold-workflow');
    mkdirSync(path.join(other, '.github/workflows'), { recursive: true });
    writeFileSync(path.join(other, '.github/workflows/pages.yml'), 'name: mine\n');
    await assert.rejects(scaffold({ dir: path.join(other, 'site'), name: 'Sample', repo: REPO }), /already exists/);
    assert.deepEqual(await listFiles(other), ['.github/workflows/pages.yml']);
  });

  test('an empty folder is fine', async () => {
    const root = await tempDir('scaffold-empty');
    mkdirSync(path.join(root, 'site'));
    await scaffold({ dir: path.join(root, 'site'), name: 'Sample', repo: REPO });
    assert.ok(existsSync(path.join(root, 'site', 'site.config.yaml')));
  });

  test('bad answers are listed and nothing is written', async () => {
    const root = await tempDir('scaffold-bad');
    await assert.rejects(scaffold({ dir: path.join(root, 'site'), name: 'Sample', repo: 'not a repo', slug: 'Bad Slug' }), /site\.config\.yaml has 2 problems:(?=[\s\S]*slug)(?=[\s\S]*repo)/);
    assert.deepEqual(await listFiles(root), []);
  });
});

describe('alo-site create (the command)', () => {
  test('creates the site, says what to do next, and exits 0', async () => {
    const root = await tempDir('create-cli');
    const { stdout } = await cli(['create', path.join(root, 'site'), '--name', 'Sample', '--repo', REPO, '--tagline', 'Small and fast', '--domain', 'sample.alolabs.dev']);
    assert.match(stdout, /Created the Sample site in /);
    assert.match(stdout, /npm install/);
    assert.match(stdout, /npm run og/);
    assert.match(stdout, /pages\.yml/);
    assert.match(stdout, /AGENTS\.md/);
    assert.match(stdout, /CLAUDE\.md/);
    assert.equal(loadConfig(path.join(root, 'site')).tagline, 'Small and fast');
    assert.equal(loadConfig(path.join(root, 'site')).domain, 'sample.alolabs.dev');
  });

  test('usage errors exit 2: a missing --name or --repo, no folder, an unknown option', async () => {
    const root = await tempDir('create-usage');
    const dir = path.join(root, 'site');
    await fails(cli(['create', dir, '--repo', REPO]), /--name is required/, 2);
    await fails(cli(['create', dir, '--name', 'Sample']), /--repo is required/, 2);
    await fails(cli(['create', '--name', 'Sample', '--repo', REPO]), /folder/, 2);
    await fails(cli(['create', dir, '--name', 'Sample', '--repo', REPO, '--accent', '#fff']), /Unknown option '--accent'/, 2);
    assert.deepEqual(await listFiles(root), []);
  });

  test('a refusal (non-empty folder, invalid answers) exits 1 and says why', async () => {
    const root = await tempDir('create-refuse');
    mkdirSync(path.join(root, 'site'));
    writeFileSync(path.join(root, 'site', 'x'), '');
    await fails(cli(['create', path.join(root, 'site'), '--name', 'Sample', '--repo', REPO]), /create failed: .* not empty/);
    await fails(cli(['create', path.join(root, 'new'), '--name', 'Sample', '--repo', 'nope']), /create failed: site\.config\.yaml has 1 problem[\s\S]*repo/);
  });

  test('create() returns the exit code the command uses', async () => {
    const root = await tempDir('create-fn');
    assert.equal(await create({ args: [path.join(root, 'site'), '--name', 'Sample', '--repo', REPO], cwd: root }), 0);
    assert.equal(await create({ args: ['site2', '--name', 'Sample'], cwd: root }), 2);
  });
});

describe('the scaffolded site works', () => {
  test('it builds at a project path and at a domain root, through the engine', async () => {
    const { dir } = await make();
    for (const siteUrl of [`${REPO.replace('https://github.com/alo-exp', 'https://alo-exp.github.io')}/`, 'https://sample.alolabs.dev/']) {
      const out = await tempDir('scaffold-out');
      const result = await build({ siteDir: dir, siteUrl, outDir: out });
      assert.equal(result.pages, 5, 'Docs: landing and Architecture; Help: landing, Quick start, FAQ');
      assert.ok((await listFiles(out)).includes('index.html'));
    }
  });

  test('the doctor finds nothing to report', async () => {
    const { dir } = await make();
    assert.deepEqual(await checkSite(dir), []);
  });
});

// The scaffold passes the same shared checks a site runs in its own `npm test`.
const checked = await make({ domain: 'sample.alolabs.dev' });
unitSuite({ siteDir: checked.dir, describe, test, before });
doctorSuite({ siteDir: checked.dir, describe, test });

describe('AGENTS.md and CLAUDE.md: the brief every site gets', () => {
  const PROMPT = readFileSync(path.join(KIT_ROOT, 'kit', 'AGENT-PROMPT.md'), 'utf8').replace(/\n+$/, '');

  test('AGENTS.md at the repository root is the kit prompt under a managed notice, and CLAUDE.md imports it', async () => {
    const { root, dir } = await make();
    const agents = await read(root, 'AGENTS.md');
    assert.ok(agents.startsWith(`<!-- Managed by the alo-design site kit, version ${KIT_VERSION}.`), 'it opens with the managed notice');
    assert.ok(agents.includes(PROMPT), 'it holds the whole prompt, unchanged');
    assert.equal(await read(root, 'CLAUDE.md'), '@AGENTS.md\n');
    assert.ok(!existsSync(path.join(dir, 'AGENTS.md')), 'the brief is at the repository root, not in the site folder');
    assert.doesNotMatch(agents, /@@\w+@@/);
  });

  test('the notice tells the agent where the site is, that create has run, and where the plugin is', async () => {
    const { root } = await make();
    const agents = await read(root, 'AGENTS.md');
    for (const needle of ['The site is in `site/`', 'has already run', '`node_modules/alo-design`', '`DESIGN.md`', '`previews/`', 'https://github.com/alo-exp/design', `v${KIT_VERSION}`]) {
      assert.ok(agents.includes(needle), `AGENTS.md lacks "${needle}"`);
    }
  });

  test('a site that is the repository root says so, and names no site folder', async () => {
    const root = await tempDir('agents-root');
    await scaffold({ dir: root, name: 'Sample', repo: REPO });
    const agents = await read(root, 'AGENTS.md');
    assert.ok(agents.includes('This repository is the site'));
    assert.ok(!agents.includes('The site is in `'));
    assert.equal(await read(root, 'CLAUDE.md'), '@AGENTS.md\n');
  });

  test('an AGENTS.md or CLAUDE.md already at the repository root is refused, and nothing is written', async () => {
    for (const name of ['AGENTS.md', 'CLAUDE.md']) {
      const root = await tempDir('scaffold-brief');
      writeFileSync(path.join(root, name), 'mine\n');
      await assert.rejects(scaffold({ dir: path.join(root, 'site'), name: 'Sample', repo: REPO }), new RegExp(`${name.replace('.', '\\.')} already exists`));
      assert.deepEqual(await listFiles(root), [name]);
    }
  });

  test('upgrade at the installed version rewrites AGENTS.md and writes a missing CLAUDE.md, but never overwrites one the team wrote', async () => {
    const { root, dir } = await make();
    writeFileSync(path.join(root, 'AGENTS.md'), 'edited by hand\n');
    rmSync(path.join(root, 'CLAUDE.md'));
    assert.equal(await upgrade({ args: [KIT_VERSION], cwd: dir }), 0);
    assert.deepEqual(await checkSite(dir), []);
    assert.equal(await read(root, 'CLAUDE.md'), '@AGENTS.md\n');
    writeFileSync(path.join(root, 'CLAUDE.md'), '@AGENTS.md\n\nUse pnpm here.\n');
    assert.equal(await upgrade({ args: [KIT_VERSION], cwd: dir }), 0);
    assert.equal(await read(root, 'CLAUDE.md'), '@AGENTS.md\n\nUse pnpm here.\n');
  });
});

describe('alo-site upgrade', () => {
  test('moves the dependency pin and kit: to the version, keeps the rest of the configuration, and re-renders the managed files', async () => {
    const { root, dir } = await make();
    const before = await read(dir, 'site.config.yaml');
    writeFileSync(path.join(dir, 'content/CONTRACT.md'), 'edited by hand\n');
    const code = await upgrade({ args: [KIT_VERSION], cwd: dir });
    assert.equal(code, 0);
    assert.equal(await read(dir, 'site.config.yaml'), before, 'the same version leaves the configuration as it was');
    assert.deepEqual(await checkSite(dir), [], 'the managed file is rewritten');
    assert.ok(existsSync(path.join(root, '.github/workflows/pages.yml')));
  });

  test('another version: pin and kit: change, the message says to run npm install and then upgrade again, and nothing else of the site changes', async () => {
    const { dir } = await make();
    const config = (await read(dir, 'site.config.yaml')).replace(/^kit: .*$/m, 'kit: 0.3.0   # kept comment');
    writeFileSync(path.join(dir, 'site.config.yaml'), config);
    const landing = await read(dir, 'landing.html');
    const { stdout } = await cli(['upgrade', 'v9.8.7'], { cwd: dir });
    assert.match(await read(dir, 'site.config.yaml'), /^kit: 9\.8\.7   # kept comment$/m);
    assert.equal(JSON.parse(await read(dir, 'package.json')).devDependencies['alo-design'], 'github:alo-exp/design#v9.8.7');
    assert.match(stdout, /npm install/);
    assert.match(stdout, /alo-site upgrade 9\.8\.7/);
    assert.equal(await read(dir, 'landing.html'), landing);
    assert.match(await read(dir, 'site.config.yaml'), /^name: "?Sample"?$/m);
    assert.ok(!stdout.includes('Ran npm'), 'it never runs npm itself');
  });

  test('rejects what is not a version, and a folder that is not a site', async () => {
    const { dir } = await make();
    await fails(cli(['upgrade', 'latest'], { cwd: dir }), /upgrade failed: "latest" is not a version/);
    await fails(cli(['upgrade'], { cwd: dir }), /Usage: alo-site/, 2);
    const empty = await tempDir('upgrade-empty');
    await fails(cli(['upgrade', '0.3.1'], { cwd: empty }), /upgrade failed: [\s\S]*site\.config\.yaml: not found/);
  });
});
