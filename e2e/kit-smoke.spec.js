import { expect, test } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from '../kit/engine/build.mjs';
import { serve } from '../kit/engine/serve.mjs';

// Interim browser checks of the site kit, on the sample site in tests/fixtures/kit: it is built for a
// project path and for a domain root, served the way Pages serves it, and opened in a real browser.
const SITE = path.resolve('tests/fixtures/kit/repo/site');
const TARGETS = [{ name: 'project path', siteUrl: 'https://alo-exp.github.io/sample/' }, { name: 'domain root', siteUrl: 'https://sample.alolabs.dev/' }];
const WIDTHS = [360, 768, 1440];
const LIGHT_BG = 'rgb(246, 245, 241)';
const DARK_BG = 'rgb(11, 12, 14)';

function watch(page, origin) {
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`));
  page.on('request', (r) => { if (!r.url().startsWith(origin) && !r.url().startsWith('data:')) problems.push(`external: ${r.url()}`); });
  return problems;
}

for (const target of TARGETS) {
  test.describe(`kit sample site, ${target.name}`, () => {
    let dir; let server; let origin;
    test.beforeAll(async () => {
      dir = mkdtempSync(path.join(os.tmpdir(), 'alo-kit-smoke-'));
      const result = await build({ siteDir: SITE, siteUrl: target.siteUrl, outDir: dir });
      server = await serve(dir, result.base);
      origin = new URL(server.url).origin;
    });
    test.afterAll(async () => { await server.close(); rmSync(dir, { recursive: true, force: true }); });

    for (const theme of ['light', 'dark']) {
      for (const [name, at] of [['landing', ''], ['docs landing', 'docs/'], ['a docs page', 'docs/pipeline/'], ['help page', 'help/install/'], ['404', 'no/such/page']]) {
        test(`${name}, ${theme}: no overflow at ${WIDTHS.join(', ')}; no errors; nothing leaves the origin`, async ({ page }) => {
          const problems = watch(page, origin);
          const response = await page.goto(server.url + at, { waitUntil: 'networkidle' });
          expect(response.status()).toBe(name === '404' ? 404 : 200);
          await page.evaluate(([key, value]) => localStorage.setItem(key, value), ['sample-theme', theme]);
          await page.reload({ waitUntil: 'networkidle' });
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
          expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(theme === 'dark' ? DARK_BG : LIGHT_BG);
          for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: 900 });
            await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
            expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `overflow at ${width}px`).toBe(0);
          }
          // The browser logs the 404 page's own status as a console error; nothing else may be logged.
          expect(name === '404' ? problems.filter((p) => !/status of 404/.test(p)) : problems).toEqual([]);
        });
      }
    }

    test('light is the default under a dark system preference', async ({ page }) => {
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.goto(server.url);
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    });

    test('the install tabs switch panels', async ({ page }) => {
      await page.goto(server.url);
      await expect(page.locator('#panel-linux')).toBeVisible();
      await page.click('#tab-macos');
      await expect(page.locator('#panel-macos')).toBeVisible();
      await expect(page.locator('#panel-linux')).toBeHidden();
      await expect(page.locator('html')).toHaveAttribute('data-sample', 'ready');
    });

    test('the page list folds and unfolds once per click on a narrow screen', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto(`${server.url}docs/pipeline/`);
      const toggle = page.locator('#doc-menu-toggle');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator('#doc-nav')).toBeVisible();
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    });

    test('search finds a page despite a typo, by keyboard, and links to the section', async ({ page }) => {
      await page.goto(`${server.url}docs/`);
      await page.keyboard.press('/');
      await expect(page.locator('#doc-search-input')).toBeFocused();
      await page.keyboard.type('pipelien');
      await expect(page.locator('#doc-search-list .doc-hit').first()).toContainText('The pipeline');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/docs\/pipeline\/$/);
    });

    test('a search with no hit offers the other section', async ({ page }) => {
      await page.goto(`${server.url}docs/`);
      await page.fill('#doc-search-input', 'zzzzqqqq');
      await expect(page.locator('#doc-search-status')).toContainText('Press Enter to search Help');
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/help\/\?q=zzzzqqqq$/);
      await expect(page.locator('#doc-search-input')).toHaveValue('zzzzqqqq');
    });

    test('the theme toggle switches and remembers under this project\'s own key', async ({ page }) => {
      await page.goto(server.url);
      await page.click('#theme-toggle');
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      expect(await page.evaluate(() => localStorage.getItem('sample-theme'))).toBe('dark');
      expect(await page.evaluate(() => localStorage.getItem('alo-theme'))).toBeNull();
    });
  });
}
