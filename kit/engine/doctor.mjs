// alo-site doctor: finds where a site has drifted from the kit it is built on.
//
//   checkSite(siteDir) -> Promise<string[]>        the problems, empty when there are none
//   checkColours(css, tokens?) -> [{ kind, line, detail }]
//   houseTokens() -> Set<string>                   the custom properties css/alo-tokens.css defines
//   doctor({ args, cwd }) -> Promise<exit code>
//
// It fails when a managed file (the Pages workflow, the Playwright config, content/CONTRACT.md, AGENTS.md)
// differs from the installed kit's rendering, when CLAUDE.md is missing or does not import AGENTS.md, when the
// site holds a copy of a house file, when project.css has a colour literal or redefines a house token, and when
// `kit:` in the configuration, or the alo-design pin in package.json, is not the installed kit's version. The
// suites run it in a site's own `npm test` (doctorSuite in suites/unit.mjs). Build time and test time only.
import { existsSync, readFileSync } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { KIT_ROOT, KIT_VERSION, briefDirOf, loadConfig, repoRootOf } from './config.mjs';
import { AGENTS_PATH, CLAUDE_PATH, managedFiles } from './scaffold.mjs';

const SKIP_DIRS = new Set(['node_modules', 'dist', 'test-results', '.git']);

// ----- House tokens and colours -----

export function houseTokens() {
  const css = readFileSync(path.join(KIT_ROOT, 'css', 'alo-tokens.css'), 'utf8');
  return new Set([...css.matchAll(/^\s*(--[\w-]+)\s*:/gm)].map((m) => m[1]));
}

const NAMED_COLOURS = new Set(`aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse
chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange
darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue
firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender
lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen
lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple
mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive
olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red
rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal
thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen`.split(/\s+/));
// Properties that take a colour, where a colour word is a colour. Custom properties are always checked.
const COLOUR_PROPERTY = /^(?:color|background(?:-color)?|border(?:-[\w-]+)?|outline(?:-[\w-]+)?|box-shadow|text-shadow|fill|stroke|caret-color|accent-color|column-rule(?:-color)?|text-decoration(?:-color)?|text-emphasis(?:-color)?|scrollbar-color|flood-color|lighting-color|stop-color|filter|backdrop-filter)$/;
const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/;
const COLOUR_FUNCTION = /(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;

// Comments, strings and url() contents are blanked (newlines kept) so that what is left is only CSS that applies.
function sanitise(css) {
  const blank = (match) => match.replace(/[^\n]/g, ' ');
  return css.replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\)/gi, (match) => `url(${blank(match.slice(4, -1))})`)
    .replace(/"[^"\n]*"|'[^'\n]*'/g, blank);
}

export function checkColours(css, tokens = houseTokens()) {
  const text = sanitise(css);
  const found = [];
  let from = 0;
  const declaration = (end, terminator) => {
    const segment = text.slice(from, end);
    const start = from;
    from = end + 1;
    if (terminator === '{') return; // a selector or an at-rule prelude
    const colon = segment.indexOf(':');
    if (colon < 0) return;
    const property = segment.slice(0, colon).trim().toLowerCase();
    const value = segment.slice(colon + 1);
    const lead = segment.length - segment.trimStart().length;
    const line = text.slice(0, start + lead).split('\n').length;
    if (property.startsWith('--') && tokens.has(property)) found.push({ kind: 'token', line, detail: property });
    const hex = value.match(HEX);
    const fn = value.match(COLOUR_FUNCTION);
    if (hex) found.push({ kind: 'colour', line, detail: `${hex[0]} in "${property}: ${value.trim()}"` });
    else if (fn) found.push({ kind: 'colour', line, detail: `${fn[0]}...) in "${property}: ${value.trim()}"` });
    else if (property.startsWith('--') || COLOUR_PROPERTY.test(property)) {
      const word = [...value.toLowerCase().matchAll(/(?<![\w-])[a-z]+(?![\w-])/g)].find((m) => NAMED_COLOURS.has(m[0]));
      if (word) found.push({ kind: 'colour', line, detail: `${word[0]} in "${property}: ${value.trim()}"` });
    }
  };
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '{' || text[i] === ';' || text[i] === '}') declaration(i, text[i]);
  }
  return found;
}

// ----- Copies of house files -----

async function files(dir, prefix = '') {
  const out = [];
  for (const entry of await readdir(path.join(dir, prefix), { withFileTypes: true }).catch(() => [])) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const rel = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) out.push(...(await files(dir, rel)));
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

// The files the kit ships that a site must not hold its own copy of: the house CSS and script, the
// favicon, the fonts, the page layouts and the search client. Found by content; the ones with a name
// no site would use for anything else are found by name too.
async function houseFiles() {
  const out = [];
  for (const [folder, byName] of [['css', true], ['assets', true], ['kit/layouts', false], ['kit/client', true]]) {
    for (const rel of await files(path.join(KIT_ROOT, folder))) {
      const full = path.join(KIT_ROOT, folder, rel);
      out.push({ rel: `${folder}/${rel}`, name: path.posix.basename(rel), byName, hash: sha(await readFile(full)), size: (await stat(full)).size });
    }
  }
  return out;
}

