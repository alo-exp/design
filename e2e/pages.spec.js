import { expect, test } from '@playwright/test';

// Every preview card and template, in both themes, at three widths.
const PREVIEWS = ['index', 'colors', 'type', 'spacing', 'buttons', 'header', 'hero', 'cards', 'lists', 'code', 'docs'].map((n) => `previews/${n}.html`);
const TEMPLATES = ['landing', 'doc', '404'].map((n) => `templates/${n}.html`);
const PAGES = [...PREVIEWS, ...TEMPLATES];
const WIDTHS = [360, 768, 1440];
const LIGHT_BG = 'rgb(246, 245, 241)';
const DARK_BG = 'rgb(11, 12, 14)';

// Everything that should never happen: errors, failed or 4xx requests, and any request off this origin.
function watch(page) {
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`); });
  page.on('request', (r) => { if (!/^(http:\/\/127\.0\.0\.1:\d+\/|data:)/.test(r.url())) problems.push(`external: ${r.url()}`); });
  return problems;
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const bg = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const themeKey = (page) => page.evaluate(() => document.documentElement.dataset.themeKey || 'alo-theme');

for (const url of PAGES) {
  for (const theme of ['light', 'dark']) {
    test(`${url} ${theme}: no horizontal overflow at ${WIDTHS.join(', ')}; nothing leaves the origin`, async ({ page }) => {
      const problems = watch(page);
      await page.goto(url, { waitUntil: 'networkidle' });
      if (theme === 'dark') {
        const key = await themeKey(page);
        await page.evaluate((k) => localStorage.setItem(k, 'dark'), key);
        await page.reload({ waitUntil: 'networkidle' });
      }
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      expect(await bg(page)).toBe(theme === 'dark' ? DARK_BG : LIGHT_BG);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        expect(await overflow(page), `overflow at ${width}px`).toBe(0);
      }
      expect(problems).toEqual([]);
    });
  }
}

test('light is the default with no stored choice, whatever the system prefers', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const url of PAGES) {
    await page.goto(url);
    await expect(page.locator('html'), url).toHaveAttribute('data-theme', 'light');
    expect(await bg(page), url).toBe(LIGHT_BG);
  }
});

for (const url of ['previews/header.html', 'templates/landing.html', 'templates/doc.html']) {
  test(`${url}: the toggle stores and applies dark, and back`, async ({ page }) => {
    await page.goto(url);
    const key = await themeKey(page);
    await page.locator('#theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBe('dark');
    expect(await bg(page)).toBe(DARK_BG);
    await expect(page.locator('#theme-toggle')).toHaveAttribute('aria-label', 'Switch to light theme');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.locator('#theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBe('light');
  });
}

for (const url of ['previews/code.html', 'templates/landing.html', 'templates/doc.html']) {
  test(`${url}: text is Hanken Grotesk and code is Geist Mono, both from this site`, async ({ page }) => {
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"Hanken Grotesk"/);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('code, pre')).fontFamily)).toMatch(/^"Geist Mono"/);
    expect(await page.evaluate(() => document.fonts.check('16px "Hanken Grotesk"') && document.fonts.check('500 40px "Hanken Grotesk"') && document.fonts.check('14px "Geist Mono"'))).toBe(true);
    const faces = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')));
    expect(new Set(faces)).toEqual(new Set(['Hanken Grotesk', 'Geist Mono']));
    // The Ā of Ālo is drawn by Hanken Grotesk itself, not a fallback.
    const w = await page.evaluate(async () => {
      await document.fonts.load('80px "Hanken Grotesk"', 'Ā');
      const width = (family) => {
        const probe = Object.assign(document.createElement('span'), { textContent: 'ĀĀĀĀĀĀĀĀ' });
        probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font-size:80px;font-family:${family}`;
        document.body.append(probe);
        const v = probe.getBoundingClientRect().width;
        probe.remove();
        return v;
      };
      return { a: width('"Hanken Grotesk", monospace'), b: width('"Hanken Grotesk", serif') };
    });
    expect(Math.abs(w.a - w.b)).toBeLessThan(0.5);
  });
}

for (const url of ['previews/hero.html', 'templates/landing.html']) {
  test(`${url}: the hero enters once, and reduced motion leaves no running animation`, async ({ page, browser }) => {
    await page.goto(url);
    expect(await page.evaluate(() => document.getAnimations().length), 'the entrance runs without reduced motion').toBeGreaterThan(0);
    const reduced = await browser.newPage({ reducedMotion: 'reduce' });
    await reduced.goto(url);
    expect(await reduced.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
    await reduced.locator('#theme-toggle').click();
    expect(await reduced.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
    await reduced.close();
  });
}

test('the header menu opens full screen below 1281px and closes on Escape', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto('templates/landing.html');
  const toggle = page.locator('#menu-toggle');
  await expect(page.locator('#site-nav')).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#site-nav')).toBeVisible();
  const box = await page.locator('#site-nav').boundingBox();
  expect(box.width).toBe(768);
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#site-nav')).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(toggle).toBeHidden();
  await expect(page.locator('#site-nav')).toBeVisible();
});

test('the docs page list works without JavaScript, and folds behind a button with it', async ({ browser }) => {
  const plain = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 360, height: 800 } });
  await plain.goto('templates/doc.html');
  await expect(plain.locator('#doc-nav')).toBeVisible();
  await expect(plain.locator('#doc-menu-toggle')).toBeHidden();
  expect(await plain.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await plain.close();
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  await page.goto('templates/doc.html');
  await expect(page.locator('#doc-nav')).toBeHidden();
  await page.locator('#doc-menu-toggle').click();
  await expect(page.locator('#doc-menu-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#doc-nav')).toBeVisible();
  await page.close();
});

