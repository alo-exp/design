import { expect, test } from '@playwright/test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from '../kit/engine/build.mjs';
import { serve } from '../kit/engine/serve.mjs';
import { scaffold } from '../kit/engine/scaffold.mjs';
import { e2eSuite } from '../kit/suites/e2e.mjs';

// The shared browser suite (kit/suites/e2e.mjs) on a freshly scaffolded site: the very template
// `alo-site create` writes, built for a project path and for a domain root, served the way Pages
// serves it and opened in Chromium. A site's own e2e/site.spec.js makes the same call.
const root = mkdtempSync(path.join(os.tmpdir(), 'alo-kit-e2e-'));
process.on('exit', () => rmSync(root, { recursive: true, force: true }));
const { dir } = await scaffold({ dir: path.join(root, 'site'), name: 'Sample', repo: 'https://github.com/alo-exp/sample' });
// A project script, which the suite then also meets on the landing page: it must not break any check.
writeFileSync(path.join(dir, 'project.js'), "document.documentElement.dataset.projectScript = 'ready';\n");

e2eSuite({ test, expect, siteDir: dir });

test.describe('project.js', () => {
  let out; let server;
  test.beforeAll(async () => {
    out = mkdtempSync(path.join(os.tmpdir(), 'alo-kit-e2e-out-'));
    const result = await build({ siteDir: dir, siteUrl: 'https://alo-exp.github.io/sample/', outDir: out });
    server = await serve(out, result.base);
  });
  test.afterAll(async () => { await server?.close(); rmSync(out, { recursive: true, force: true }); });

  test('runs on the landing page, and only there', async ({ page }) => {
    await page.goto(server.url);
    await expect(page.locator('html')).toHaveAttribute('data-project-script', 'ready');
    await page.goto(`${server.url}docs/`);
    await expect(page.locator('html')).not.toHaveAttribute('data-project-script', /.*/);
  });
});
