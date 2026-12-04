// Shared helpers for the build and the accent check. Plain Node, one dependency (yaml, pinned in package.json).
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DESIGN_BIN = path.join(ROOT, 'node_modules', '.bin', 'designmd');
export const THEME_FILES = { light: path.join(ROOT, 'DESIGN.md'), dark: path.join(ROOT, 'DESIGN.dark.md') };

export function frontMatter(file) {
  const m = readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) throw new Error(`${file}: no YAML front matter`);
  return YAML.parse(m[1]);
}

export const loadExtensions = () => JSON.parse(readFileSync(path.join(ROOT, 'tokens', 'extensions.json'), 'utf8'));

export function designExport(file, format) {
  const r = spawnSync(DESIGN_BIN, ['export', '--format', format, file], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`designmd export ${format} failed: ${r.stderr || r.stdout}`);
  return r.stdout;
}

// WCAG 2.x contrast on #rrggbb; rgba() is composited over an opaque colour first.
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export function luminance(hex) {
  const [r, g, b] = rgb(hex).map((v) => v / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
export function flatten(color, over) {
  const m = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/.exec(color);
  if (!m) return color;
  const [r, g, b, a] = m.slice(1).map(Number);
  const under = rgb(over);
  return '#' + [r, g, b].map((c, i) => Math.round(c * a + under[i] * (1 - a)).toString(16).padStart(2, '0')).join('');
}
