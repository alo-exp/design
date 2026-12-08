// alo-site create and alo-site upgrade, and the rendering of the files the kit manages.
//
//   scaffold({ dir, name, repo, slug, tagline, description, domain, siteDir, agentBrief }) -> Promise<{ dir, root, files, config }>
//   managedFiles(config) -> [{ file, label, content }]   the files `alo-site doctor` holds to the kit's rendering
//   create({ args, cwd }) / upgrade({ args, cwd }) -> Promise<exit code>
//
// The scaffold source is kit/template/: a minimal sample site. Its files hold @@key@@ where the answers
// go (the build's own {{key}} values in landing.html are left alone). Four files are managed: the
// Playwright config, content/CONTRACT.md, the Pages workflow and AGENTS.md (the agent brief: kit/AGENT-PROMPT.md
// under a notice). The workflow belongs at the repository root, and so does AGENTS.md unless the site says
// `agentBrief: site`, which keeps it in the site folder. CLAUDE.md is written beside AGENTS.md once, imports it,
// and is the team's file after that. Nothing here runs git, creates a repository,
// enables Pages or runs npm: the host does those.
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { parse as parseYaml } from 'yaml';
import { AGENT_BRIEF_PLACES, CONFIG_FILE, ConfigError, KIT_ROOT, KIT_VERSION, briefDirOf, loadConfig, parseConfig, repoRootOf } from './config.mjs';

export const TEMPLATE_DIR = path.join(KIT_ROOT, 'kit', 'template');
export const WORKFLOW_PATH = '.github/workflows/pages.yml';
// The agent brief, in the folder briefDirOf() names: the repository root by default. CLAUDE.md, beside it, imports it for Claude Code.
export const AGENTS_PATH = 'AGENTS.md';
export const CLAUDE_PATH = 'CLAUDE.md';
const PROMPT_FILE = path.join(KIT_ROOT, 'kit', 'AGENT-PROMPT.md');
const CLAUDE_TEMPLATE = path.join(TEMPLATE_DIR, 'root', 'CLAUDE.md');
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
// Template files that are written under another name, and the ones that are not copied from the template folder.
// workflow/ and root/ are written at the repository root by scaffold(), not into the site.
const RENAMED = { gitignore: '.gitignore' };
const SKIPPED = new Set(['workflow', 'root']);

// Replaces @@key@@. A line that holds only a placeholder is replaced by the lines of the value, or removed when the value is empty.
export function fill(template, values, where = 'a template file') {
  const value = (key) => {
    if (!(key in values)) throw new Error(`${where}: unknown template value @@${key}@@`);
    return String(values[key]);
  };
  return template.split('\n').flatMap((line) => {
    const whole = line.match(/^@@(\w+)@@$/);
    if (whole) { const text = value(whole[1]); return text === '' ? [] : text.split('\n'); }
    return [line.replace(/@@(\w+)@@/g, (match, key) => value(key))];
  }).join('\n');
}

const json = (text) => JSON.stringify(text);
const posix = (...parts) => path.posix.join(...parts);
const listOf = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

// ----- The managed files -----

// Where the version comes from, as a path relative to the repository root, when it is read from a file.
function versionFileOf(config) {
  try {
    const raw = parseYaml(readFileSync(path.join(config.dir, CONFIG_FILE), 'utf8'));
    if (typeof raw?.version?.file !== 'string') return null;
    const relative = path.relative(repoRootOf(config), path.resolve(config.dir, raw.version.file));
    return relative === '' || relative.startsWith('..') ? null : relative.split(path.sep).join('/');
  } catch { return null; }
}

function workflowValues(config) {
  const site = config.siteDir;
  const prefix = site === '.' ? '' : `${site}/`;
  const watched = site === '.' ? ['**'] : [`${site}/**`];
  if (site !== '.') {
    for (const doc of config.externalDocs) {
      const dir = path.posix.dirname(doc.file);
      watched.push(dir === '.' ? doc.file : `${dir}/**`);
    }
    const version = versionFileOf(config);
    if (version) watched.push(version);
    // A brief in the site folder is already watched through it.
    if (config.agentBrief !== 'site') watched.push(AGENTS_PATH);
    watched.push(WORKFLOW_PATH);
  }
  return {
    workflowName: json(`Deploy ${config.name} website`),
    branch: config.branch,
    paths: [...new Set(watched)].map((p) => `      - '${p}'`).join('\n'),
    defaults: site === '.' ? '' : `    defaults:\n      run:\n        working-directory: ${site}`,
    lockfile: `${prefix}package-lock.json`,
    screenshots: `${prefix}test-results/**/test-failed-*.png`,
    dist: `${prefix}dist`,
  };
}

