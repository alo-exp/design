// The site configuration: reads and validates site.config.yaml, fills the defaults and derives
// the values the build and the checks share. Unknown keys are rejected, every problem is listed
// at once, and there is no colour or accent setting: every Ālo Labs project uses the house tokens.
// Build time only; nothing here ships.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

export const CONFIG_FILE = 'site.config.yaml';
export const KIT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const KIT_VERSION = JSON.parse(readFileSync(path.join(KIT_ROOT, 'package.json'), 'utf8')).version;

export class ConfigError extends Error {
  constructor(errors) {
    super(`${CONFIG_FILE} has ${errors.length} ${errors.length === 1 ? 'problem' : 'problems'}:\n${errors.map((line) => `  - ${line}`).join('\n')}`);
    this.name = 'ConfigError';
    this.errors = errors;
  }
}

const STAGES = ['alpha', 'beta', 'stable'];
// Where AGENTS.md and CLAUDE.md go: the repository root (the default), or the site folder for a repository whose
// root already holds its own AGENTS.md or CLAUDE.md.
export const AGENT_BRIEF_PLACES = ['root', 'site'];
const LICENSE = /^[A-Za-z0-9][A-Za-z0-9 .+-]*$/;
// Section ids that would collide with files the build writes.
const RESERVED_IDS = ['assets', 'fonts'];
const DEFAULT_HOSTS = ['github.com', 'alolabs.dev'];
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const KEBAB = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const HOST = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
const COLOUR_WORD = /accent|colou?r|palette|theme|token|brand/i;

export const TOP_KEYS = ['kit', 'name', 'slug', 'tagline', 'description', 'stage', 'version', 'repo', 'branch', 'siteDir', 'url', 'domain',
  'agentBrief', 'license', 'nav', 'cta', 'footer', 'sections', 'externalDocs', 'og', 'allowedHosts'];
const REQUIRED = ['kit', 'name', 'slug', 'tagline', 'description', 'stage', 'version', 'repo'];

const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value) => typeof value === 'string' && value.trim() !== '';
const show = (value) => JSON.stringify(value);

// A relative path that stays inside its folder: no leading slash, no "..", no backslash or scheme.
const insidePath = (value) => typeof value === 'string' && value !== '' && !value.startsWith('/') && !/[\\:]/.test(value)
  && !value.split('/').includes('..');

function link(value, { anchor }) {
  if (!text(value) || /\s/.test(value)) return false;
  if (value.startsWith('#')) return anchor && /^#[A-Za-z][\w-]*$/.test(value);
  if (value.startsWith('https://')) { try { return new URL(value).protocol === 'https:'; } catch { return false; } }
  const [file, hash, ...rest] = value.split('#');
  return rest.length === 0 && /^[A-Za-z0-9][\w./-]*$/.test(file) && insidePath(file) && (hash === undefined || /^[\w-]+$/.test(hash));
}

