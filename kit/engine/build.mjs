// Builds a project site into a static folder for GitHub Pages.
//
//   build({ siteDir, siteUrl, outDir, contentDir, externalRoot }) -> Promise<{ outDir, root, base, version, pages, config }>
//
// Everything is optional. `siteDir` (the folder with site.config.yaml) defaults to the working directory;
// `siteUrl` to $SITE_URL, then the url in the configuration; `outDir` to <siteDir>/dist; `contentDir` to
// <siteDir>/content; `externalRoot`, the repository root that external doc sources are read from, to the
// repository root when contentDir is the default, and to none otherwise.
//
// The site's own files are site.config.yaml, landing.html (the sections inside <main>), content/**, an
// optional project.css and project.js, and og.png. Everything else (layouts, partials, house CSS and
// script, fonts, favicon, search client) comes from the kit. All inputs are read and checked before
// anything is written, so a broken page leaves no half-built site.
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigError, KIT_ROOT, loadConfig, repoRootOf } from './config.mjs';
import { escapeHtml, loadContent, searchIndexScript } from './content.mjs';
import { assertOgFile } from './og.mjs';
import { brandValues, landingValues, bundleCss, hashed, kitAssets, layouts, normaliseSiteUrl, optional, render } from './shared.mjs';

export { bundleCss, hashed, normaliseSiteUrl, render };

