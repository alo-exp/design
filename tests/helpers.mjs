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