// Validates the parsed YAML. Returns { config, errors }; config is meaningful only without errors.
export function validateConfig(raw, { dir }) {
  const errors = [];
  const add = (where, message) => errors.push(`${CONFIG_FILE}: ${where}${message.startsWith(' ') ? '' : ': '}${message.trimStart()}`);
  if (!isMap(raw)) { add('', 'the file must be a mapping of keys to values'); return { config: null, errors }; }
  // Unknown top-level keys are reported against the key itself.
  for (const key of Object.keys(raw)) {
    if (TOP_KEYS.includes(key)) continue;
    add(key, `unknown key ${show(key)}${COLOUR_WORD.test(key)
      ? '. Every Ālo Labs project uses the house accent and the house tokens unchanged; there is no colour setting'
      : `. Known keys: ${TOP_KEYS.join(', ')}`}`);
  }
  for (const key of REQUIRED) if (!(key in raw) || raw[key] === null) add(key, 'is required');

  const out = {};
  const str = (key, { pattern, hint, max = 400 } = {}) => {
    if (!(key in raw) || raw[key] === null) return undefined;
    const value = raw[key];
    if (!text(value)) { add(key, `must be text, got ${show(value)}`); return undefined; }
    if (value.trim().length > max) { add(key, `must be at most ${max} characters`); return undefined; }
    if (pattern && !pattern.test(value.trim())) { add(key, `${hint}, got ${show(value)}`); return undefined; }
    return value.trim();
  };

  out.kit = str('kit', { pattern: SEMVER, hint: 'must be a version such as 0.3.0' });
  out.name = str('name', { max: 60 });
  out.slug = str('slug', { pattern: KEBAB, hint: 'must be lowercase kebab-case (letters, digits and hyphens, starting with a letter)', max: 40 });
  out.tagline = str('tagline');
  out.description = str('description');
  out.stage = str('stage', { pattern: new RegExp(`^(${STAGES.join('|')})$`), hint: `must be one of ${STAGES.join(', ')}` });
  out.agentBrief = str('agentBrief', { pattern: new RegExp(`^(${AGENT_BRIEF_PLACES.join('|')})$`), hint: `must be one of ${AGENT_BRIEF_PLACES.join(', ')}` }) ?? 'root';
  out.license = str('license', { pattern: LICENSE, hint: 'must be a licence name such as MIT or BUSL 1.1 (letters, digits, spaces, dots, plus signs and hyphens)', max: 40 }) ?? 'MIT';

  // Version: a literal, or the file and key that hold it.
  if ('version' in raw && raw.version !== null) {
    const value = raw.version;
    if (typeof value === 'string' && SEMVER.test(value.trim())) out.version = value.trim();
    else if (isMap(value)) {
      const before = errors.length;
      for (const key of Object.keys(value)) if (!['file', 'key'].includes(key)) add('version', `unknown key ${show(key)}. Known keys: file, key`);
      if (!text(value.file)) add('version.file', 'is required (a JSON file, relative to the site folder)');
      else if (value.file.startsWith('/') || /[\\:]/.test(value.file)) add('version.file', `must be a relative path, got ${show(value.file)}`);
      if (!text(value.key)) add('version.key', 'is required (the key that holds the version, such as "version")');
      if (errors.length === before) {
        const file = path.resolve(dir, value.file);
        let data;
        if (!existsSync(file)) add('version', `${value.file} does not exist (looked in ${dir})`);
        else {
          try { data = JSON.parse(readFileSync(file, 'utf8')); } catch (error) { add('version', `${value.file} is not valid JSON: ${error.message.split('\n')[0]}`); }
        }
        if (data !== undefined) {
          const found = value.key.split('.').reduce((node, part) => (isMap(node) ? node[part] : undefined), data);
          if (typeof found !== 'string' || !SEMVER.test(found)) add('version', `${value.file} has no x.y.z version at "${value.key}" (found ${show(found)})`);
          else out.version = found;
        }
      }
    } else add('version', `must be a version such as 1.2.3, or { file, key } naming the JSON file and key that hold it, got ${show(value)}`);
  }

  // Repository: a GitHub repository over https.
  const repo = str('repo');
  if (repo) {
    const match = repo.match(/^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)\/?$/);
    if (!match || match[2].endsWith('.git')) add('repo', `must be https://github.com/<owner>/<name>, got ${show(repo)}`);
    else { out.repo = `https://github.com/${match[1]}/${match[2]}`; out.repoOwner = match[1]; out.repoName = match[2]; }
  }
  out.branch = str('branch', { pattern: /^[\w][\w./-]*$/, hint: 'must be a branch name', max: 100 }) ?? 'main';

  let siteDir = 'site';
  if ('siteDir' in raw && raw.siteDir !== null) {
    if (raw.siteDir === '.') siteDir = '.';
    else if (!insidePath(raw.siteDir) || raw.siteDir.endsWith('/')) add('siteDir', `must be a relative folder inside the repository, such as "site", got ${show(raw.siteDir)}`);
    else siteDir = raw.siteDir;
  }
  out.siteDir = siteDir;

  const domain = str('domain');
  if (domain) {
    if (!HOST.test(domain)) add('domain', `must be a bare host name such as docs.example.org, got ${show(domain)}`);
    else out.domain = domain;
  }
  if ('url' in raw && raw.url !== null) {
    try {
      const url = new URL(String(raw.url));
      if (url.protocol !== 'https:' || url.search || url.hash || url.username || url.password) throw new Error('shape');
      out.url = url.origin + (url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`);
    } catch { add('url', `must be an https URL with no query or fragment, got ${show(raw.url)}`); }
  }

  // Lists of links.
  const links = (key, { anchor }) => {
    if (!(key in raw) || raw[key] === null) return [];
    if (!Array.isArray(raw[key])) { add(key, 'must be a list of { label, href }'); return []; }
    return raw[key].map((item, i) => {
      const where = `${key}[${i}]`;
      if (!isMap(item)) { add(where, 'must be { label, href }'); return null; }
      for (const k of Object.keys(item)) if (!['label', 'href'].includes(k)) add(where, `unknown key ${show(k)}. Known keys: label, href`);
      if (!text(item.label)) add(`${where}.label`, item.label === undefined ? 'is required' : `must be text, got ${show(item.label)}`);
      if (!link(item.href, { anchor })) add(`${where}.href`, `must be ${anchor ? 'an in-page anchor such as #how, ' : ''}an https:// URL or a path on the site such as docs/, got ${show(item.href)}`);
      return text(item.label) && link(item.href, { anchor }) ? { label: item.label.trim(), href: item.href } : null;
    }).filter(Boolean);
  };
  out.nav = links('nav', { anchor: true });
  out.footer = links('footer', { anchor: false });
  if ('cta' in raw && raw.cta !== null) {
    if (!isMap(raw.cta)) add('cta', 'must be { label, href }');
    else {
      for (const k of Object.keys(raw.cta)) if (!['label', 'href'].includes(k)) add('cta', `unknown key ${show(k)}. Known keys: label, href`);
      if (!text(raw.cta.label)) add('cta.label', raw.cta.label === undefined ? 'is required' : `must be text, got ${show(raw.cta.label)}`);
      if (!link(raw.cta.href, { anchor: true })) add('cta.href', `must be an in-page anchor such as #install, an https:// URL or a path on the site, got ${show(raw.cta.href)}`);
      if (text(raw.cta.label) && link(raw.cta.href, { anchor: true })) out.cta = { label: raw.cta.label.trim(), href: raw.cta.href };
    }
  }
  out.cta ??= { label: `Install ${out.name ?? 'the project'}`, href: '#install' };

  // Sections.
  const name = out.name ?? 'the project';
  if ('sections' in raw && raw.sections !== null) {
    if (!Array.isArray(raw.sections)) add('sections', 'must be a list of { id, label, summary }');
    else {
      if (raw.sections.length < 2 || raw.sections.length > 4) add('sections', `must list 2 to 4 sections (each one's search offers the other), got ${raw.sections.length}`);
      const seen = new Set();
      out.sections = raw.sections.map((item, i) => {
        const where = `sections[${i}]`;
        if (!isMap(item)) { add(where, 'must be { id, label, summary }'); return null; }
        for (const k of Object.keys(item)) if (!['id', 'label', 'summary'].includes(k)) add(where, `unknown key ${show(k)}. Known keys: id, label, summary`);
        let ok = true;
        if (!text(item.id) || !KEBAB.test(item.id)) { add(`${where}.id`, `must be lowercase kebab-case, got ${show(item.id)}`); ok = false; }
        else if (RESERVED_IDS.includes(item.id)) { add(`${where}.id`, `${show(item.id)} is reserved`); ok = false; }
        else if (seen.has(item.id)) { add(where, `duplicate section id ${show(item.id)}`); ok = false; }
        else seen.add(item.id);
        for (const k of ['label', 'summary']) if (!text(item[k])) { add(`${where}.${k}`, item[k] === undefined ? 'is required' : `must be text, got ${show(item[k])}`); ok = false; }
        return ok ? { id: item.id, label: item.label.trim(), summary: item.summary.trim() } : null;
      }).filter(Boolean);
    }
  }
  out.sections ??= [
    { id: 'docs', label: 'Docs', summary: `How ${name} is built and why, for contributors and technical readers.` },
    { id: 'help', label: 'Help', summary: `How to install ${name}, use it day to day and fix what goes wrong.` },
  ];

  // External doc sources: Markdown that lives elsewhere in the repository.
  out.externalDocs = [];
  if ('externalDocs' in raw && raw.externalDocs !== null) {
    if (!Array.isArray(raw.externalDocs)) add('externalDocs', 'must be a list of external doc sources');
    else {
      const seen = new Set();
      const KEYS = ['file', 'section', 'slug', 'title', 'group', 'order', 'summary', 'keywords', 'notice'];
      raw.externalDocs.forEach((item, i) => {
        const where = `externalDocs[${i}]`;
        if (!isMap(item)) { add(where, 'must be a mapping'); return; }
        for (const k of Object.keys(item)) if (!KEYS.includes(k)) add(where, `unknown key ${show(k)}. Known keys: ${KEYS.join(', ')}`);
        const before = errors.length;
        if (!text(item.file) || !insidePath(item.file) || !item.file.endsWith('.md')) add(`${where}.file`, `must be a .md file path relative to the repository root, got ${show(item.file)}`);
        if (!text(item.section) || !out.sections.some((s) => s.id === item.section)) add(`${where}.section`, `${show(item.section)} is not one of the sections (${out.sections.map((s) => s.id).join(', ')})`);
        if (!text(item.slug) || !KEBAB.test(item.slug)) add(`${where}.slug`, `must be lowercase kebab-case, got ${show(item.slug)}`);
        for (const k of ['title', 'summary']) if (!text(item[k])) add(`${where}.${k}`, item[k] === undefined ? 'is required' : `must be text, got ${show(item[k])}`);
        if (!Number.isInteger(item.order)) add(`${where}.order`, `must be an integer, got ${show(item.order)}`);
        if (!Array.isArray(item.keywords) || item.keywords.some((k) => !text(String(k)))) add(`${where}.keywords`, `must be a list of search terms, got ${show(item.keywords)}`);
        else if (item.keywords.length < 3 || item.keywords.length > 12) add(`${where}.keywords`, `must list 3 to 12 search terms, got ${item.keywords.length}`);
        for (const k of ['group', 'notice']) if (k in item && item[k] !== null && !text(item[k])) add(`${where}.${k}`, `must be text, got ${show(item[k])}`);
        const key = `${item.section}/${item.slug}`;
        if (seen.has(key)) add(where, `duplicate external doc slug ${show(item.slug)} in section ${show(item.section)}`);
        seen.add(key);
        if (errors.length === before) {
          out.externalDocs.push({ file: item.file, section: item.section, slug: item.slug, title: item.title.trim(), group: (item.group ?? '').trim(), order: item.order,
            summary: item.summary.trim(), keywords: item.keywords.map((k) => String(k).trim()), notice: (item.notice ?? '').trim() });
        }
      });
    }
  }

  // Social preview.
  out.og = { headline: out.tagline ?? '', subline: '' };
  if ('og' in raw && raw.og !== null) {
    if (!isMap(raw.og)) add('og', 'must be { headline, subline }');
    else {
      for (const k of Object.keys(raw.og)) if (!['headline', 'subline'].includes(k)) add('og', `unknown key ${show(k)}. Known keys: headline, subline`);
      if ('headline' in raw.og) { if (!text(raw.og.headline)) add('og.headline', `must be text, got ${show(raw.og.headline)}`); else out.og.headline = raw.og.headline.trim(); }
      if ('subline' in raw.og && raw.og.subline !== null) { if (typeof raw.og.subline !== 'string') add('og.subline', `must be text, got ${show(raw.og.subline)}`); else out.og.subline = raw.og.subline.trim(); }
    }
  }

  // Hosts a page may link to.
  out.allowedHosts = [...DEFAULT_HOSTS];
  if ('allowedHosts' in raw && raw.allowedHosts !== null) {
    if (!Array.isArray(raw.allowedHosts)) add('allowedHosts', 'must be a list of host names');
    else {
      raw.allowedHosts.forEach((host, i) => { if (typeof host !== 'string' || !HOST.test(host)) add(`allowedHosts[${i}]`, `must be a bare host name such as github.com, got ${show(host)}`); });
      out.allowedHosts = raw.allowedHosts.filter((host) => typeof host === 'string' && HOST.test(host));
    }
  }

  if (errors.length > 0) return { config: null, errors };

  const repoBlob = `${out.repo}/blob/${out.branch}/`;
  const config = {
    ...out,
    url: out.url ?? (out.domain ? `https://${out.domain}/` : `https://${out.repoOwner.toLowerCase()}.github.io/${out.repoName}/`),
    themeKey: `${out.slug}-theme`,
    repoBlob,
    editRoot: `${repoBlob}${out.siteDir === '.' ? '' : `${out.siteDir}/`}content/`,
    dir,
  };
  return { config, errors };
}

