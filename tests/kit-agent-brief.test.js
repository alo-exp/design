// The agent brief's place: `agentBrief: root` (the default) keeps AGENTS.md and CLAUDE.md at the repository
// root; `agentBrief: site` keeps them in the site folder, for a repository whose root already holds its own
// AGENTS.md or CLAUDE.md. Create, upgrade, the doctor and the Pages workflow all follow the setting.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import YAML from 'yaml';
import { ConfigError, KIT_ROOT, KIT_VERSION, briefDirOf, loadConfig, parseConfig, repoRootOf } from '../kit/engine/config.mjs';
import { checkSite } from '../kit/engine/doctor.mjs';
import { managedFiles, scaffold, upgrade } from '../kit/engine/scaffold.mjs';
import { cli, listFiles, read, tempDir } from './kit-helpers.mjs';

const REPO = 'https://github.com/alo-exp/sample';
const BASE = `kit: 0.3.0
name: Demo
slug: demo
tagline: A demo
description: A demo project.
stage: alpha
version: 1.2.3
repo: https://github.com/alo-exp/demo
`;
const errorsOf = (text) => {
  try { parseConfig(text, { dir: os.tmpdir() }); } catch (error) { assert.ok(error instanceof ConfigError, String(error)); return error.errors; }
  return [];
};
const PROMPT = readFileSync(path.join(KIT_ROOT, 'kit', 'AGENT-PROMPT.md'), 'utf8').replace(/\n+$/, '');
const edit = (file, change) => writeFileSync(file, change(readFileSync(file, 'utf8')));
const only = (problems, pattern) => {
  const found = problems.filter((p) => pattern.test(p));
  assert.ok(found.length > 0, `no problem matches ${pattern} in:\n${problems.join('\n')}`);
  return found;
};
// A repository whose root already has its own AGENTS.md and CLAUDE.md, with the site made in site/.
const OWN_AGENTS = '# Our repository guide\n\nRun make check.\n';
const OWN_CLAUDE = '# Notes for Claude\n\nSee AGENTS.md.\n';
async function inSite(options = {}) {
  const root = await tempDir('brief');
  writeFileSync(path.join(root, 'AGENTS.md'), OWN_AGENTS);
  writeFileSync(path.join(root, 'CLAUDE.md'), OWN_CLAUDE);
  const dir = path.join(root, 'site');
  const result = await scaffold({ dir, name: 'Sample', repo: REPO, agentBrief: 'site', ...options });
  return { root, dir, result };
}

describe('agentBrief in site.config.yaml', () => {
  test('defaults to root, and the brief folder is then the repository root', () => {
    const config = parseConfig(BASE, { dir: path.join(os.tmpdir(), 'repo', 'site') });
    assert.equal(config.agentBrief, 'root');
    assert.equal(briefDirOf(config), repoRootOf(config));
  });

  test('site puts the brief folder in the site folder', () => {
    const dir = path.join(os.tmpdir(), 'repo', 'site');
    const config = parseConfig(`${BASE}agentBrief: site\n`, { dir });
    assert.equal(config.agentBrief, 'site');
    assert.equal(briefDirOf(config), dir);
  });

  test('any other value is an error that names the two choices', () => {
    for (const bad of ['docs', 'Site', '1', '[site]']) {
      const errors = errorsOf(`${BASE}agentBrief: ${bad}\n`);
      assert.equal(errors.length, 1, `${bad}: ${errors.join('; ')}`);
      assert.match(errors[0], /agentBrief: must be /);
      if (/^[a-z]/i.test(bad)) assert.match(errors[0], /must be one of root, site/);
    }
  });
});

