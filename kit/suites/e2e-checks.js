// The shared browser checks of an Ālo Labs site (kit/suites/e2e.mjs re-exports e2eSuite from here).
// This file is .js, not .mjs, on purpose: when every test of a spec file was registered by one file
// whose extension differs from the spec's, Playwright re-points the spec at that file and, being outside
// the test directory, it is dropped ("No tests found"). A site's spec is e2e/site.spec.js.
//
// A site runs them in its own `npm run test:browser`, in a spec of three lines.
//
//   e2eSuite({ test, expect, siteDir }) -> void     (registers Playwright tests; `test` and `expect` are injected)
//
// `test` and `expect` come from the site's own @playwright/test, so there is one Playwright instance.
// The suite builds the site twice, once for a GitHub Pages project path and once for a domain root,
// serves each the way Pages does and opens the pages in Chromium: the landing page, every section's
// landing page, a page in the first section and the 404 page, each in light and dark at 360, 768 and
// 1440 pixels. It checks that nothing overflows, nothing is logged as an error, nothing leaves the
// origin and light is the default whatever the system prefers, then the behaviour the house script and
// the search client provide: theme toggle, install tabs, the folding page list and search (a typo, the
// keyboard, a heading's anchor, and the offer to search the other section). Interface frozen in plan step 1.
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { build } from '../engine/build.mjs';
import { loadConfig, repoRootOf } from '../engine/config.mjs';
import { loadContent } from '../engine/content.mjs';
import { serve } from '../engine/serve.mjs';

const WIDTHS = [360, 768, 1440];
const THEMES = ['light', 'dark'];
// The house background of each theme (--bg in css/alo-tokens.css).
const BACKGROUND = { light: 'rgb(246, 245, 241)', dark: 'rgb(11, 12, 14)' };

// A word of the text that the search can be typed with a slip: six or more plain letters.
const longWords = (text) => (String(text).toLowerCase().match(/[a-z]{6,}/g) ?? []);
// The word with two neighbouring letters swapped, inside it so the start still matches.
function slip(word) {
  for (let i = 2; i < word.length - 2; i += 1) {
    if (word[i] !== word[i + 1]) return `${word.slice(0, i)}${word[i + 1]}${word[i]}${word.slice(i + 2)}`;
  }
  return null;
}

