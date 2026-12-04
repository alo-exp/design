import { expect, test } from '@playwright/test';
import path from 'node:path';

// The generic tabs in assets/alo.js: any [role="tablist"] on a page, each group on its own, with
// arrow, Home and End keys. Run against a bare page, so no site is needed.
const PAGE = `<!doctype html><html lang="en"><body>
<div role="tablist" aria-label="First">
  <button type="button" role="tab" id="a1" aria-controls="pa1" aria-selected="true">One</button>
  <button type="button" role="tab" id="a2" aria-controls="pa2" aria-selected="false" tabindex="-1">Two</button>
  <button type="button" role="tab" id="a3" aria-controls="pa3" aria-selected="false" tabindex="-1">Three</button>
</div>
<div role="tabpanel" id="pa1" aria-labelledby="a1">Panel one</div>
<div role="tabpanel" id="pa2" aria-labelledby="a2" hidden>Panel two</div>
<div role="tabpanel" id="pa3" aria-labelledby="a3" hidden>Panel three</div>
<div role="tablist" aria-label="Second">
  <button type="button" role="tab" id="b1" aria-controls="pb1" aria-selected="true">Alpha</button>
  <button type="button" role="tab" id="b2" aria-controls="pb2" aria-selected="false" tabindex="-1">Beta</button>
</div>
<div role="tabpanel" id="pb1" aria-labelledby="b1">Panel alpha</div>
<div role="tabpanel" id="pb2" aria-labelledby="b2" hidden>Panel beta</div>
</body></html>`;

test.beforeEach(async ({ page }) => {
  await page.setContent(PAGE);
  await page.addScriptTag({ path: path.resolve('assets/alo.js') });
});

const state = (page, ids) => page.evaluate((list) => list.map((id) => {
  const tab = document.getElementById(id);
  return [tab.getAttribute('aria-selected'), tab.tabIndex, document.getElementById(tab.getAttribute('aria-controls')).hidden];
}), ids);

test('clicking a tab selects it, shows its panel and hides the others in its group only', async ({ page }) => {
  await page.click('#a2');
  expect(await state(page, ['a1', 'a2', 'a3'])).toEqual([['false', -1, true], ['true', 0, false], ['false', -1, true]]);
  expect(await state(page, ['b1', 'b2'])).toEqual([['true', 0, false], ['false', -1, true]]);
  await page.click('#b2');
  expect(await state(page, ['a1', 'a2', 'a3'])).toEqual([['false', -1, true], ['true', 0, false], ['false', -1, true]]);
  expect(await state(page, ['b1', 'b2'])).toEqual([['false', -1, true], ['true', 0, false]]);
});

test('arrow keys move and wrap, Home and End jump, and focus follows', async ({ page }) => {
  await page.focus('#a1');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#a2')).toBeFocused();
  expect(await state(page, ['a1', 'a2'])).toEqual([['false', -1, true], ['true', 0, false]]);
  await page.keyboard.press('End');
  await expect(page.locator('#a3')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#a1')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#a3')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(page.locator('#a1')).toBeFocused();
  expect(await state(page, ['a1', 'a2', 'a3'])).toEqual([['true', 0, false], ['false', -1, true], ['false', -1, true]]);
});

test('arrow keys stay inside their own tab list', async ({ page }) => {
  await page.focus('#b1');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#b2')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#b1')).toBeFocused();
});