function contractValues(config) {
  const layout = config.sections.map((s) => `- \`content/${s.id}/**/*.md\` becomes \`/${s.id}/<path>/\` (${s.label}: ${s.summary})`).join('\n');
  const external = config.externalDocs.length === 0
    ? 'None are configured. A document that lives elsewhere in the repository can be listed under `externalDocs` in `site.config.yaml`: the build then reads it at build time, so a revision there is published by the next deployment, and it is not copied into `content/`.'
    : `${config.externalDocs.length === 1 ? 'One page is not a file in this folder' : `${config.externalDocs.length} pages are not files in this folder`}. The build reads ${config.externalDocs.length === 1 ? 'it' : 'them'} from the repository at build time, so a revision there is published by the next deployment; do not copy ${config.externalDocs.length === 1 ? 'it' : 'them'} here. The list is \`externalDocs\` in \`site.config.yaml\`:

| Source | Page | Link to it as |
| --- | --- | --- |
${config.externalDocs.map((d) => `| \`${d.file}\` | \`/${d.section}/${d.slug}/\` | \`${d.section}/${d.slug}.md\`, written relative to the linking page |`).join('\n')}

These files have no frontmatter and are not held to the rules above. The title, summary, order, group, keywords and the note (if any) come from the list. The file's first h1 is dropped (a later h1 becomes an h2), an image becomes a link to the file on GitHub, and a relative link is read from the file's place in the repository: to another listed source it becomes the site page, to any other file its address on GitHub. The build still fails on a link to a missing file or heading, or a link that is not \`https://\`. Do not add a content file at the same path as a listed page.`;
  return { sectionNames: listOf(config.sections.map((s) => s.label)), layout, repoBlob: config.repoBlob, external };
}

// The notice above the prompt in AGENTS.md: where the site is, what create wrote beside this file, and where the
// plugin is. The prompt names paths from the plugin root; in a site that root is node_modules/alo-design, and the
// npm package does not hold the design files (DESIGN.md, DESIGN.dark.md, previews/), so they are read on GitHub.
function agentsNote(config) {
  const where = config.siteDir === '.'
    ? 'This repository is the site: the folder that holds `site.config.yaml` is the repository root. Run the commands of this file there.'
    : `The site is in \`${config.siteDir}/\`, the folder that holds \`site.config.yaml\`. Run the commands of this file there.`;
  const beside = config.agentBrief === 'site' && config.siteDir !== '.'
    ? 'This file and `CLAUDE.md`, which imports it for Claude Code, are in the site folder (the site says `agentBrief: site`, so the repository keeps its own `AGENTS.md` and `CLAUDE.md` at the root); `.github/workflows/pages.yml`, the Pages deploy, is at the repository root.'
    : '`alo-site create` also wrote `CLAUDE.md`, which imports this file for Claude Code, and `.github/workflows/pages.yml`, the Pages deploy, both at the repository root.';
  return [
    '## About this copy',
    '',
    `${where} \`alo-site create\` has already run, so skip its command in "Create the site"; the steps after it still apply. Do not run it again: it refuses a folder that is not empty.`,
    '',
    `${beside} The kit manages this file and the workflow. \`CLAUDE.md\` is yours: add your notes below its \`@AGENTS.md\` line.`,
    '',
    `In this file \`\${CLAUDE_PLUGIN_ROOT}\` means \`node_modules/alo-design\`, once \`npm install\` has run in the site folder. The npm package holds the kit, the layouts, the house CSS and fonts, and the sample site, but not \`DESIGN.md\`, \`DESIGN.dark.md\` or \`previews/\`. Read those on GitHub, at https://github.com/alo-exp/design, at the tag v${KIT_VERSION}.`,
  ].join('\n');
}