test('copy buttons copy their data-copy text', async ({ browser }) => {
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  await page.goto('previews/code.html');
  const button = page.locator('[data-copy]').first();
  const want = await button.getAttribute('data-copy');
  await button.click();
  await expect(button).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(want);
  await context.close();
});

test('templates/landing.html: the empty project diagram hook keeps its 360px at 1440', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('templates/landing.html');
  const hook = page.locator('.hero-visual');
  expect(await hook.evaluate((el) => el.childNodes.length), '.hero-visual must be truly empty').toBe(0);
  expect((await hook.boundingBox()).height).toBeGreaterThanOrEqual(360);
});

// Target sizes. Main controls a person taps as an action reach 44px; inline text links meet
// WCAG 2.2 AA 2.5.8 with at least 24px. Measured at 1440 in light.
const TARGETS = {
  'previews/buttons.html': { main: ['.btn--sm', '.copy', '.seg button'], inline: ['.pill', '.ver'] },
  'previews/code.html': { main: ['.copy', '.seg button'], inline: [] },
  'previews/docs.html': { main: ['.btn--sm', '.copy', '#doc-search-input', '.doc-nav a'], inline: ['.ver', '.doc-crumb a', '.doc-toc a'] },
  'templates/doc.html': { main: ['.btn--sm', '.copy', '.doc-nav a'], inline: ['.ver', '.doc-crumb a', '.doc-toc a'] },
};
for (const [url, { main, inline }] of Object.entries(TARGETS)) {
  test(`${url}: main controls are at least 44px high, inline links at least 24px`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(url);
    const small = [];
    for (const [sels, min] of [[main, 44], [inline, 24]]) {
      for (const sel of sels) {
        const boxes = await page.locator(sel).evaluateAll((els) => els.filter((el) => el.getClientRects().length).map((el) => el.getBoundingClientRect().height));
        expect(boxes.length, `${sel} is on the page`).toBeGreaterThan(0);
        for (const h of boxes) if (h < min - 0.01) small.push(`${sel}: ${h.toFixed(1)}px < ${min}px`);
      }
    }
    expect(small).toEqual([]);
  });
}

// The accent, read from the computed styles. The headline highlight is large display text, so it carries
// on-accent-large: near-black in light, white in dark. The selection and the small text on accent-fill keep on-accent.
const ACCENT = {
  light: { fill: 'rgb(247, 37, 133)', ink: 'rgb(26, 6, 16)', highlight: 'rgb(26, 6, 16)' },
  dark: { fill: 'rgb(247, 37, 133)', ink: 'rgb(26, 6, 16)', highlight: 'rgb(255, 255, 255)' },
};
const setTheme = async (page, theme) => {
  if (theme !== 'dark') return;
  const key = await themeKey(page);
  await page.evaluate((k) => localStorage.setItem(k, 'dark'), key);
  await page.reload({ waitUntil: 'networkidle' });
};

for (const theme of ['light', 'dark']) {
  test(`previews/hero.html ${theme}: the headline highlight is accent-fill behind on-accent-large text`, async ({ page }) => {
    await page.goto('previews/hero.html', { waitUntil: 'networkidle' });
    await setTheme(page, theme);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const hl = await page.locator('h1 .hl').evaluate((el) => {
      const s = getComputedStyle(el);
      return { background: s.backgroundColor, color: s.color };
    });
    expect(hl).toEqual({ background: ACCENT[theme].fill, color: ACCENT[theme].highlight });
  });

  test(`previews/colors.html ${theme}: the selection and the small text on accent-fill use on-accent`, async ({ page }) => {
    await page.goto('previews/colors.html', { waitUntil: 'networkidle' });
    await setTheme(page, theme);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const selection = await page.evaluate(() => {
      const s = getComputedStyle(document.querySelector('h2'), '::selection');
      return { background: s.backgroundColor, color: s.color };
    });
    expect(selection).toEqual({ background: ACCENT[theme].fill, color: ACCENT[theme].ink });
    expect(await page.locator('.lost-code').evaluate((el) => getComputedStyle(el).color)).toBe(ACCENT[theme].ink);
  });
}
