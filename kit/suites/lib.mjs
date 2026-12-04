// Small helpers the shared suites use to read a built site. Build time and test time only.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export async function listFiles(dir, prefix = '') {
  const out = [];
  for (const entry of await readdir(path.join(dir, prefix), { withFileTypes: true })) {
    const rel = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) out.push(...(await listFiles(dir, rel)));
    else out.push(rel);
  }
  return out.sort();
}

export const read = (dir, file) => readFile(path.join(dir, file), 'utf8');

export function decodeEntities(text) {
  return text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

// Visible text of an HTML document: tags dropped, entities decoded, whitespace collapsed.
export const textOf = (html) => decodeEntities(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');

// Every tag with its attributes, e.g. { tag: 'a', attrs: { href: '#install' } }.
export function tags(html) {
  const out = [];
  for (const m of html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<([a-zA-Z][\w-]*)\b([^>]*)>/g)) {
    const attrs = {};
    for (const a of m[2].matchAll(/([:\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
      attrs[a[1].toLowerCase()] = decodeEntities(a[2] ?? a[3] ?? a[4] ?? '');
    }
    out.push({ tag: m[1].toLowerCase(), attrs });
  }
  return out;
}

export const meta = (html, key) => tags(html).find((t) => t.tag === 'meta' && (t.attrs.property === key || t.attrs.name === key))?.attrs.content;
export const canonical = (html) => tags(html).find((t) => t.tag === 'link' && t.attrs.rel === 'canonical')?.attrs.href;

// The address a built file is served at. 404.html is checked at a deep URL, where Pages may serve it.
export function servedAt(file, root) {
  if (file === '404.html') return `${root}no/such/deep/page`;
  if (file === 'index.html') return root;
  return root + file.replace(/index\.html$/, '');
}