// Everything that should never happen while a page is in use.
function watch(page, origin, { notFound = false } = {}) {
  const problems = [];
  page.on('console', (message) => {
    // The browser logs the status of the 404 page itself as an error; nothing else may be logged.
    if (message.type() === 'error' && !(notFound && /status of 404/.test(message.text()))) problems.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('requestfailed', (request) => problems.push(`failed: ${request.url()}`));
  page.on('response', (response) => {
    if (response.status() >= 400 && !(notFound && response.request().resourceType() === 'document')) problems.push(`${response.status()}: ${response.url()}`);
  });
  page.on('request', (request) => {
    if (!request.url().startsWith(origin) && !request.url().startsWith('data:')) problems.push(`external: ${request.url()}`);
  });
  return problems;
}

export function e2eSuite({ test, expect, siteDir }) {
  const config = loadConfig(siteDir);
  const [docs, help] = config.sections;
  const targets = [
    { name: 'project path', siteUrl: `https://${config.repoOwner.toLowerCase()}.github.io/${config.repoName}/` },
    { name: 'domain root', siteUrl: `https://${config.domain ?? `${config.slug}.alolabs.dev`}/` },
  ];
  const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  for (const target of targets) {
    test.describe(`${config.name} site in a browser, ${target.name}`, () => {
      let dir; let server; let origin; let sections;
      // The page a check opens, by its address on the site.
      const url = (at) => server.url + at;
      const firstSection = () => sections[0];
      const deepPage = () => firstSection().pages.find((p) => !p.landing && !p.generated);

      test.beforeAll(async () => {
        dir = await mkdtemp(path.join(os.tmpdir(), `alo-${config.slug}-e2e-`));
        const result = await build({ siteDir, siteUrl: target.siteUrl, outDir: dir });
        server = await serve(dir, result.base);
        origin = new URL(server.url).origin;
        sections = await loadContent({ contentDir: path.join(path.resolve(siteDir), 'content'), base: result.base, config, externalRoot: repoRootOf(config) });
      });
      test.afterAll(async () => {
        await server?.close();
        if (dir) await rm(dir, { recursive: true, force: true });
      });

      // Each kind of page, in each theme.
      const pages = [
        { label: 'landing', at: () => '' },
        ...config.sections.map((section) => ({ label: `${section.label} landing`, at: () => `${section.id}/` })),
        { label: `a page in ${docs.label}`, at: () => deepPage()?.url, needsPage: true },
        { label: '404 page', at: () => 'no/such/page', notFound: true },
      ];
      for (const kind of pages) {
        for (const theme of THEMES) {
          test(`${kind.label}, ${theme}: no overflow at ${WIDTHS.join(', ').replace(/, (\d+)$/, ' and $1')}; no console errors; nothing leaves the origin`, async ({ page }) => {
            const at = kind.at();
            test.skip(at === undefined, `${docs.label} has no page besides its landing page`);
            const problems = watch(page, origin, { notFound: kind.notFound });
            const response = await page.goto(url(at), { waitUntil: 'networkidle' });
            expect(response.status()).toBe(kind.notFound ? 404 : 200);
            // The stored choice is read from this project's own key before the first paint.
            await page.evaluate(([key, value]) => localStorage.setItem(key, value), [config.themeKey, theme]);
            await page.reload({ waitUntil: 'networkidle' });
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(BACKGROUND[theme]);
            await expect(page.locator('h1')).toHaveCount(1);
            for (const width of WIDTHS) {
              await page.setViewportSize({ width, height: 900 });
              await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
              expect(await overflow(page), `overflow at ${width}px`).toBe(0);
              const past = await page.evaluate(() => [...document.querySelectorAll('main *, footer *')]
                .filter((el) => el.getBoundingClientRect().right > innerWidth + 1 && !el.closest('pre, .table-scroll')).length);
              expect(past, `elements past the right edge at ${width}px`).toBe(0);
            }
            expect(problems).toEqual([]);
          });
        }
      }

      test('light is the default under a dark system preference, on the landing page and on a section landing page', async ({ page }) => {
        await page.emulateMedia({ colorScheme: 'dark' });
        for (const at of ['', firstSection().id + '/']) {
          await page.goto(url(at));
          await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
          expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(BACKGROUND.light);
        }
      });

      test('the theme toggle switches, and remembers the choice under this project\'s own key', async ({ page }) => {
        await page.goto(url(''));
        await page.click('#theme-toggle');
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
        expect(await page.evaluate((key) => localStorage.getItem(key), config.themeKey)).toBe('dark');
        expect(await page.evaluate(() => localStorage.getItem('alo-theme'))).toBeNull();
        await page.reload();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
        await page.click('#theme-toggle');
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
        expect(await page.evaluate((key) => localStorage.getItem(key), config.themeKey)).toBe('light');
      });

      test('every set of install tabs on the landing page switches its panels, by click and by arrow key', async ({ page }) => {
        await page.goto(url(''));
        const lists = page.locator('[role="tablist"]');
        const count = await lists.count();
        test.skip(count === 0, 'the landing page has no tabs');
        for (let i = 0; i < count; i += 1) {
          const tabs = lists.nth(i).locator('[role="tab"]');
          const total = await tabs.count();
          for (let n = 0; n < total; n += 1) {
            await tabs.nth(n).click();
            await expect(tabs.nth(n)).toHaveAttribute('aria-selected', 'true');
            for (let m = 0; m < total; m += 1) {
              const panel = page.locator(`#${await tabs.nth(m).getAttribute('aria-controls')}`);
              if (m === n) await expect(panel).toBeVisible(); else await expect(panel).toBeHidden();
            }
          }
          if (total > 1) {
            await tabs.nth(0).click();
            await page.keyboard.press('ArrowRight');
            await expect(tabs.nth(1)).toBeFocused();
            await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
          }
        }
      });

      test('the page list folds and unfolds once per click on a narrow screen', async ({ page }) => {
        test.skip(deepPage() === undefined, `${docs.label} has no page besides its landing page`);
        await page.setViewportSize({ width: 360, height: 800 });
        await page.goto(url(deepPage().url));
        const toggle = page.locator('#doc-menu-toggle');
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('#doc-nav')).toBeHidden();
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('#doc-nav')).toBeVisible();
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('#doc-nav')).toBeHidden();
      });

      test('search finds a page despite a typo, by keyboard: "/" focuses it, the arrow keys move and Enter opens', async ({ page }) => {
        // A page of the first section whose title holds a word no other page's title or keywords use.
        const others = (page) => firstSection().pages.filter((p) => p !== page).flatMap((p) => [p.title, ...p.keywords]).join(' ').toLowerCase();
        let chosen = null;
        for (const candidate of firstSection().pages.filter((p) => !p.landing && !p.generated)) {
          const word = longWords(candidate.title).find((w) => slip(w) && !others(candidate).includes(w));
          if (word && !chosen) chosen = { page: candidate, word, typed: slip(word) };
        }
        test.skip(!chosen, `no page in ${docs.label} has a title word to mistype`);
        await page.goto(url(`${firstSection().id}/`));
        await page.keyboard.press('/');
        await expect(page.locator('#doc-search-input')).toBeFocused();
        await page.keyboard.type(chosen.typed);
        const first = page.locator('#doc-search-list .doc-hit').first();
        await expect(first).toContainText(chosen.page.title);
        await expect(page.locator('#doc-search-input')).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('ArrowDown');
        await expect(first).toHaveAttribute('aria-selected', 'true');
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(url(chosen.page.url));
        await expect(page.locator('h1')).toHaveText(chosen.page.title);
      });

      test('a search hit for a heading links to that heading, and the page opens at it', async ({ page }) => {
        // A heading with a word that no title, keyword or other heading of its section has.
        const pagesOf = firstSection().pages.filter((p) => !p.generated);
        const elsewhere = (page, heading) => pagesOf.flatMap((p) => [p.title, ...p.keywords, ...p.headings.filter((h) => !(p === page && h === heading)).map((h) => h.text)]).join(' ').toLowerCase();
        let chosen = null;
        for (const candidate of pagesOf.filter((p) => !p.landing)) {
          for (const heading of candidate.headings.filter((h) => h.depth === 2 || h.depth === 3)) {
            const word = longWords(heading.text).find((w) => !elsewhere(candidate, heading).includes(w));
            if (word && !chosen) chosen = { page: candidate, heading, word };
          }
        }
        test.skip(!chosen, `no heading in ${docs.label} has a word of its own to search for`);
        await page.goto(url(`${firstSection().id}/`));
        await page.fill('#doc-search-input', chosen.word);
        const first = page.locator('#doc-search-list .doc-hit').first();
        await expect(first).toHaveAttribute('href', new URL(url(`${chosen.page.url}#${chosen.heading.id}`)).pathname + `#${chosen.heading.id}`);
        await expect(first.locator('.doc-hit-heading')).toContainText(chosen.heading.text);
        await first.click();
        await expect(page).toHaveURL(url(`${chosen.page.url}#${chosen.heading.id}`));
        await expect(page.locator(`#${chosen.heading.id}`)).toBeInViewport();
      });

      test('a search with no hit offers the other section, and its page opens with the query filled in', async ({ page }) => {
        await page.goto(url(`${docs.id}/`));
        await page.fill('#doc-search-input', 'zzzzqqqq');
        await expect(page.locator('#doc-search-status')).toContainText(`Press Enter to search ${help.label}`);
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(url(`${help.id}/?q=zzzzqqqq`));
        await expect(page.locator('#doc-search-input')).toHaveValue('zzzzqqqq');
        await expect(page.locator('#doc-search-status')).toContainText(`No results in ${help.label}`);
      });
    });
  }
}
