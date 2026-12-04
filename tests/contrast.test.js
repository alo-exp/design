import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { FILES, frontMatter, ratio, composite, read } from './helpers.mjs';

const ext = () => JSON.parse(read('tokens', 'extensions.json'));
const SURFACES = ['background', 'background-alt', 'surface', 'surface-alt'];

for (const [theme, file] of Object.entries(FILES)) {
  describe(`${theme} theme contrast (WCAG AA, 4.5:1)`, () => {
    const c = () => frontMatter(file).colors;
    const min = (a, b, what) => {
      const got = ratio(a, b);
      assert.ok(got >= 4.5, `${what}: ${a} on ${b} is ${got.toFixed(2)}:1`);
    };

    test('on-accent on accent-fill', () => min(c()['on-accent'], c()['accent-fill'], 'on-accent on accent-fill'));

    test('accent as text on background, background-alt and surface', () => {
      for (const s of ['background', 'background-alt', 'surface']) min(c().accent, c()[s], `accent on ${s}`);
    });

    test('text-muted and text on every surface', () => {
      for (const s of SURFACES) {
        min(c()['text-muted'], c()[s], `text-muted on ${s}`);
        min(c().text, c()[s], `text on ${s}`);
      }
    });

    test('button: on-primary on primary', () => min(c()['on-primary'], c().primary, 'on-primary on primary'));

    test('badge-alpha: accent on accent-soft over the page and the alternate background (true rgba)', () => {
      for (const s of ['background', 'background-alt']) {
        const panel = composite(ext().rgba[theme]['accent-soft'], c()[s]);
        min(c().accent, panel, `accent on accent-soft over ${s}`);
      }
    });
  });
}