export async function build({ siteDir = process.cwd(), siteUrl = process.env.SITE_URL, outDir, contentDir, externalRoot } = {}) {
  const dir = path.resolve(siteDir);
  const config = loadConfig(dir);
  const { root, base } = normaliseSiteUrl(siteUrl, config.url);
  const out = path.resolve(outDir ?? path.join(dir, 'dist'));
  const defaultContent = path.join(dir, 'content');
  const content = path.resolve(contentDir ?? defaultContent);
  const external = externalRoot === undefined ? (content === defaultContent ? repoRootOf(config) : null) : externalRoot;
  // The output folder is emptied before it is written: never the site itself, anything above it, or its content.
  const inside = (child, parent) => child === parent || child.startsWith(parent + path.sep);
  if (inside(dir, out) || inside(out, content)) {
    throw new Error(`The output folder ${out} would overwrite the site (${dir}) or its content; choose another outDir`);
  }

  // Read everything first.
  const read = (file) => readFile(path.join(layouts, file), 'utf8');
  const [css, alo, docsJs, themeScript, landingLayout, notFoundLayout, docLayout, headerPartial, footPartial] = await Promise.all([
    bundleCss(dir), readFile(path.join(kitAssets, 'alo.js'), 'utf8'), readFile(path.join(KIT_ROOT, 'kit', 'client', 'docs.js'), 'utf8'),
    readFile(path.join(kitAssets, 'theme-init.js'), 'utf8'),
    ...['landing.html', '404.html', 'doc.html', 'partials/header.html', 'partials/foot.html'].map(read),
  ]);
  const landingFile = path.join(dir, 'landing.html');
  if (!existsSync(landingFile)) throw new ConfigError([`landing.html: not found in ${dir} (it holds the sections inside <main> of the landing page)`]);
  const landingMain = await readFile(landingFile, 'utf8');
  const projectJs = await optional(path.join(dir, 'project.js'));
  const ogFile = path.join(dir, 'og.png');
  assertOgFile(ogFile);
  // Content is read and checked before anything is written.
  const sections = await loadContent({ contentDir: content, base, config, externalRoot: external });

  const cssPath = hashed('site', 'css', css);
  const aloPath = hashed('alo', 'js', alo);
  // The landing page runs the house script and, when the project has one, project.js after it.
  const sitePath = projectJs ? hashed('site', 'js', `${alo}\n${projectJs}`) : aloPath;
  const landingScript = projectJs ? `${alo.trimEnd()}\n\n${projectJs.trim()}\n` : alo;
  const docsJsPath = hashed('docs', 'js', docsJs);

  const shared = {
    ...brandValues(config),
    root, version: config.version, slug: config.slug, tagline: escapeHtml(config.tagline), themeKey: config.themeKey,
    description: escapeHtml(config.description), css: cssPath, themeScript: themeScript.replace(/^\s*\/\/.*\n/gm, '').trim(), repo: config.repo, releases: `${config.repo}/releases`,
    docsJs: docsJsPath, pageTitle: escapeHtml(`${config.name}: ${config.tagline}`),
    ctaLabel: escapeHtml(config.cta.label), license: escapeHtml(config.license),
  };

  // A configured link: "#x" is in-page on the landing page and goes back to it elsewhere; a site path is
  // relative to the site root; an https URL is left alone.
  const href = (value, { asset, home }) => (value.startsWith('#') ? `${home}${value}` : value.startsWith('https://') ? value : `${asset}${value}`);
  const link = (item, places, attrs = '') => `      <a href="${escapeHtml(href(item.href, places))}"${attrs}>${escapeHtml(item.label)}</a>`;
  // The site header. On the landing page its links are in-page anchors; elsewhere they point back at it.
  function header(places, { current = '', landing = false } = {}) {
    const mark = (id) => (current === id ? ` aria-current="${landing ? 'page' : 'true'}"` : '');
    const navLinks = [
      ...config.nav.map((item) => link(item, places)),
      ...sections.map((section, i) => `      <a${i === 0 ? ' class="nav-sep"' : ''} href="${places.asset}${section.id}/"${mark(section.id)}>${escapeHtml(section.label)}</a>`),
    ].join('\n');
    return render(headerPartial, {
      ...shared, skip: places.skip, brand: places.brand, navLinks, ctaHref: escapeHtml(href(config.cta.href, places)),
    }, 'partials/header.html').trimEnd();
  }
  const foot = (asset) => render(footPartial, {
    ...shared,
    footLinks: [
      ...sections.map((section) => `        <a href="${asset}${section.id}/">${escapeHtml(section.label)}</a>`),
      `        <a href="${config.repo}">Repository</a>`,
      `        <a href="${config.repo}/releases">Releases</a>`,
      ...config.footer.map((item) => `        <a href="${escapeHtml(href(item.href, { asset, home: asset }))}">${escapeHtml(item.label)}</a>`),
    ].join('\n'),
  }, 'partials/foot.html').trimEnd();

  // The section's page list for the sidebar: the landing page, then each group under its name.
  function sidebar(section, page) {
    const item = (other) => `          <li><a href="${base}${other.url}"${other === page ? ' aria-current="page"' : ''}>${escapeHtml(other.landing ? `${section.label} home` : other.title)}</a></li>`;
    return section.groups.map((group, i) => {
      const id = `doc-group-${i}`;
      const heading = group.name ? `        <p class="doc-group" id="${id}">${escapeHtml(group.name)}</p>\n` : '';
      return `      <div class="doc-nav-group">\n${heading}        <ul${group.name ? ` aria-labelledby="${id}"` : ''}>\n${group.pages.map(item).join('\n')}\n        </ul>\n      </div>`;
    }).join('\n');
  }
  // The article of a landing page that has no index.md: every page of the section, by group.
  function generatedLanding(section) {
    const others = section.groups.map((group) => ({ ...group, pages: group.pages.filter((page) => !page.landing) })).filter((group) => group.pages.length > 0);
    if (others.length === 0) return '<p>No pages have been published in this section yet.</p>';
    const card = (page) => `<li><a href="${base}${page.url}">${escapeHtml(page.title)}</a><p>${escapeHtml(page.summary)}</p></li>`;
    return `<div class="doc-index">${others.map((group) => `${group.name ? `<h2>${escapeHtml(group.name)}</h2>` : ''}<ul class="doc-cards">${group.pages.map(card).join('')}</ul>`).join('')}</div>`;
  }
  function docPage(section, page, searchIndex) {
    const other = sections.find((s) => s !== section);
    const at = section.pages.indexOf(page);
    const step = (target, rel, label) => (target ? `<a class="${rel}" href="${base}${target.url}" rel="${rel}"><span class="label">${label}</span><span class="t">${escapeHtml(target.landing ? `${section.label} home` : target.title)}</span></a>` : '');
    const steps = step(section.pages[at - 1], 'prev', 'Previous') + step(section.pages[at + 1], 'next', 'Next');
    const h2s = page.headings.filter((h) => h.depth === 2);
    const toc = h2s.length >= 2
      ? `  <nav class="doc-toc" aria-labelledby="doc-toc-title">\n    <p class="doc-toc-title" id="doc-toc-title">On this page</p>\n    <ul>\n${h2s.map((h) => `      <li><a href="#${escapeHtml(h.id)}">${escapeHtml(h.text)}</a></li>`).join('\n')}\n    </ul>\n  </nav>`
      : '';
    const crumb = page.landing
      ? `<span>${escapeHtml(section.label)}</span>`
      : `<a href="${base}${section.id}/">${escapeHtml(section.label)}</a>${page.group ? `<span aria-hidden="true">/</span><span>${escapeHtml(page.group)}</span>` : ''}`;
    return render(docLayout, {
      ...shared,
      js: aloPath,
      header: header({ asset: base, home: base, brand: base, skip: '#content' }, { current: section.id, landing: page.landing }),
      foot: foot(base),
      pageTitle: escapeHtml(page.title === section.label ? `${config.name} ${section.label}` : `${page.title}: ${config.name} ${section.label}`),
      title: escapeHtml(page.title),
      summary: escapeHtml(page.summary),
      canonical: root + page.url,
      asset: base,
      searchIndex,
      sectionLabel: escapeHtml(section.label),
      sectionHref: `${base}${section.id}/`,
      otherLabel: escapeHtml(other.label),
      otherHref: `${base}${other.id}/`,
      sidebar: sidebar(section, page),
      crumb,
      article: page.generated ? generatedLanding(section) : page.html,
      pager: steps ? `    <nav class="doc-pager" aria-label="Previous and next pages">${steps}</nav>` : '',
      edit: page.edit ? `    <p class="doc-edit"><a href="${page.edit}" rel="noopener">Edit this page on GitHub</a></p>` : '',
      toc,
    }, 'layouts/doc.html');
  }

  const pages = [];
  const indexes = [];
  for (const section of sections) {
    const script = searchIndexScript(section);
    const searchIndex = hashed(`search-${section.id}`, 'js', script);
    indexes.push([searchIndex, script]);
    for (const page of section.pages) pages.push([`${page.url}index.html`, docPage(section, page, searchIndex)]);
  }
  const urls = [root, ...pages.map(([file]) => root + file.replace(/index\.html$/, ''))];

  // index.html is only ever served at the root, so relative URLs work on any base.
  const here = { asset: '', home: '', brand: '#top', skip: '#top' };
  const landingHtml = render(landingLayout, {
    ...shared, asset: '', js: sitePath, header: header(here, { current: '', landing: true }), foot: foot(''),
    ctaHref: escapeHtml(href(config.cta.href, here)),
    firstSectionHref: `${sections[0].id}/`, firstSectionLabel: escapeHtml(sections[0].label),
    main: render(landingMain.trim(), landingValues(config, root), 'landing.html'),
  }, 'layouts/landing.html');
  // 404.html is served at any depth, so it needs the base path spelled out. So do the content pages.
  const notFound = render(notFoundLayout, {
    ...shared, asset: base, js: aloPath,
    sectionsPhrase: sections.length > 0 ? `, ${sections.map((s) => s.label).join(' or ').replace(/, ([^,]*)$/, ' or $1')}` : '',
    actions: sections.map((section) => `    <a class="btn btn--ghost" href="${base}${section.id}/">${escapeHtml(section.label)}</a>`).join('\n'),
  }, 'layouts/404.html');

  // Every input is read and every page rendered; now write.
  await rm(out, { recursive: true, force: true });
  await mkdir(path.join(out, 'assets', 'fonts'), { recursive: true });
  await Promise.all(pages.map(([file]) => mkdir(path.join(out, path.dirname(file)), { recursive: true })));
  const fonts = (await readdir(path.join(kitAssets, 'fonts'))).sort();
  await Promise.all([
    writeFile(path.join(out, cssPath), css),
    writeFile(path.join(out, aloPath), alo),
    ...(projectJs ? [writeFile(path.join(out, sitePath), landingScript)] : []),
    writeFile(path.join(out, docsJsPath), docsJs),
    ...indexes.map(([file, script]) => writeFile(path.join(out, file), script)),
    writeFile(path.join(out, 'index.html'), landingHtml),
    writeFile(path.join(out, '404.html'), notFound),
    ...pages.map(([file, html]) => writeFile(path.join(out, file), html)),
    ...(config.domain ? [writeFile(path.join(out, 'CNAME'), `${config.domain}\n`)] : []),
    writeFile(path.join(out, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${root}sitemap.xml\n`),
    writeFile(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url) => `  <url><loc>${url}</loc></url>`).join('\n')}\n</urlset>\n`),
    cp(path.join(kitAssets, 'favicon.svg'), path.join(out, 'favicon.svg')),
    cp(ogFile, path.join(out, 'og.png')),
    // Both families are under the SIL Open Font License, which travels with the files.
    ...fonts.map((file) => cp(path.join(kitAssets, 'fonts', file), path.join(out, 'assets', 'fonts', file))),
  ]);
  return { outDir: out, root, base, version: config.version, pages: pages.length, config };
}

export const KIT_BUILD_FILE = fileURLToPath(import.meta.url);
