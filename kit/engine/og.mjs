// The social preview: og.png, 1200x630, drawn from the site's own house CSS, the brand, the headline
// and subline in site.config.yaml and, when landing.html has one, the hero scene between
// <!-- scene --> and <!-- /scene -->. The PNG belongs to the site, and is committed so builds stay offline;
// the build refuses a site whose og.png is missing or is not 1200x630. Drawing it needs Chromium: set
// ALO_SITE_CHROMIUM to the browser's path when Playwright's own is not installed.
import { existsSync, readFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { loadConfig } from './config.mjs';
import { escapeHtml } from './content.mjs';
import { brandValues, bundleCss, kitAssets, landingValues, layouts, render } from './shared.mjs';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

// The size of a PNG, read from its header.
export function pngSize(bytes) {
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(SIGNATURE) || bytes.toString('latin1', 12, 16) !== 'IHDR') throw new Error('not a PNG file');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

// Throws unless the file is a 1200x630 PNG. The messages name the command that makes it.
export function assertOgFile(file) {
  const where = path.dirname(file);
  if (!existsSync(file)) throw new Error(`og.png: not found in ${where}. Make it with: npx alo-site og`);
  let size;
  try { size = pngSize(readFileSync(file)); } catch { throw new Error(`og.png is not a PNG file (${file}). Remake it with: npx alo-site og`); }
  if (size.width !== OG_WIDTH || size.height !== OG_HEIGHT) {
    throw new Error(`og.png is ${size.width}x${size.height}; it must be ${OG_WIDTH}x${OG_HEIGHT}. Remake it with: npx alo-site og`);
  }
}

// "Fast *and* small": the word between asterisks gets the house highlight. At most one.
function headlineHtml(headline) {
  const marked = [...headline.matchAll(/\*([^*]+)\*/g)];
  if (marked.length > 1) throw new Error(`og.headline in site.config.yaml may highlight exactly one word with *word*, found ${marked.length}`);
  return escapeHtml(headline).replace(/\*([^*]+)\*/, '<span class="hl">$1</span>');
}

export async function ogPage(siteDir) {
  const config = loadConfig(siteDir);
  const css = await bundleCss(siteDir);
  const partial = await readFile(path.join(layouts, 'partials', 'header.html'), 'utf8');
  const brand = render(partial.match(/<a class="brand"[\s\S]*?<\/a>/)[0], { ...brandValues(config), brand: '#' }, 'partials/header.html');
  const landing = await readFile(path.join(siteDir, 'landing.html'), 'utf8').catch(() => '');
  const sceneSource = landing.match(/<!-- scene -->([\s\S]*?)<!-- \/scene -->/)?.[1];
  const scene = sceneSource ? render(sceneSource, landingValues(config, config.url), 'landing.html') : '';
  const subline = config.og.subline ? `<p>${escapeHtml(config.og.subline)}</p>` : '';
  const plain = scene === '';
  return `<!doctype html><html lang="en" data-theme="dark"><meta charset="utf-8"><style>${css}
html, body { width: ${OG_WIDTH}px; height: ${OG_HEIGHT}px; overflow: hidden; }
.og { position: relative; display: grid; grid-template-columns: ${plain ? '1fr' : '500px 1fr'}; gap: 48px; align-items: center; height: ${OG_HEIGHT}px; padding: 0 ${plain ? 96 : 64}px; }
.og::before { content: ""; position: absolute; inset: 0; background-image: radial-gradient(var(--line) 1px, transparent 1px); background-size: 24px 24px;
  -webkit-mask-image: radial-gradient(60% 70% at 78% 45%, #000 0%, transparent 75%); mask-image: radial-gradient(60% 70% at 78% 45%, #000 0%, transparent 75%); opacity: .7; }
.og > * { position: relative; }
.og .brand { font-size: 24px; gap: 12px; margin-bottom: 40px; }
.og .brand .mark { width: 30px; height: 30px; }
.og h1 { font-size: ${plain ? 84 : 60}px; max-width: none; }
.og h1 .hl { display: inline-block; line-height: 1; background: var(--accent-fill); color: var(--on-accent-large); padding: .02em .12em .08em; margin: 0 -.04em; border-radius: .08em; }
.og p { margin-top: 30px; font-size: 25px; line-height: 1.4; color: var(--muted); max-width: ${plain ? 28 : 19}em; }
.og .hero-visual { grid-column: auto; }
</style>
<div class="og"><div>${brand}<h1>${headlineHtml(config.og.headline)}</h1>${subline}</div>${scene}</div></html>`;
}

// Draws the preview into outFile (default <siteDir>/og.png) and returns its path.
export async function generateOg({ siteDir, outFile }) {
  const dir = path.resolve(siteDir);
  const html = await ogPage(dir);
  let chromium;
  try { ({ chromium } = await import('@playwright/test')); } catch {
    throw new Error('@playwright/test is not installed; add it to devDependencies to draw og.png');
  }
  let browser;
  try {
    browser = await chromium.launch(process.env.ALO_SITE_CHROMIUM ? { executablePath: process.env.ALO_SITE_CHROMIUM } : {});
  } catch (error) {
    throw new Error(`Could not start Chromium to draw og.png: ${error.message.split('\n')[0]}. Set ALO_SITE_CHROMIUM to the path of a Chromium executable, or install one with: npx playwright install chromium`);
  }
  try {
    const page = await browser.newPage({ viewport: { width: OG_WIDTH, height: OG_HEIGHT }, colorScheme: 'dark', reducedMotion: 'reduce' });
    // Served from a made-up origin so the stylesheet's relative font URLs resolve to the kit's fonts.
    await page.route('http://og.invalid/**', async (route) => {
      const font = new URL(route.request().url()).pathname.match(/^\/fonts\/([\w-]+\.woff2)$/);
      if (!font) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
      return route.fulfill({ contentType: 'font/woff2', body: await readFile(path.join(kitAssets, 'fonts', font[1])) });
    });
    await page.goto('http://og.invalid/');
    await page.evaluate(() => document.fonts.ready);
    // A face the page does not use stays unloaded (Geist Mono without code on the page); one that failed is a fault.
    const faces = await page.evaluate(() => [...document.fonts].map((face) => face.status));
    if (faces.includes('error') || !faces.includes('loaded')) throw new Error(`the house fonts did not load while drawing og.png (${faces.join(', ')})`);
    const file = path.resolve(outFile ?? path.join(dir, 'og.png'));
    await writeFile(file, await page.screenshot());
    return file;
  } finally { await browser.close(); }
}
