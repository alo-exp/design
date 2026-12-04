# Kit fixtures

Test data for `tests/kit-*.test.js`. Nothing here is published.

- `repo/` stands in for a project repository: a `package.json` (the version source), a few Markdown
  files that external doc sources read, and `site/`, a complete sample site (config, landing page,
  content, project stylesheet and script, social preview). The build and shared-suite tests use it.
- `content/` holds small content trees that each break one rule of `content/CONTRACT.md` and must
  fail the build.