// AGENTS.md: the kit's prompt under the managed notice and the note about this copy.
function agentsFile(config) {
  const prompt = readFileSync(PROMPT_FILE, 'utf8').replace(/\n+$/, '');
  const template = readFileSync(path.join(TEMPLATE_DIR, 'root', 'AGENTS.md'), 'utf8');
  return fill(template, { kit: KIT_VERSION, site: agentsNote(config), prompt }, 'root/AGENTS.md');
}

// The files the kit owns in a site, as the installed kit renders them for this configuration. Each carries the hint
// that `alo-site doctor` gives for drift: where the owner's change belongs.
export function managedFiles(config) {
  const root = repoRootOf(config);
  const rel = (file) => path.relative(root, file).split(path.sep).join('/');
  const read = (...parts) => readFileSync(path.join(TEMPLATE_DIR, ...parts), 'utf8');
  const siteHint = 'put your change in site.config.yaml';
  const entries = [
    { file: path.join(root, WORKFLOW_PATH), content: fill(read('workflow', 'pages.yml'), workflowValues(config), 'workflow/pages.yml'), hint: siteHint },
    { file: path.join(config.dir, 'playwright.config.js'), content: read('playwright.config.js'), hint: siteHint },
    { file: path.join(config.dir, 'content', 'CONTRACT.md'), content: fill(read('content', 'CONTRACT.md'), contractValues(config), 'content/CONTRACT.md'), hint: siteHint },
    { file: path.join(briefDirOf(config), AGENTS_PATH), content: agentsFile(config), hint: 'keep your own notes for coding agents in CLAUDE.md' },
  ];
  return entries.map(({ file, content, hint }) => ({ file, label: rel(file), content, hint }));
}

// ----- create -----

const slugOf = (name) => name.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

async function templateFiles(prefix = '') {
  const out = [];
  for (const entry of await readdir(path.join(TEMPLATE_DIR, prefix), { withFileTypes: true })) {
    const rel = path.posix.join(prefix, entry.name);
    if (SKIPPED.has(rel)) continue;
    if (entry.isDirectory()) out.push(...(await templateFiles(rel)));
    else out.push(rel);
  }
  return out.sort();
}

export async function scaffold({ dir, name, repo, slug, tagline, description, domain, siteDir, agentBrief } = {}) {
  if (!dir) throw new Error('the folder to create the site in is required');
  const target = path.resolve(dir);
  const site = siteDir ?? (path.basename(target) === 'site' ? 'site' : '.');
  const segments = site === '.' ? [] : site.split('/');
  const tail = target.split(path.sep).slice(-segments.length || undefined);
  if (segments.length > 0 && tail.join('/') !== site) {
    throw new Error(`The site folder ${target} must end in "${site}" (--site-dir is the folder's path from the repository root; use --site-dir . when it is the repository root)`);
  }
  const root = segments.length === 0 ? target : path.resolve(target, ...segments.map(() => '..'));

  const answers = {
    name: json(name ?? ''), nameText: json(name ?? '').slice(1, -1), slug: json(slug ?? slugOf(name ?? '')), repo: json(repo ?? ''),
    tagline: json(tagline ?? 'A new Ālo Labs project'),
    description: json(description ?? `${name ?? 'This project'} is an Ālo Labs project. Replace this sentence with what it does and who it is for.`),
    siteDir: json(site), kit: KIT_VERSION,
    domain: domain ? `domain: ${json(domain)}` : '# domain: your-site.example.org   # optional: serve the site from your own domain (writes CNAME)',
    // Root is the default, so only another place is written; the configuration check rejects an unknown one.
    agentBrief: agentBrief === undefined || agentBrief === 'root' ? '' : `agentBrief: ${AGENT_BRIEF_PLACES.includes(agentBrief) ? agentBrief : json(agentBrief)}`,
  };
  const source = fill(await readFile(path.join(TEMPLATE_DIR, CONFIG_FILE), 'utf8'), answers, CONFIG_FILE);
  const config = parseConfig(source, { dir: target }); // throws one ConfigError that lists every problem

  const common = { ...answers, name: config.name, slug: config.slug, repo: config.repo, siteDir: config.siteDir };
  const managed = new Map(managedFiles(config).map((m) => [m.file, m.content]));
  const writes = [];
  for (const rel of await templateFiles()) {
    const file = path.join(target, ...(RENAMED[rel] ?? rel).split('/'));
    if (rel === CONFIG_FILE) writes.push([file, source]);
    else if (managed.has(file)) writes.push([file, managed.get(file)]);
    else if (rel.endsWith('.png')) writes.push([file, await readFile(path.join(TEMPLATE_DIR, ...rel.split('/')))]);
    else writes.push([file, fill(await readFile(path.join(TEMPLATE_DIR, ...rel.split('/')), 'utf8'), common, rel)]);
  }
  // The files outside the site's own tree: the Pages workflow at the repository root, and the agent brief and the
  // file that imports it, in the brief's folder (the repository root unless the site keeps them itself).
  const brief = briefDirOf(config);
  const rootFiles = [path.join(root, WORKFLOW_PATH), path.join(brief, AGENTS_PATH), path.join(brief, CLAUDE_PATH)];
  const [workflow, agents, claude] = rootFiles;
  writes.push([workflow, managed.get(workflow)], [agents, managed.get(agents)], [claude, await readFile(CLAUDE_TEMPLATE, 'utf8')]);

  // Refuse before anything is written.
  if (existsSync(target) && (await readdir(target)).length > 0) throw new Error(`${target} is not empty; create writes a new site and never touches existing files`);
  for (const file of rootFiles) {
    if (existsSync(file)) throw new Error(`${file} already exists; this site would replace it. Move it away, or choose another folder`);
  }
  for (const [file, content] of writes) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  }
  return { dir: target, root, brief, files: writes.map(([file]) => path.relative(root, file).split(path.sep).join('/')).sort(), config };
}