async function copiesOfHouseFiles(dir) {
  const house = await houseFiles();
  const problems = [];
  for (const rel of await files(dir)) {
    const name = path.posix.basename(rel);
    const size = (await stat(path.join(dir, rel))).size;
    let match = null;
    if (house.some((h) => h.size === size)) {
      const hash = sha(await readFile(path.join(dir, rel)));
      match = house.find((h) => h.hash === hash);
    }
    match ??= house.find((h) => h.byName && h.name === name);
    if (match) problems.push(`${rel} is a copy of the house file ${match.rel}. The kit ships it and the build adds it; delete the copy`);
  }
  return problems;
}

// ----- The whole check -----

export async function checkSite(siteDir) {
  const dir = path.resolve(siteDir);
  const config = loadConfig(dir);
  const problems = [];

  for (const managed of managedFiles(config)) {
    if (!existsSync(managed.file)) problems.push(`${managed.label} is missing. The kit manages it: run npx alo-site upgrade ${KIT_VERSION} to write it`);
    else if (readFileSync(managed.file, 'utf8') !== managed.content) {
      problems.push(`${managed.label} differs from the kit's rendering (kit ${KIT_VERSION}). It is managed by the kit; ${managed.hint}, or run npx alo-site upgrade ${KIT_VERSION} to rewrite it`);
    }
  }

  // CLAUDE.md is the team's file, so its other content is not compared. Claude Code reads the brief only through its import.
  // It sits beside AGENTS.md: at the repository root, or in the site folder with `agentBrief: site`.
  const claude = path.join(briefDirOf(config), CLAUDE_PATH);
  const claudeLabel = path.relative(repoRootOf(config), claude).split(path.sep).join('/');
  if (!existsSync(claude)) problems.push(`${claudeLabel} is missing, so Claude Code would not read ${AGENTS_PATH}. Run npx alo-site upgrade ${KIT_VERSION} to write it`);
  else if (!/^@AGENTS\.md[ \t]*$/m.test(readFileSync(claude, 'utf8'))) problems.push(`${claudeLabel} does not import ${AGENTS_PATH}, so Claude Code would not read the brief. Add the line @AGENTS.md`);

  problems.push(...await copiesOfHouseFiles(dir));

  const projectCss = path.join(dir, 'project.css');
  if (existsSync(projectCss)) {
    for (const hit of checkColours(readFileSync(projectCss, 'utf8'))) {
      problems.push(hit.kind === 'token'
        ? `project.css redefines the house token ${hit.detail} at line ${hit.line}. Use it as var(${hit.detail}); a custom property of your own needs another name`
        : `project.css has a colour literal at line ${hit.line}: ${hit.detail}. Every Ālo Labs project uses the house tokens: write var(--ink), var(--line), var(--accent) and the like`);
    }
  }

  if (config.kit !== KIT_VERSION) {
    problems.push(`site.config.yaml says kit: ${config.kit} but the installed kit is ${KIT_VERSION}. To move the site to the installed kit run npx alo-site upgrade ${KIT_VERSION}; if package.json was just changed, run npm install first`);
  }
  const pkgFile = path.join(dir, 'package.json');
  if (existsSync(pkgFile)) {
    let pkg = {};
    try { pkg = JSON.parse(readFileSync(pkgFile, 'utf8')); } catch { problems.push('package.json is not valid JSON'); }
    const pin = (pkg.devDependencies?.['alo-design'] ?? pkg.dependencies?.['alo-design'] ?? '').match(/^github:alo-exp\/design#v(.+)$/);
    if (pin && pin[1] !== config.kit) {
      problems.push(`package.json pins alo-design at v${pin[1]} but site.config.yaml says kit: ${config.kit}. Run npx alo-site upgrade ${config.kit} (or ${pin[1]}) to bring them together`);
    }
  }
  return problems;
}

export async function doctor({ args = [], cwd = process.cwd() } = {}) {
  let values;
  try { ({ values } = parseArgs({ args, strict: true, allowPositionals: false, options: { site: { type: 'string' }, help: { type: 'boolean' } } })); } catch (error) {
    console.error(`alo-site doctor: ${error.message}\n\nUsage: alo-site doctor [--site <dir>]`);
    return 2;
  }
  if (values.help) { console.log('Usage: alo-site doctor [--site <dir>]\n\nChecks the site for drift from the installed kit and exits 1 when it finds any.'); return 0; }
  try {
    const dir = path.resolve(cwd, values.site ?? '.');
    const config = loadConfig(dir);
    const problems = await checkSite(dir);
    if (problems.length === 0) {
      console.log(`No drift: ${config.name} matches kit ${KIT_VERSION}.`);
      return 0;
    }
    console.log(`Drift found: ${problems.length} ${problems.length === 1 ? 'problem' : 'problems'}\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    return 1;
  } catch (error) {
    console.error(`doctor failed: ${error.message}`);
    return 1;
  }
}
