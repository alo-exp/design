// Shared by the tests. Kept independent of scripts/ so the checks do not trust the code they check.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DESIGN_BIN = path.join(ROOT, 'node_modules', '.bin', 'designmd');
export const FILES = { light: path.join(ROOT, 'DESIGN.md'), dark: path.join(ROOT, 'DESIGN.dark.md') };
export const HOUSE_CSS = '/home/claude/optimax/site/src/styles.css';

export const read = (...p) => readFileSync(path.join(ROOT, ...p), 'utf8');

export function frontMatter(file) {
  const text = readFileSync(file, 'utf8');
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) throw new Error(`${file}: no YAML front matter`);
  return YAML.parse(m[1]);
}

export function lint(file) {
  const r = spawnSync(DESIGN_BIN, ['lint', '--format', 'json', file], { encoding: 'utf8' });
  let report;
  try { report = JSON.parse(r.stdout); } catch { report = null; }
  return { status: r.status, report, stderr: r.stderr, stdout: r.stdout };
}

// WCAG 2.x relative luminance and contrast ratio on #rrggbb values.
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const lum = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => v / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
export const hex2 = (n) => Math.round(n).toString(16).padStart(2, '0');
// Composite rgba(r,g,b,a) over an opaque #rrggbb.
export function composite(rgba, over) {
  const m = rgba.match(/^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/);
  if (!m) throw new Error(`not an rgba(): ${rgba}`);
  const [r, g, b, a] = m.slice(1).map(Number);
  const under = rgb(over);
  return '#' + [r, g, b].map((c, i) => hex2(c * a + under[i] * (1 - a))).join('');
}

// The path checks the docs and the agent brief share. A token counts as a path when it has a slash or ends in a known file
// extension; quotes, trailing punctuation, a leading ${CLAUDE_PLUGIN_ROOT}/ and a leading <project>/ are removed first.
export const DOC_EXT = /\.(md|css|js|mjs|svg|html|json)$/;
const SLUG = /^[\w.-]+\/[\w.-]+$/; // owner/repo as GitHub names it, for example the marketplace in an install command

// A path a doc names exists in the repository, or is a file of the site the kit creates: kit/template/, or the files
// written at the repository root, kit/template/root/ (AGENTS.md, CLAUDE.md). The docs name a new site's own files,
// such as site.config.yaml and landing.html, without a prefix. project.js is the one optional site file the template
// does not ship.
export const siteFileExists = (p) => existsSync(path.join(ROOT, p)) || existsSync(path.join(ROOT, 'kit', 'template', p))
  || existsSync(path.join(ROOT, 'kit', 'template', 'root', p)) || p === 'project.js';

// Repo paths named in backticks and in fenced code blocks, as tokens. Each span is split on spaces. A token counts as a
// path when it has a slash or ends in a known file extension. Quotes, trailing punctuation, a leading ${CLAUDE_PLUGIN_ROOT}/
// and a leading <project>/ are removed first. Tokens that still hold a placeholder, a glob, a URL, a flag, an absolute
// path, an npm scope (@scope/name) or a GitHub owner/repo slug that is not a repo path are skipped.
export function pathsIn(text, exists = siteFileExists) {
  const spans = [...text.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);
  const fenced = [...text.matchAll(/^```[^\n]*\n([\s\S]*?)^```/gm)].map((m) => m[1]);
  const tokens = [...spans, ...fenced].flatMap((s) => s.split(/\s+/));
  return tokens
    .map((t) => t.replace(/^["']+|["']+$/g, '').replace(/[.,;:)]+$/, ''))
    .map((t) => t.replace(/^\$\{CLAUDE_PLUGIN_ROOT\}\//, '').replace(/^<project>\//, ''))
    .filter((t) => t && !t.startsWith('-') && !t.startsWith('/') && !t.startsWith('@') && !t.includes('://'))
    .filter((t) => !/[<>${}*]/.test(t))
    .filter((t) => !t.startsWith('github:')) // a dependency specifier, not a path
    .filter((t) => t.includes('/') || DOC_EXT.test(t))
    .filter((t) => !(SLUG.test(t) && !DOC_EXT.test(t) && !exists(t)));
}

export function walk(dir, skip = new Set(['node_modules', '.git'])) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full, skip));
    else out.push(full);
  }
  return out;
}

export { existsSync };