const CREATE_USAGE = `Usage: alo-site create <dir> --name <name> --repo <https://github.com/owner/name> [options]

  <dir>                  The site folder; it must not exist or be empty
  --name <name>          The project's name, as it is written on the site (required)
  --repo <url>           The GitHub repository, https://github.com/<owner>/<name> (required)
  --slug <slug>          Lowercase kebab-case; the theme key is <slug>-theme (default: from the name)
  --tagline <text>       One line under the name
  --description <text>   One or two sentences for search results and link previews
  --domain <host>        A custom domain, such as docs.example.org (writes CNAME)
  --site-dir <path>      The site folder's path from the repository root (default: site when <dir> is
                         called site, otherwise . : <dir> is the repository root)
  --agent-brief <where>  Where AGENTS.md and CLAUDE.md go: root (the default) or site, the site folder,
                         for a repository whose root already has its own AGENTS.md or CLAUDE.md
`;

export async function create({ args, cwd = process.cwd() } = {}) {
  const usage = (message) => { console.error(`${message ? `alo-site create: ${message}\n\n` : ''}${CREATE_USAGE}`); return 2; };
  let parsed;
  try {
    parsed = parseArgs({
      args, strict: true, allowPositionals: true,
      options: { name: { type: 'string' }, repo: { type: 'string' }, slug: { type: 'string' }, tagline: { type: 'string' }, description: { type: 'string' }, domain: { type: 'string' }, 'site-dir': { type: 'string' }, 'agent-brief': { type: 'string' }, help: { type: 'boolean' } },
    });
  } catch (error) { return usage(error.message); }
  const { values, positionals } = parsed;
  if (values.help) { console.log(CREATE_USAGE); return 0; }
  if (positionals.length !== 1) return usage('give the folder to create the site in');
  if (!values.name) return usage('--name is required');
  if (!values.repo) return usage('--repo is required');
  if (values['agent-brief'] !== undefined && !AGENT_BRIEF_PLACES.includes(values['agent-brief'])) return usage(`--agent-brief must be ${AGENT_BRIEF_PLACES.join(' or ')}`);
  try {
    const result = await scaffold({ dir: path.resolve(cwd, positionals[0]), name: values.name, repo: values.repo, slug: values.slug, tagline: values.tagline,
      description: values.description, domain: values.domain, siteDir: values['site-dir'], agentBrief: values['agent-brief'] });
    const here = (file) => path.relative(cwd, file) || '.';
    console.log(`Created the ${result.config.name} site in ${here(result.dir)}
  Pages workflow: ${here(path.join(result.root, WORKFLOW_PATH))}
  Agent brief:    ${here(path.join(result.brief, AGENTS_PATH))}, imported by ${here(path.join(result.brief, CLAUDE_PATH))}
  Kit version:    ${KIT_VERSION} (alo-design is pinned to v${KIT_VERSION} in package.json)

Next:
  1. cd ${here(result.dir)} && npm install       (fetches alo-design v${KIT_VERSION} from GitHub, so that tag must exist)
  2. Edit site.config.yaml, landing.html and content/; run npm run og to draw og.png from your name and headline
  3. npm test && npm run build && npm run test:browser
  4. Commit, push, and in the repository's Settings > Pages choose "GitHub Actions" as the source`);
    return 0;
  } catch (error) {
    console.error(`create failed: ${error.message}`);
    return 1;
  }
}