// Parses and validates the text of a site.config.yaml. `dir` is the site folder: relative paths in
// the file (the version file) are read from it. Throws a ConfigError that lists every problem.
export function parseConfig(source, { dir }) {
  let raw;
  try { raw = parseYaml(source); } catch (error) { throw new ConfigError([`${CONFIG_FILE}: not valid YAML: ${error.message.split('\n')[0]}`]); }
  const { config, errors } = validateConfig(raw ?? null, { dir });
  if (errors.length > 0) throw new ConfigError(errors);
  return config;
}

// Reads <siteDir>/site.config.yaml. Throws a ConfigError when it is missing or invalid.
export function loadConfig(siteDir) {
  const dir = path.resolve(siteDir);
  const file = path.join(dir, CONFIG_FILE);
  if (!existsSync(file)) throw new ConfigError([`${CONFIG_FILE}: not found in ${dir}`]);
  return parseConfig(readFileSync(file, 'utf8'), { dir });
}

// The repository root that holds the site folder: external doc sources are read from it.
export function repoRootOf(config) {
  return config.siteDir === '.' ? config.dir : path.resolve(config.dir, ...config.siteDir.split('/').map(() => '..'));
}

// The folder that holds AGENTS.md and CLAUDE.md: the repository root, or the site folder with `agentBrief: site`.
export function briefDirOf(config) {
  return config.agentBrief === 'site' ? config.dir : repoRootOf(config);
}