describe('create with agentBrief: site', () => {
  test('writes AGENTS.md and CLAUDE.md into the site folder and leaves the repository root\'s own files alone', async () => {
    const { root, dir, result } = await inSite();
    assert.equal(await read(root, 'AGENTS.md'), OWN_AGENTS);
    assert.equal(await read(root, 'CLAUDE.md'), OWN_CLAUDE);
    const agents = await read(dir, 'AGENTS.md');
    assert.ok(agents.startsWith(`<!-- Managed by the alo-design site kit, version ${KIT_VERSION}.`));
    assert.ok(agents.includes(PROMPT), 'the brief holds the whole prompt, unchanged');
    assert.equal(await read(dir, 'CLAUDE.md'), '@AGENTS.md\n');
    assert.ok(result.files.includes('site/AGENTS.md') && result.files.includes('site/CLAUDE.md'));
    assert.ok(result.files.includes('.github/workflows/pages.yml'), 'the Pages workflow still goes to the repository root');
    assert.ok(!result.files.includes('AGENTS.md') && !result.files.includes('CLAUDE.md'));
  });

  test('records the choice in site.config.yaml, so upgrade and the doctor follow it', async () => {
    const { dir } = await inSite();
    assert.match(await read(dir, 'site.config.yaml'), /^agentBrief: site$/m);
    assert.equal(loadConfig(dir).agentBrief, 'site');
  });

  test('the default writes no agentBrief line, and keeps the brief at the root', async () => {
    const root = await tempDir('brief-default');
    const dir = path.join(root, 'site');
    await scaffold({ dir, name: 'Sample', repo: REPO });
    assert.doesNotMatch(await read(dir, 'site.config.yaml'), /agentBrief/);
    assert.ok(existsSync(path.join(root, 'AGENTS.md')) && !existsSync(path.join(dir, 'AGENTS.md')));
  });

  test('the notice in the brief says it sits in the site folder beside CLAUDE.md, and the workflow at the root', async () => {
    const { dir } = await inSite();
    const agents = await read(dir, 'AGENTS.md');
    assert.ok(agents.includes('The site is in `site/`'));
    assert.match(agents, /This file and `CLAUDE.md`, which imports it for Claude Code, are in the site folder/);
    assert.match(agents, /`\.github\/workflows\/pages\.yml`, the Pages deploy, is at the repository root/);
    assert.doesNotMatch(agents, /both at the repository root/);
  });

  test('a clean site passes the doctor', async () => {
    const { dir } = await inSite();
    assert.deepEqual(await checkSite(dir), []);
  });

  test('an existing workflow at the root is still refused, and nothing is written', async () => {
    const root = await tempDir('brief-workflow');
    writeFileSync(path.join(root, 'AGENTS.md'), OWN_AGENTS);
    const workflow = path.join(root, '.github', 'workflows');
    await import('node:fs').then(({ mkdirSync }) => mkdirSync(workflow, { recursive: true }));
    writeFileSync(path.join(workflow, 'pages.yml'), 'name: mine\n');
    await assert.rejects(scaffold({ dir: path.join(root, 'site'), name: 'Sample', repo: REPO, agentBrief: 'site' }), /pages\.yml already exists/);
    assert.deepEqual(await listFiles(root), ['.github/workflows/pages.yml', 'AGENTS.md']);
  });

  test('when the site is the repository root, site and root are the same place', async () => {
    const root = await tempDir('brief-dot');
    await scaffold({ dir: root, name: 'Sample', repo: REPO, agentBrief: 'site' });
    assert.ok(existsSync(path.join(root, 'AGENTS.md')) && existsSync(path.join(root, 'CLAUDE.md')));
    assert.deepEqual(await checkSite(root), []);
  });

  test('scaffold rejects an unknown agentBrief before it writes anything', async () => {
    const root = await tempDir('brief-bad');
    await assert.rejects(scaffold({ dir: path.join(root, 'site'), name: 'Sample', repo: REPO, agentBrief: 'docs' }), /agentBrief: must be one of root, site/);
    assert.deepEqual(await listFiles(root), []);
  });
});

describe('the managed files and the Pages workflow with agentBrief: site', () => {
  test('managedFiles holds AGENTS.md in the site folder', async () => {
    const { root, dir } = await inSite();
    const labels = managedFiles(loadConfig(dir)).map((f) => f.label).sort();
    assert.deepEqual(labels, ['.github/workflows/pages.yml', 'site/AGENTS.md', 'site/content/CONTRACT.md', 'site/playwright.config.js']);
    assert.ok(managedFiles(loadConfig(dir)).every((f) => f.file.startsWith(root)));
  });

  test('the workflow watches the site folder, which holds the brief, and no root AGENTS.md', async () => {
    const { root } = await inSite();
    const workflow = YAML.parse(await read(root, '.github/workflows/pages.yml'));
    assert.deepEqual(workflow.on.push.paths, ['site/**', '.github/workflows/pages.yml']);
    assert.deepEqual(workflow.on.pull_request.paths, workflow.on.push.paths);
  });
});

