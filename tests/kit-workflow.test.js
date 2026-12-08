// Step 5 of the site kit: the GitHub Pages workflow is rendered from site.config.yaml. These are the
// checks the Optimax workflow had, run on the kit's rendering: the same path filter for pushes and
// pull requests, deployment gated to main, the npm script contract, a pinned action for every step.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import YAML from 'yaml';
import { loadConfig } from '../kit/engine/config.mjs';
import { managedFiles, scaffold } from '../kit/engine/scaffold.mjs';
import { read, tempDir } from './kit-helpers.mjs';

const REPO = 'https://github.com/alo-exp/sample';
const WORKFLOW = '.github/workflows/pages.yml';

async function site({ siteDir = 'site', extra = '' } = {}) {
  const root = await tempDir('workflow');
  const dir = siteDir === '.' ? root : path.join(root, ...siteDir.split('/'));
  mkdirSync(path.dirname(dir), { recursive: true });
  await scaffold({ dir, name: 'Sample', repo: REPO, siteDir });
  if (extra) writeFileSync(path.join(dir, 'site.config.yaml'), `${await read(dir, 'site.config.yaml')}${extra}`);
  const text = await read(root, WORKFLOW);
  return { root, dir, text, workflow: YAML.parse(text) };
}
const paths = (trigger) => trigger.paths;

