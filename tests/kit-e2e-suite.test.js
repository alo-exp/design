// Step 6 of the site kit: the shared browser suite. These checks cover what it registers, without a
// browser: which pages, themes and widths it opens and which behaviours it tests, for both
// deployment shapes. The tests themselves run in e2e/kit.spec.js, on the scaffolded template.
import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, test } from 'node:test';
import { e2eSuite } from '../kit/suites/e2e.mjs';
import { scaffold } from '../kit/engine/scaffold.mjs';
import { FIXTURE_SITE, tempDir } from './kit-helpers.mjs';

// A stand-in for Playwright's `test`: it records the titles, with the describe blocks they sit in.
function recorder() {
  const titles = []; const hooks = []; const stack = [];
  const test = (title) => { titles.push([...stack, title].join(' > ')); };
  test.describe = (title, fn) => { stack.push(title); fn(); stack.pop(); };
  test.beforeAll = (fn) => hooks.push(['beforeAll', fn]);
  test.afterAll = (fn) => hooks.push(['afterAll', fn]);
  test.skip = () => {};
  return { test, titles, hooks };
}
const register = (siteDir) => {
  const { test: fake, titles, hooks } = recorder();
  e2eSuite({ test: fake, expect: () => {}, siteDir });
  return { titles, hooks };
};

describe('e2eSuite registers the browser checks', () => {
  const { titles, hooks } = register(FIXTURE_SITE);
  const forTarget = (name) => titles.filter((t) => t.includes(`, ${name} > `) || t.includes(`, ${name}`));

  test('two deployment shapes, each with its own build and server, started once and closed again', () => {
    assert.deepEqual([...new Set(titles.map((t) => t.split(' > ')[0]))], ['Sample site in a browser, project path', 'Sample site in a browser, domain root']);
    assert.equal(hooks.filter(([kind]) => kind === 'beforeAll').length, 2);
    assert.equal(hooks.filter(([kind]) => kind === 'afterAll').length, 2);
  });

  for (const shape of ['project path', 'domain root']) {
    test(`${shape}: landing, Docs, Help and 404, each in light and dark`, () => {
      const own = forTarget(shape);
      for (const page of ['landing', 'Docs landing', 'Help landing', 'a page in Docs', '404 page']) {
        for (const theme of ['light', 'dark']) {
          assert.ok(own.some((t) => t.includes(`> ${page}, ${theme}: `)), `${shape}: no check for ${page} in ${theme}`);
        }
      }
    });

    test(`${shape}: widths, errors and origin are named in the page checks`, () => {
      const own = forTarget(shape).filter((t) => /landing, light: /.test(t));
      assert.ok(own.some((t) => /360, 768 and 1440/.test(t) && /no overflow/.test(t) && /no console errors/.test(t) && /nothing leaves the origin/.test(t)), own.join('\n'));
    });

    test(`${shape}: light default, theme key, tabs, folding menu, and the three search behaviours`, () => {
      const own = forTarget(shape).join('\n');
      for (const needle of [/light is the default under a dark system preference/, /theme toggle .* own key/, /tabs/i, /page list folds/, /typo/, /keyboard/, /heading/, /other section/]) {
        assert.match(own, needle);
      }
    });
  }

  test('a site without a configuration is refused when the suite is registered, not when it runs', async () => {
    const empty = await tempDir('e2e-suite');
    assert.throws(() => register(empty), /site\.config\.yaml/);
  });

  test('the sections named in the configuration are the ones opened', async () => {
    const root = await tempDir('e2e-suite-sections');
    const dir = path.join(root, 'site');
    await scaffold({ dir, name: 'Sample', repo: 'https://github.com/alo-exp/sample' });
    const { titles: own } = register(dir);
    assert.ok(own.some((t) => /Docs landing, light/.test(t)) && own.some((t) => /Help landing, dark/.test(t)));
  });
});