// ----- upgrade -----

const UPGRADE_USAGE = 'Usage: alo-site upgrade <version> [--site <dir>]\n\n  <version>     The kit version to move to, such as 0.3.1 or v0.3.1\n  --site <dir>  The site folder (default: the working directory)\n';

export async function upgrade({ args, cwd = process.cwd() } = {}) {
  let parsed;
  try { parsed = parseArgs({ args, strict: true, allowPositionals: true, options: { site: { type: 'string' }, help: { type: 'boolean' } } }); } catch (error) {
    console.error(`alo-site upgrade: ${error.message}\n\n${UPGRADE_USAGE}`);
    return 2;
  }
  if (parsed.values.help) { console.log(UPGRADE_USAGE); return 0; }
  if (parsed.positionals.length !== 1) { console.error(`alo-site upgrade: give the version to move to\n\n${UPGRADE_USAGE}`); return 2; }
  try {
    const version = parsed.positionals[0].replace(/^v/, '');
    if (!SEMVER.test(version)) throw new Error(`"${parsed.positionals[0]}" is not a version such as 0.3.1`);
    const dir = path.resolve(cwd, parsed.values.site ?? '.');
    const config = loadConfig(dir);
    const changed = [];
    const edit = async (file, change) => {
      const before = await readFile(file, 'utf8');
      const after = change(before);
      if (after !== before) { await writeFile(file, after); changed.push(path.relative(dir, file) || file); }
    };
    await edit(path.join(dir, CONFIG_FILE), (text) => text.replace(/^(kit:[ \t]*)\S+/m, `$1${version}`));
    const pkg = path.join(dir, 'package.json');
    let pinned = true;
    if (existsSync(pkg)) {
      await edit(pkg, (text) => {
        const found = text.match(/"alo-design"\s*:\s*"([^"]*)"/);
        if (found && !found[1].startsWith('github:alo-exp/design#')) { pinned = false; return text; }
        return text.replace(/("alo-design"\s*:\s*"github:alo-exp\/design#)[^"]*(")/, `$1v${version}$2`);
      });
    }
    // The managed files are rendered by the kit that is installed. When it is the target version they are rewritten now;
    // otherwise the next run, after npm install, does it.
    const current = version === KIT_VERSION;
    if (current) {
      for (const managed of managedFiles(loadConfig(dir))) {
        await mkdir(path.dirname(managed.file), { recursive: true });
        if (!existsSync(managed.file) || readFileSync(managed.file, 'utf8') !== managed.content) { await writeFile(managed.file, managed.content); changed.push(managed.label); }
      }
      // CLAUDE.md is the team's file: the kit writes it only when it is missing, and never changes it.
      const fresh = loadConfig(dir);
      const claude = path.join(briefDirOf(fresh), CLAUDE_PATH);
      if (!existsSync(claude)) {
        await writeFile(claude, await readFile(CLAUDE_TEMPLATE, 'utf8'));
        changed.push(path.relative(repoRootOf(fresh), claude).split(path.sep).join('/'));
      }
    }
    console.log(`${config.name}: kit ${config.kit} -> ${version}. ${changed.length > 0 ? `Updated ${changed.join(', ')}.` : 'Nothing needed changing.'}`);
    if (!pinned) console.log('package.json does not pin alo-design to a GitHub tag (it points elsewhere), so it was left as it is.');
    if (current) console.log('Next: npm test && npm run build && npm run test:browser');
    else console.log(`Next: run npm install to fetch alo-design ${version}, then run npx alo-site upgrade ${version} again so the managed files are rewritten by that version, then npm test && npm run build && npm run test:browser. The kit that is running now is ${KIT_VERSION}; it did not run npm.`);
    return 0;
  } catch (error) {
    console.error(`upgrade failed: ${error instanceof ConfigError ? error.message : error.message}`);
    return 1;
  }
}