describe('the doctor with agentBrief: site', () => {
  test('an edited site/AGENTS.md fails, and the root AGENTS.md is the repository\'s own and never compared', async () => {
    const { root, dir } = await inSite();
    edit(path.join(root, 'AGENTS.md'), (t) => `${t}\nMore of our own notes.\n`);
    assert.deepEqual(await checkSite(dir), []);
    edit(path.join(dir, 'AGENTS.md'), (t) => `${t}\nAn extra line.\n`);
    const [problem] = only(await checkSite(dir), /^site\/AGENTS\.md differs from the kit's rendering/);
    assert.match(problem, /keep your own notes for coding agents in CLAUDE\.md/);
  });

  test('a missing site/AGENTS.md fails', async () => {
    const { dir } = await inSite();
    rmSync(path.join(dir, 'AGENTS.md'));
    only(await checkSite(dir), /^site\/AGENTS\.md is missing/);
  });

  test('site/CLAUDE.md must exist and import the brief; the root CLAUDE.md does not count', async () => {
    const { dir } = await inSite();
    writeFileSync(path.join(dir, 'CLAUDE.md'), '# Notes\n');
    only(await checkSite(dir), /site\/CLAUDE\.md does not import AGENTS\.md/);
    rmSync(path.join(dir, 'CLAUDE.md'));
    only(await checkSite(dir), /site\/CLAUDE\.md is missing/);
    writeFileSync(path.join(dir, 'CLAUDE.md'), '@AGENTS.md\n\nOur notes.\n');
    assert.deepEqual(await checkSite(dir), []);
  });

  test('a brief left at the root after switching to site is not mistaken for the managed one', async () => {
    const root = await tempDir('brief-switch');
    const dir = path.join(root, 'site');
    await scaffold({ dir, name: 'Sample', repo: REPO });
    edit(path.join(dir, 'site.config.yaml'), (t) => `${t}agentBrief: site\n`);
    only(await checkSite(dir), /^site\/AGENTS\.md is missing/);
    only(await checkSite(dir), /^site\/CLAUDE\.md is missing/);
  });
});

describe('upgrade with agentBrief: site', () => {
  test('rewrites site/AGENTS.md, writes a missing site/CLAUDE.md, and never touches the root files', async () => {
    const { root, dir } = await inSite();
    writeFileSync(path.join(dir, 'AGENTS.md'), 'edited by hand\n');
    rmSync(path.join(dir, 'CLAUDE.md'));
    assert.equal(await upgrade({ args: [KIT_VERSION], cwd: dir }), 0);
    assert.deepEqual(await checkSite(dir), []);
    assert.equal(await read(dir, 'CLAUDE.md'), '@AGENTS.md\n');
    assert.equal(await read(root, 'AGENTS.md'), OWN_AGENTS);
    assert.equal(await read(root, 'CLAUDE.md'), OWN_CLAUDE);
  });

  test('moving an existing site to agentBrief: site, then upgrading, writes the brief into the site folder', async () => {
    const root = await tempDir('brief-move');
    const dir = path.join(root, 'site');
    await scaffold({ dir, name: 'Sample', repo: REPO });
    edit(path.join(dir, 'site.config.yaml'), (t) => `${t}agentBrief: site\n`);
    assert.equal(await upgrade({ args: [KIT_VERSION], cwd: dir }), 0);
    assert.deepEqual(await checkSite(dir), []);
    assert.equal(await read(dir, 'CLAUDE.md'), '@AGENTS.md\n');
  });
});

describe('alo-site create --agent-brief', () => {
  test('site is accepted, and the summary names where the brief went', async () => {
    const root = await tempDir('brief-cli');
    writeFileSync(path.join(root, 'AGENTS.md'), OWN_AGENTS);
    const { stdout } = await cli(['create', 'site', '--name', 'Sample', '--repo', REPO, '--agent-brief', 'site'], { cwd: root });
    assert.match(stdout, /Agent brief: +site\/AGENTS\.md, imported by site\/CLAUDE\.md/);
    assert.equal(await read(root, 'AGENTS.md'), OWN_AGENTS);
  });

  test('another value is a usage error, and nothing is written', async () => {
    const root = await tempDir('brief-cli-bad');
    await assert.rejects(cli(['create', 'site', '--name', 'Sample', '--repo', REPO, '--agent-brief', 'docs'], { cwd: root }), (error) => {
      assert.equal(error.code, 2);
      assert.match(error.stderr, /--agent-brief must be root or site/);
      return true;
    });
    assert.deepEqual(await listFiles(root), []);
  });

  test('the usage text documents the option', async () => {
    const { stdout } = await cli(['create', '--help']);
    assert.match(stdout, /--agent-brief <where>/);
  });
});
