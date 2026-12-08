import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { FILES, frontMatter, read } from './helpers.mjs';

const light = () => frontMatter(FILES.light);
const dark = () => frontMatter(FILES.dark);

const keyPaths = (obj, prefix = '') => Object.entries(obj ?? {}).flatMap(([k, v]) =>
  v && typeof v === 'object' && !Array.isArray(v) ? keyPaths(v, `${prefix}${k}.`) : [`${prefix}${k}`]).sort();

const COLOR_KEYS = ['primary', 'on-primary', 'background', 'background-alt', 'surface', 'surface-alt', 'text', 'text-muted',
  'border', 'border-faint', 'accent-fill', 'on-accent', 'on-accent-large', 'accent', 'accent-soft'];
const HEX = /^#[0-9a-f]{6}$/i;

describe('theme files', () => {
  test('both files have the identical key set', () => {
    assert.deepEqual(keyPaths(light()), keyPaths(dark()));
  });

  test('the files differ only in colour values', () => {
    const { colors: lc, ...lrest } = light();
    const { colors: dc, ...drest } = dark();
    assert.deepEqual(lrest, drest, 'everything outside `colors` must be identical');
    assert.deepEqual(Object.keys(lc).sort(), Object.keys(dc).sort());
    const same = Object.keys(lc).filter((k) => lc[k] === dc[k]);
    assert.deepEqual(same, ['accent-fill', 'on-accent', 'on-accent-large'],
      'only the house accent fill and its white ink are shared by both themes; every other colour is restated');
  });

  test('colour tokens are exactly the shipped set, all opaque 6-digit hex', () => {
    for (const [theme, fm] of [['light', light()], ['dark', dark()]]) {
      assert.deepEqual(Object.keys(fm.colors).sort(), [...COLOR_KEYS].sort(), `${theme} colour names`);
      for (const [name, value] of Object.entries(fm.colors)) assert.match(String(value), HEX, `${theme} ${name} must be #rrggbb`);
    }
  });

  test('front matter carries the metadata and non-colour groups the brief asks for', () => {
    const fm = light();
    assert.equal(fm.version, 'alpha');
    assert.equal(fm.name, 'Ālo Labs');
    assert.ok(fm.description);
    assert.deepEqual(Object.keys(fm.typography).sort(), ['body', 'display', 'headline', 'lead', 'label', 'mono', 'small', 'title'].sort());
    assert.deepEqual(Object.keys(fm.rounded).sort(), ['badge', 'full', 'md', 'sm']);
    assert.deepEqual(Object.keys(fm.spacing).sort(), ['columns', 'gap', 'gutter', 'nav', 'section', 'wrap']);
    assert.equal(fm.typography.display.fontSize, '76px');
    assert.equal(fm.typography.display.fontWeight, 500);
    assert.equal(fm.typography.display.lineHeight, 1.02);
    assert.equal(fm.typography.display.letterSpacing, '-0.04em');
    assert.equal(fm.typography.body.fontFamily, 'Hanken Grotesk');
    assert.equal(fm.typography.mono.fontFamily, 'Geist Mono');
  });

  test('markdown sections appear in spec order, each once', () => {
    const order = ['Overview', 'Colors', 'Typography', 'Layout', 'Elevation & Depth', 'Shapes', 'Components', "Do's and Don'ts"];
    for (const file of [FILES.light, FILES.dark]) {
      const heads = [...read(file.split('/').pop()).matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
      assert.deepEqual(heads, order, file);
    }
  });
});

describe('house accent: magenta #B5179E in five tokens per theme', () => {
  // accent-soft is the opaque composite of its rgba over the page background.
  const WANT = {
    light: { 'accent-fill': '#b5179e', 'on-accent': '#ffffff', 'on-accent-large': '#ffffff', accent: '#b5179e', 'accent-soft': '#f1e5eb' },
    dark: { 'accent-fill': '#b5179e', 'on-accent': '#ffffff', 'on-accent-large': '#ffffff', accent: '#cf68c0', 'accent-soft': '#210d21' },
  };
  for (const [theme, fm] of [['light', light], ['dark', dark]]) {
    test(`${theme}: the accent colours are the house accent values`, () => {
      const colors = fm().colors;
      for (const [name, value] of Object.entries(WANT[theme])) assert.equal(colors[name].toLowerCase(), value, `${theme} ${name}`);
    });
  }
  test('the translucent accent tint is the reference rgba in each theme', () => {
    const e = JSON.parse(read('tokens', 'extensions.json'));
    assert.equal(e.rgba.light['accent-soft'], 'rgba(181,23,158,.07)');
    assert.equal(e.rgba.dark['accent-soft'], 'rgba(181,23,158,.13)');
  });
});

describe('tokens/extensions.json', () => {
  const ALLOWED = ['version', 'fontStack', 'typeScale', 'breakpoints', 'ease', 'shadow', 'rgba'];
  const ext = () => JSON.parse(read('tokens', 'extensions.json'));

  test('top-level keys are on the allow-list', () => {
    const extra = Object.keys(ext()).filter((k) => !ALLOWED.includes(k));
    assert.deepEqual(extra, [], `keys not allowed in extensions.json: ${extra.join(', ')}`);
  });

  test('it holds only what DESIGN.md cannot: no plain hex colours, only clamp(), rgba(), shadows, breakpoints', () => {
    const text = read('tokens', 'extensions.json');
    assert.doesNotMatch(text, /#[0-9a-fA-F]{3,8}\b/, 'hex colours belong in DESIGN.md');
    const e = ext();
    assert.match(e.typeScale.display, /^clamp\(/);
    assert.match(e.typeScale.headline, /^clamp\(/);
    for (const theme of ['light', 'dark']) {
      assert.deepEqual(Object.keys(e.rgba[theme]).sort(), ['accent-soft', 'border', 'border-faint']);
      assert.ok(e.shadow[theme]);
    }
    assert.ok(e.ease);
    assert.ok(e.fontStack.sans && e.fontStack.mono);
    assert.ok(e.breakpoints['1100'] && e.breakpoints['640']);
  });

  test('the opaque hex in DESIGN.md is the rgba composited over the background', async () => {
    const { composite } = await import('./helpers.mjs');
    for (const [theme, fm] of [['light', light()], ['dark', dark()]]) {
      for (const name of ['border', 'border-faint', 'accent-soft']) {
        assert.equal(fm.colors[name].toLowerCase(), composite(ext().rgba[theme][name], fm.colors.background),
          `${theme} ${name} is not its rgba over background`);
      }
    }
  });
});
