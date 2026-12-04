// Helpers the build and the social-preview drawing share. Build time only; nothing here ships.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { KIT_ROOT } from './config.mjs';
import { escapeHtml } from './content.mjs';

export const layouts = path.join(KIT_ROOT, 'kit', 'layouts');
export const kitAssets = path.join(KIT_ROOT, 'assets');
const kitCss = path.join(KIT_ROOT, 'css');

// Accepts the root with or without a trailing slash; returns it with one. `fallback` is used when there is no value.
export function normaliseSiteUrl(value, fallback) {
  const input = (value ?? '').trim() || fallback;
  if (!input) throw new Error('SITE_URL is not set and the configuration has no url');
  let url;
  try { url = new URL(input); } catch { throw new Error(`SITE_URL is not a URL: ${input}`); }
  if (url.protocol !== 'https:' || url.search || url.hash || url.username || url.password) {
    throw new Error(`SITE_URL must be an https origin and path with no query or fragment: ${input}`);
  }
  const base = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
  return { root: url.origin + base, base };
}

export const hashed = (name, ext, content) => `assets/${name}.${createHash('sha256').update(content).digest('hex').slice(0, 10)}.${ext}`;

// Strict renderer: every {{key}} must have a value, so a typo fails the build instead of shipping.
export function render(template, values, where = 'a layout') {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    if (!(key in values)) throw new Error(`${where}: unknown template value ${match}`);
    return values[key];
  });
}

export const optional = async (file) => (existsSync(file) ? readFile(file, 'utf8') : '');

// The one stylesheet: fonts, house tokens, house CSS, then the project's own. The CSS lives in assets/, so
// the font URLs written for css/ (../assets/fonts/) become fonts/.
export async function bundleCss(siteDir) {
  const parts = await Promise.all(['alo-fonts.css', 'alo-tokens.css', 'alo.css'].map((file) => readFile(path.join(kitCss, file), 'utf8')));
  const project = await optional(path.join(siteDir, 'project.css'));
  return [...parts, project].filter(Boolean).map((part) => part.trim()).join('\n\n').replaceAll('url("../assets/fonts/', 'url("fonts/') + '\n';
}

// The landing page's own content, with the values the site's author may use in it.
export const LANDING_KEYS = ['asset', 'root', 'version', 'name', 'slug', 'tagline', 'description', 'repo'];
// The values landing.html may use ({{name}}, {{asset}}, ...). The landing page is served at the root, so asset is empty.
export const landingValues = (config, root) => ({
  asset: '', root, version: config.version, name: escapeHtml(config.name), slug: config.slug, tagline: escapeHtml(config.tagline),
  description: escapeHtml(config.description), repo: config.repo,
});


// The brand label and the stage badge, as the header and the 404 page write them.
export function brandValues(config) {
  const stageWord = config.stage === 'stable' ? '' : config.stage;
  return {
    name: escapeHtml(config.name),
    brandLabel: escapeHtml(`Ālo Labs ${config.name}${stageWord ? ` ${stageWord}` : ''}, home`),
    stageBadge: stageWord ? `<span class="badge-alpha">${stageWord[0].toUpperCase()}${stageWord.slice(1)}</span>` : '',
  };
}
