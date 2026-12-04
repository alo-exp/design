import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, existsSync, read } from './helpers.mjs';

// Self-hosted fonts: the woff2 files and their OFL texts ship in assets/fonts, and css/alo-fonts.css
// declares them with relative URLs, font-display swap and the packages' own unicode ranges.
const PKG = (name) => path.join(ROOT, 'node_modules', '@fontsource-variable', name);
const FACES = [
  { family: 'Hanken Grotesk', pkg: 'hanken-grotesk', file: 'hanken-grotesk-latin-wght-normal.woff2' },
  { family: 'Hanken Grotesk', pkg: 'hanken-grotesk', file: 'hanken-grotesk-latin-ext-wght-normal.woff2' },
  { family: 'Geist Mono', pkg: 'geist-mono', file: 'geist-mono-latin-wght-normal.woff2' },
];
const LICENCES = ['hanken-grotesk', 'geist-mono'].map((pkg) => ({ pkg, file: `LICENSE-${pkg}.txt` }));

// The unicode-range the package declares for a file.
function packageRange(pkg, file) {
  const css = readFileSync(path.join(PKG(pkg), 'wght.css'), 'utf8');
  const block = css.split('@font-face').find((b) => b.includes(`/${file}`));
  return block.match(/unicode-range:\s*([^;]+);/)[1].replace(/\s+/g, '');
}

describe('fonts', () => {
  for (const { pkg, file } of FACES) {
    test(`assets/fonts/${file} is the package's file, byte for byte`, () => {
      const ours = path.join(ROOT, 'assets', 'fonts', file);
      assert.ok(existsSync(ours), `${file} is missing`);
      assert.ok(readFileSync(ours).equals(readFileSync(path.join(PKG(pkg), 'files', file))), `${file} differs from the package`);
    });
  }

  for (const { pkg, file } of LICENCES) {
    test(`assets/fonts/${file} carries the SIL Open Font License`, () => {
      const ours = path.join(ROOT, 'assets', 'fonts', file);
      assert.ok(existsSync(ours), `${file} is missing`);
      assert.match(readFileSync(ours, 'utf8'), /SIL Open Font License/);
      assert.equal(readFileSync(ours, 'utf8'), readFileSync(path.join(PKG(pkg), 'LICENSE'), 'utf8'));
    });
  }

  test('css/alo-fonts.css declares each face with a relative URL, swap and the package unicode-range', () => {
    assert.ok(existsSync(path.join(ROOT, 'css', 'alo-fonts.css')), 'css/alo-fonts.css is missing');
    const css = read('css', 'alo-fonts.css');
    const faces = css.split('@font-face').slice(1);
    assert.equal(faces.length, FACES.length, 'one @font-face per file');
    for (const { family, pkg, file } of FACES) {
      const face = faces.find((f) => f.includes(`url("../assets/fonts/${file}")`));
      assert.ok(face, `no @font-face for ${file} at ../assets/fonts/`);
      assert.match(face, new RegExp(`font-family:\\s*"${family}"`));
      assert.match(face, /font-display:\s*swap/);
      assert.match(face, /font-weight:\s*100 900/);
      assert.match(face, /font-style:\s*normal/);
      assert.equal(face.match(/unicode-range:\s*([^;]+);/)?.[1].replace(/\s+/g, ''), packageRange(pkg, file), `${file} unicode-range`);
    }
    assert.doesNotMatch(css, /https?:|\/\/[\w.-]+\//, 'nothing from another host');
  });

  test('the font families match the --sans and --mono tokens', () => {
    const tokens = read('css', 'alo-tokens.css');
    assert.match(tokens, /--sans:"Hanken Grotesk"/);
    assert.match(tokens, /--mono:"Geist Mono"/);
  });
});
