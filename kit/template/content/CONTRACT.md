# Content contract for content/ (@@sectionNames@@)

This file is managed by the Ālo Labs site kit and is rendered from `site.config.yaml`: `alo-site doctor` fails when it is edited, and `alo-site upgrade <version>` rewrites it. It is for contributors writing pages, and it is not published. Paths are relative to the site folder, the one that holds `site.config.yaml`.

## Layout
@@layout@@
- `index.md` in a section folder is that section's landing page. A section without one gets a generated list of its pages.
- File and folder names are lowercase kebab-case; the path (without `.md`) is the URL slug.

## Frontmatter (YAML, required at the top of every page)
```yaml
---
title: Install the project       # required, plain text, becomes the page h1
summary: One sentence that says what the page answers.   # required
order: 20                        # required integer; sidebar sort within the section
keywords: [install, setup, quick start]   # required list, 3-12 search terms including synonyms
group: Getting started           # optional sidebar group heading
---
```
Give the landing page `order: 0` and the rest 10 to 99. Pages of the same group sit together in the sidebar, in `order`.

## Markdown
- GitHub-flavoured Markdown: headings, lists, tables, fenced code blocks with a language, blockquotes, emphasis, inline code.
- Do not write an h1 (`# ...`); the title is the h1. Start sections at `##`, then `###`. Heading text must be unique within a page; its id is the lowercase heading with spaces turned into hyphens, as on GitHub.
- No raw HTML (it is shown as text). No images (none are published).
- Links to another content page: the relative path to its `.md` file, with an optional anchor: `[quick start](../help/quick-start.md#install)` or `[architecture](architecture.md)`. The build rewrites them and fails on a missing page or heading.
- Links to files in the repository: the full GitHub URL, for example `@@repoBlob@@README.md`.
- External links: full `https://` URLs are allowed in text links (citations). Never embed external resources.
- Credit only Ālo Labs as the maker.

## External doc sources
@@external@@