describe('the Pages workflow of a site in site/', () => {
  test('is valid YAML, named for the site, and triggered by pushes to main, pull requests and by hand', async () => {
    const { workflow } = await site();
    assert.equal(workflow.name, 'Deploy Sample website');
    assert.deepEqual(workflow.on.push.branches, ['main']);
    assert.ok('pull_request' in workflow.on && 'workflow_dispatch' in workflow.on);
    assert.deepEqual(workflow.permissions, { contents: 'read' });
  });

  test('pull requests build with the same path filter as main; the filter is the site folder and the workflow itself', async () => {
    const { workflow } = await site();
    assert.deepEqual(paths(workflow.on.pull_request), paths(workflow.on.push));
    assert.deepEqual(paths(workflow.on.push), ['site/**', 'AGENTS.md', '.github/workflows/pages.yml']);
  });

  test('deployment stays gated to main, and a pull request without Pages access still builds', async () => {
    const { workflow, text } = await site();
    assert.equal(workflow.jobs.deploy.if, "github.ref == 'refs/heads/main'");
    assert.equal(workflow.jobs.deploy.needs, 'build');
    assert.deepEqual(workflow.jobs.deploy.permissions, { pages: 'write', 'id-token': 'write' });
    // A pull request may lack Pages access, so it skips the Pages lookup and builds for the configured url.
    // Skipped, not allowed to fail: on the branch a failed lookup fails the run.
    const configure = workflow.jobs.build.steps.find((s) => s.id === 'pages');
    assert.equal(configure.if, "github.event_name != 'pull_request'");
    assert.match(text, /SITE_URL: \$\{\{ steps\.pages\.outputs\.base_url \}\}/);
    assert.match(workflow.concurrency.group, /pages-pr-/);
    assert.equal(workflow.concurrency['cancel-in-progress'], false);
  });

  test('the build job runs the npm script contract in order and uploads only the site folder\'s dist', async () => {
    const { workflow } = await site();
    const runs = workflow.jobs.build.steps.filter((s) => s.run).map((s) => s.run);
    assert.deepEqual(runs, ['npm ci', 'npm test', 'npm run build', 'npx playwright install --with-deps chromium', 'npm run test:browser']);
    assert.equal(workflow.jobs.build.defaults.run['working-directory'], 'site');
    const upload = workflow.jobs.build.steps.find((s) => /upload-pages-artifact/.test(s.uses ?? ''));
    assert.equal(upload.with.path, 'site/dist');
    assert.equal(workflow.jobs.build.steps.find((s) => /setup-node/.test(s.uses ?? '')).with['cache-dependency-path'], 'site/package-lock.json');
    assert.equal(workflow.jobs.build.steps.find((s) => /upload-artifact@/.test(s.uses ?? '')).with.path, 'site/test-results/**/test-failed-*.png');
  });

  test('no job or step hides a failure with continue-on-error', async () => {
    const { workflow, text } = await site();
    assert.doesNotMatch(text, /continue-on-error/);
    for (const job of Object.values(workflow.jobs)) for (const step of job.steps ?? []) assert.ok(!('continue-on-error' in step), step.name);
  });

  test('JavaScript actions run on Node 24, set once for the whole workflow', async () => {
    const { workflow } = await site();
    assert.equal(workflow.env?.FORCE_JAVASCRIPT_ACTIONS_TO_NODE24, true);
  });

  test('every action is pinned to a full commit SHA, with its tag in a comment', async () => {
    const { text, workflow } = await site();
    const uses = [...text.matchAll(/^\s+uses: (\S+)(.*)$/gm)];
    assert.ok(uses.length >= 6, `expected at least 6 actions, got ${uses.length}`);
    for (const [, action, rest] of uses) {
      assert.match(action, /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/, `${action} is not pinned to a commit`);
      assert.match(rest, /# v?\d/, `${action} has no version comment`);
    }
    const jobs = Object.values(workflow.jobs);
    for (const job of jobs) {
      assert.ok(job['timeout-minutes'] > 0 && job['timeout-minutes'] <= 15, 'jobs have a timeout');
      assert.equal(job.permissions && Object.values(job.permissions).includes('write'), job === workflow.jobs.deploy ? true : false, 'only the deploy job writes');
    }
  });

  test('every action is on the release that Ālo Labs repositories pin, the same one in every site', async () => {
    const { text } = await site();
    const pinned = Object.fromEntries([...text.matchAll(/^\s+uses: ([\w.-]+\/[\w.-]+)@([0-9a-f]{40}) # (\S+)$/gm)].map(([, a, sha, tag]) => [a, `${sha} ${tag}`]));
    assert.deepEqual(pinned, {
      'actions/checkout': '3d3c42e5aac5ba805825da76410c181273ba90b1 v7.0.1',
      'actions/setup-node': '949feb2413d6458794dcd2491c4babbbce0c15c1 v7.1.0',
      'actions/configure-pages': '45bfe0192ca1faeb007ade9deae92b16b8254a0d v6.0.0',
      'actions/upload-artifact': 'cf430e030ddbb5b0abf93d22962f4752f3646cd9 v7.0.2',
      'actions/upload-pages-artifact': 'fc324d3547104276b827a68afc52ff2a11cc49c9 v5.0.0',
      'actions/deploy-pages': '368f82528645a54fb793d4d04e342629a3f51346 v5.0.1',
    });
  });

  test('the checkout does not keep credentials; Node is 22', async () => {
    const { workflow } = await site();
    assert.equal(workflow.jobs.build.steps.find((s) => /checkout/.test(s.uses ?? '')).with['persist-credentials'], false);
    assert.equal(workflow.jobs.build.steps.find((s) => /setup-node/.test(s.uses ?? '')).with['node-version'], '22');
  });

  test('a failed browser run keeps its screenshots, as the Optimax workflow does', async () => {
    const { workflow } = await site();
    const keep = workflow.jobs.build.steps.find((s) => /upload-artifact@/.test(s.uses ?? ''));
    assert.match(keep.if, /failure\(\)/);
    assert.equal(keep.with['retention-days'], 1);
  });
});

describe('the workflow follows the configuration', () => {
  test('the site folder: a nested folder, and the repository root', async () => {
    const nested = await site({ siteDir: 'web/docs' });
    assert.deepEqual(paths(nested.workflow.on.push), ['web/docs/**', 'AGENTS.md', '.github/workflows/pages.yml']);
    assert.equal(nested.workflow.jobs.build.defaults.run['working-directory'], 'web/docs');
    assert.equal(nested.workflow.jobs.build.steps.find((s) => /upload-pages/.test(s.uses ?? '')).with.path, 'web/docs/dist');
    const top = await site({ siteDir: '.' });
    assert.deepEqual(paths(top.workflow.on.push), ['**']);
    assert.equal(top.workflow.jobs.build.defaults, undefined);
    assert.equal(top.workflow.jobs.build.steps.find((s) => /upload-pages/.test(s.uses ?? '')).with.path, 'dist');
    assert.equal(top.workflow.jobs.build.steps.find((s) => /setup-node/.test(s.uses ?? '')).with['cache-dependency-path'], 'package-lock.json');
  });

  test('external doc sources and the version file are watched, once each', async () => {
    const extra = `externalDocs:
  - { file: docs/next/vision.md, section: docs, slug: vision, title: Vision, order: 40, summary: The plan., keywords: [vision, plan, next] }
  - { file: docs/next/design.md, section: docs, slug: design, title: Design, order: 41, summary: The design., keywords: [design, plan, next] }
  - { file: NOTES.md, section: docs, slug: notes, title: Notes, order: 42, summary: Notes., keywords: [notes, plan, next] }
`;
    const { dir, root } = await site({ extra });
    const render = () => YAML.parse(managedFiles(loadConfig(dir)).find((f) => f.file.endsWith('pages.yml')).content);
    const workflow = render();
    assert.deepEqual(paths(workflow.on.push), ['site/**', 'docs/next/**', 'NOTES.md', 'AGENTS.md', '.github/workflows/pages.yml']);
    assert.deepEqual(paths(workflow.on.pull_request), paths(workflow.on.push));

    // A version read from a file in the repository is watched too, so a release redeploys.
    const config = (await read(dir, 'site.config.yaml')).replace(/^version: .*$/m, 'version: { file: ../package.json, key: version }');
    writeFileSync(path.join(dir, 'site.config.yaml'), config);
    writeFileSync(path.join(root, 'package.json'), '{"name":"sample","version":"2.0.0"}');
    assert.deepEqual(paths(render().on.push), ['site/**', 'docs/next/**', 'NOTES.md', 'package.json', 'AGENTS.md', '.github/workflows/pages.yml']);
  });

  test('the name is shown as written, and the rendering is the same every time', async () => {
    const { dir, root } = await site();
    const once = managedFiles(loadConfig(dir)).find((f) => f.file.endsWith('pages.yml')).content;
    assert.equal(once, managedFiles(loadConfig(dir)).find((f) => f.file.endsWith('pages.yml')).content);
    assert.equal(once, await read(root, WORKFLOW));
    const tricky = await tempDir('workflow-name');
    await scaffold({ dir: path.join(tricky, 'site'), name: 'Acme: "Fast" Co', repo: REPO, slug: 'acme' });
    assert.equal(YAML.parse(await read(tricky, WORKFLOW)).name, 'Deploy Acme: "Fast" Co website');
  });

  test('managedFiles lists the workflow, AGENTS.md, the Playwright config and the content contract', async () => {
    const { dir, root } = await site();
    const files = managedFiles(loadConfig(dir));
    assert.deepEqual(files.map((f) => path.relative(root, f.file)).sort(), ['.github/workflows/pages.yml', 'AGENTS.md', 'site/content/CONTRACT.md', 'site/playwright.config.js']);
    for (const file of files) assert.ok(file.content.length > 100 && !/@@\w+@@/.test(file.content));
  });
});
