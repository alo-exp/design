// Step 4 of the site kit: the social preview. og.png belongs to the site and is committed; `alo-site og`
// draws it from the house CSS, the brand, the headline and subline, and the landing page's <!-- scene -->,
// and the build refuses a site whose og.png is missing or is not 1200x630.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { chromium } from '@playwright/test';
import { FIXTURE_REPO, chromiumEnv, listFiles } from './kit-helpers.mjs';
import { build } from '../kit/engine/build.mjs';
import { OG_HEIGHT, OG_WIDTH, generateOg, pngSize } from '../kit/engine/og.mjs';

Object.assign(process.env, { ALO_SITE_CHROMIUM: chromiumEnv().ALO_SITE_CHROMIUM });
const copySite = (change = () => {}) => {
  const repo = mkdtempSync(path.join(os.tmpdir(), 'alo-kit-og-'));
  cpSync(FIXTURE_REPO, repo, { recursive: true });
  const site = path.join(repo, 'site');
  change(site);
  return site;
};
// The pixels of a PNG, read by the browser.
async function pixels(file, points) {
  const browser = await chromium.launch(process.env.ALO_SITE_CHROMIUM ? { executablePath: process.env.ALO_SITE_CHROMIUM } : {});
  try {
    const page = await browser.newPage();
    const data = `data:image/png;base64,${readFileSync(file).toString('base64')}`;
    return await page.evaluate(async ({ data, points }) => {
      const img = new Image();
      img.src = data;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width; canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const all = ctx.getImageData(0, 0, img.width, img.height).data;
      let accent = 0;
      // the house accent fill, magenta #B5179E (181, 23, 158)
      for (let i = 0; i < all.length; i += 4) if (all[i] > 150 && all[i] < 215 && all[i + 1] < 70 && all[i + 2] > 120 && all[i + 2] < 200) accent += 1;
      return { corners: points.map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)]), accent };
    }, { data, points });
  } finally { await browser.close(); }
}

describe('pngSize', () => {
  test('reads the size from the PNG header', () => {
    const fixture = path.join(FIXTURE_REPO, 'site', 'og.png');
    assert.deepEqual(pngSize(readFileSync(fixture)), { width: 1200, height: 630 });
  });
  test('rejects anything that is not a PNG', () => {
    assert.throws(() => pngSize(Buffer.from('GIF89a......................')), /not a PNG/);
    assert.throws(() => pngSize(Buffer.alloc(4)), /not a PNG/);
  });
  test('the size is 1200 by 630', () => assert.deepEqual([OG_WIDTH, OG_HEIGHT], [1200, 630]));
});

describe('the build and og.png', () => {
  const attempt = async (site) => {
    const out = mkdtempSync(path.join(os.tmpdir(), 'alo-kit-og-out-'));
    writeFileSync(path.join(out, 'sentinel.txt'), 'keep');
    return { out, promise: build({ siteDir: site, siteUrl: 'https://x.example/', outDir: out }) };
  };

  test('a missing og.png fails the build, names the file and the command that makes it, and leaves the output alone', async () => {
    const site = copySite((s) => rmSync(path.join(s, 'og.png')));
    const { out, promise } = await attempt(site);
    await assert.rejects(promise, /og\.png.*not found.*alo-site og/s);
    assert.deepEqual(await listFiles(out), ['sentinel.txt']);
  });

  test('an og.png of another size, or one that is not a PNG, fails the build', async () => {
    const wrong = copySite((s) => {
      const bytes = readFileSync(path.join(s, 'og.png'));
      bytes.writeUInt32BE(800, 16); // the width in the IHDR chunk
      writeFileSync(path.join(s, 'og.png'), bytes);
    });
    const one = await attempt(wrong);
    await assert.rejects(one.promise, /og\.png is 800x630.*1200x630/s);
    assert.deepEqual(await listFiles(one.out), ['sentinel.txt']);
    const junk = copySite((s) => writeFileSync(path.join(s, 'og.png'), 'not a png at all, just text'));
    const two = await attempt(junk);
    await assert.rejects(two.promise, /og\.png is not a PNG/);
  });
});

describe('generateOg', () => {
  test('writes a 1200x630 PNG beside the configuration: house dark theme, the accent highlight and no blank page', async () => {
    const site = copySite((s) => rmSync(path.join(s, 'og.png')));
    const file = await generateOg({ siteDir: site });
    assert.equal(file, path.join(site, 'og.png'));
    assert.deepEqual(pngSize(readFileSync(file)), { width: 1200, height: 630 });
    const { corners, accent } = await pixels(file, [[2, 2], [1197, 627]]);
    assert.deepEqual(corners[0], [11, 12, 14], 'the house dark background');
    assert.ok(accent > 400, `the highlighted headline word carries the house accent (${accent} pixels)`);
    assert.ok(readFileSync(file).length > 20000, 'a drawn page, not a flat colour');
    // and the build accepts it
    await build({ siteDir: site, siteUrl: 'https://x.example/', outDir: mkdtempSync(path.join(os.tmpdir(), 'alo-kit-og-out-')) });
  });

  test('works without a scene in the landing page (the headline takes the whole width)', async () => {
    const site = copySite((s) => {
      const landing = readFileSync(path.join(s, 'landing.html'), 'utf8');
      writeFileSync(path.join(s, 'landing.html'), landing.replace(/<!-- scene -->[\s\S]*?<!-- \/scene -->/, ''));
    });
    const file = await generateOg({ siteDir: site, outFile: path.join(site, 'plain.png') });
    assert.deepEqual(pngSize(readFileSync(file)), { width: 1200, height: 630 });
    const sceneSite = copySite();
    const withScene = await generateOg({ siteDir: sceneSite, outFile: path.join(sceneSite, 'scene.png') });
    assert.notDeepEqual(readFileSync(file), readFileSync(withScene), 'the output differs with and without the scene');
  });

  test('a headline with no highlighted word is allowed; two are not', async () => {
    const plain = copySite((s) => writeFileSync(path.join(s, 'site.config.yaml'), readFileSync(path.join(s, 'site.config.yaml'), 'utf8').replace('Sample, *fast* and small', 'Sample, fast and small')));
    assert.deepEqual(pngSize(readFileSync(await generateOg({ siteDir: plain, outFile: path.join(plain, 'a.png') }))), { width: 1200, height: 630 });
    const two = copySite((s) => writeFileSync(path.join(s, 'site.config.yaml'), readFileSync(path.join(s, 'site.config.yaml'), 'utf8').replace('Sample, *fast* and small', '"*Sample*, *fast* and small"')));
    await assert.rejects(generateOg({ siteDir: two }), /one highlighted word|exactly one/i);
  });

  test('the browser path is configurable: ALO_SITE_CHROMIUM, with a message that names it when the browser will not start', async () => {
    const site = copySite();
    const before = process.env.ALO_SITE_CHROMIUM;
    try {
      process.env.ALO_SITE_CHROMIUM = '/nonexistent/chromium';
      await assert.rejects(generateOg({ siteDir: site, outFile: path.join(site, 'x.png') }), /ALO_SITE_CHROMIUM/);
    } finally { process.env.ALO_SITE_CHROMIUM = before; }
  });
});
