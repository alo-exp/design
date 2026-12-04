// Step 5 of the site kit: `alo-site doctor` finds drift from the kit. A clean scaffold passes; each
// kind of drift fails with a message that names the file and says how to put it right.
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { KIT_ROOT, KIT_VERSION } from '../kit/engine/config.mjs';
import { checkColours, checkSite, doctor, houseTokens } from '../kit/engine/doctor.mjs';
import { scaffold } from '../kit/engine/scaffold.mjs';
import { doctorSuite } from '../kit/suites/unit.mjs';
import { cli, tempDir } from './kit-helpers.mjs';

const REPO = 'https://github.com/alo-exp/sample';
const make = async () => {
  const root = await tempDir('doctor');
  const dir = path.join(root, 'site');
  await scaffold({ dir, name: 'Sample', repo: REPO });
  return { root, dir };
};
const edit = (file, change) => writeFileSync(file, change(readFileSync(file, 'utf8')));
const only = (problems, pattern) => {
  const found = problems.filter((p) => pattern.test(p));
  assert.ok(found.length > 0, `no problem matches ${pattern} in:\n${problems.join('\n')}`);
  return found;
};

describe('a clean scaffold', () => {
  test('has nothing to report, and the command says so and exits 0', async () => {
    const { dir } = await make();
    assert.deepEqual(await checkSite(dir), []);
    const { stdout } = await cli(['doctor'], { cwd: dir });
    assert.match(stdout, /No drift: Sample matches kit 0\./);
  });

  test('--site names the folder instead of the working directory', async () => {
    const { dir } = await make();
    const { stdout } = await cli(['doctor', '--site', dir], { cwd: path.dirname(dir) });
    assert.match(stdout, /No drift/);
  });
});

describe('managed files', () => {
  test('an edited Pages workflow fails, names the file and says how to repair it', async () => {
    const { root, dir } = await make();
    edit(path.join(root, '.github/workflows/pages.yml'), (t) => t.replace('timeout-minutes: 10', 'timeout-minutes: 60'));
    const [problem] = only(await checkSite(dir), /pages\.yml/);
    assert.match(problem, /\.github\/workflows\/pages\.yml differs from the kit's rendering/);
    assert.match(problem, /alo-site upgrade /);
  });

  test('an edited Playwright config fails', async () => {
    const { dir } = await make();
    edit(path.join(dir, 'playwright.config.js'), (t) => `${t}\n// extra\n`);
    only(await checkSite(dir), /playwright\.config\.js differs from the kit's rendering/);
  });

  test('an edited content/CONTRACT.md fails; so does one that no longer matches the configuration', async () => {
    const { dir } = await make();
    edit(path.join(dir, 'content/CONTRACT.md'), (t) => t.replace('Frontmatter', 'Front matter'));
    only(await checkSite(dir), /content\/CONTRACT\.md differs/);
    const other = await make();
    edit(path.join(other.dir, 'site.config.yaml'), (t) => t.replace(/^sections:[\s\S]*?(?=^\S)/m, (block) => block.replace('Docs', 'Handbook')));
    only(await checkSite(other.dir), /content\/CONTRACT\.md differs/);
  });

  test('a deleted managed file fails', async () => {
    const { root, dir } = await make();
    rmSync(path.join(root, '.github/workflows/pages.yml'));
    rmSync(path.join(dir, 'content/CONTRACT.md'));
    const problems = await checkSite(dir);
    only(problems, /pages\.yml is missing/);
    only(problems, /CONTRACT\.md is missing/);
  });
});

describe('copies of house files', () => {
  test('a house file of the same name in the site fails', async () => {
    const { dir } = await make();
    mkdirSync(path.join(dir, 'static'));
    copyFileSync(path.join(KIT_ROOT, 'assets/alo.js'), path.join(dir, 'static/alo.js'));
    only(await checkSite(dir), /static\/alo\.js is a copy of the house file assets\/alo\.js/);
  });

  test('so does a renamed copy (same bytes), a font and a layout', async () => {
    const { dir } = await make();
    copyFileSync(path.join(KIT_ROOT, 'css/alo.css'), path.join(dir, 'my-styles.css'));
    mkdirSync(path.join(dir, 'fonts'));
    copyFileSync(path.join(KIT_ROOT, 'assets/fonts/hanken-grotesk-latin-wght-normal.woff2'), path.join(dir, 'fonts/hg.woff2'));
    copyFileSync(path.join(KIT_ROOT, 'kit/layouts/doc.html'), path.join(dir, 'doc-copy.html'));
    const problems = await checkSite(dir);
    only(problems, /my-styles\.css is a copy of the house file css\/alo\.css/);
    only(problems, /fonts\/hg\.woff2 is a copy of the house file assets\/fonts\/hanken-grotesk-latin-wght-normal\.woff2/);
    only(problems, /doc-copy\.html is a copy of the house file kit\/layouts\/doc\.html/);
  });

  test('the site\'s own landing.html, og.png and tests are not copies; node_modules, dist and test-results are not searched', async () => {
    const { dir } = await make();
    for (const folder of ['node_modules/alo-design/assets', 'dist', 'test-results']) {
      mkdirSync(path.join(dir, folder), { recursive: true });
      copyFileSync(path.join(KIT_ROOT, 'assets/alo.js'), path.join(dir, folder, 'alo.js'));
    }
    assert.deepEqual(await checkSite(dir), []);
  });
});

describe('project.css', () => {
  const css = async (text) => {
    const { dir } = await make();
    writeFileSync(path.join(dir, 'project.css'), text);
    return checkSite(dir);
  };

  test('a colour literal fails: hex, rgb(), hsl(), oklch(), and a named colour on a colour property', async () => {
    for (const rule of ['.a { color: #fff; }', '.a { background: #F72585; }', '.a { border-color: #abcd; }', '.a { fill: rgba(0, 0, 0, .5); }', '.a { color: hsl(10 20% 30%); }',
      '.a { color: oklch(60% .2 10); }', '.a { border: 1px solid red; }', '.a { box-shadow: 0 0 4px 1px tomato; }', ':root { --mine: #123456; }', '.a { color:#000 }']) {
      only(await css(rule), /project\.css has a colour literal/);
    }
  });

  test('redefining a house token fails, however it is spelled', async () => {
    for (const rule of [':root { --accent: var(--ink); }', ':root[data-theme="dark"] { --bg : var(--surface); }', '.x { --on-accent-large: inherit; }', ':root{--line:1px}']) {
      only(await css(rule), /project\.css redefines the house token --/);
    }
  });

  test('tokens, new custom properties, keywords, comments, strings, urls and id selectors are fine', async () => {
    const problems = await css(`/* a comment about #fff and rgb(1,2,3) and --accent: x; */
:root { --sample-gap: 12px; --sample-ink: var(--ink); }
#cafe, a:hover #add { color: var(--ink); background: var(--surface); border: 1px solid var(--line); }
.a { color: currentColor; background: transparent; outline: none; box-shadow: none; border-color: inherit; }
.b { content: "#fff red"; background-image: url("data:image/svg+xml,%3Csvg fill='%23fff'/%3E"); }
.c { background: color-mix(in srgb, var(--accent) 20%, transparent); accent-color: var(--accent); }
@media (max-width: 600px) { .d { gap: var(--sample-gap); } }
`);
    assert.deepEqual(problems, []);
  });

  test('every problem is listed with its line', async () => {
    const problems = await css(':root { --ink: red; }\n\n.a { color: #fff; }\n');
    const named = problems.filter((p) => /project\.css/.test(p));
    assert.ok(named.some((p) => /line 1/.test(p) && /--ink/.test(p)), named.join('\n'));
    assert.ok(named.some((p) => /line 3/.test(p) && /#fff/.test(p)), named.join('\n'));
  });

  test('the house tokens are read from the kit\'s own token file', () => {
    const tokens = houseTokens();
    for (const name of ['--accent', '--accent-fill', '--on-accent', '--on-accent-large', '--accent-soft', '--bg', '--ink', '--line', '--surface', '--sans', '--mono', '--t-h1', '--r-2']) {
      assert.ok(tokens.has(name), name);
    }
    assert.ok(!tokens.has('--sample-gap'));
  });

  test('checkColours works on text, for tools that have the stylesheet in hand', () => {
    assert.deepEqual(checkColours('.a { color: var(--ink); }'), []);
    assert.equal(checkColours('.a { color: #fff; }\n.b { --accent: 1; }').length, 2);
  });
});

describe('the agent brief: AGENTS.md is managed; CLAUDE.md is the team\'s, and must import it', () => {
  test('an edited AGENTS.md fails, and the advice names CLAUDE.md, not site.config.yaml', async () => {
    const { root, dir } = await make();
    edit(path.join(root, 'AGENTS.md'), (t) => `${t}\nAn extra line.\n`);
    const [problem] = only(await checkSite(dir), /AGENTS\.md differs from the kit's rendering/);
    assert.match(problem, /keep your own notes for coding agents in CLAUDE\.md/);
    assert.doesNotMatch(problem, /site\.config\.yaml/);
    assert.match(problem, /alo-site upgrade /);
  });

  test('a deleted AGENTS.md fails', async () => {
    const { root, dir } = await make();
    rmSync(path.join(root, 'AGENTS.md'));
    only(await checkSite(dir), /AGENTS\.md is missing/);
  });

  test('CLAUDE.md may hold the team\'s own notes, as long as it imports the brief', async () => {
    const { root, dir } = await make();
    writeFileSync(path.join(root, 'CLAUDE.md'), '@AGENTS.md\n\n## Notes\nUse pnpm for the docs site.\n');
    assert.deepEqual(await checkSite(dir), []);
  });

  test('a CLAUDE.md without the import fails, because Claude Code would not read the brief', async () => {
    const { root, dir } = await make();
    writeFileSync(path.join(root, 'CLAUDE.md'), '# Notes\nUse pnpm.\n');
    only(await checkSite(dir), /CLAUDE\.md does not import AGENTS\.md/);
  });

  test('a missing CLAUDE.md fails and says to run upgrade', async () => {
    const { root, dir } = await make();
    rmSync(path.join(root, 'CLAUDE.md'));
    const [problem] = only(await checkSite(dir), /CLAUDE\.md is missing/);
    assert.match(problem, /alo-site upgrade /);
  });

  test('the same checks hold when the site is the repository root', async () => {
    const root = await tempDir('doctor-root');
    await scaffold({ dir: root, name: 'Sample', repo: REPO });
    assert.deepEqual(await checkSite(root), []);
    edit(path.join(root, 'AGENTS.md'), (t) => `${t}\nAn extra line.\n`);
    only(await checkSite(root), /^AGENTS\.md differs/);
  });
});

describe('versions', () => {
  test('kit: in the configuration that differs from the installed kit fails and says which two versions', async () => {
    const { dir } = await make();
    edit(path.join(dir, 'site.config.yaml'), (t) => t.replace(/^kit: .*$/m, 'kit: 0.0.1'));
    const [problem] = only(await checkSite(dir), /kit: 0\.0\.1/);
    assert.match(problem, new RegExp(`installed kit is ${KIT_VERSION.replaceAll('.', '\\.')}`));
    assert.match(problem, /alo-site upgrade 0\.0\.1|npm install/);
  });

  test('the alo-design pin in package.json that differs from kit: fails', async () => {
    const { dir } = await make();
    edit(path.join(dir, 'package.json'), (t) => t.replace(`#v${KIT_VERSION}`, '#v0.0.1'));
    only(await checkSite(dir), /package\.json pins alo-design at v0\.0\.1 but site\.config\.yaml says kit: /);
  });

  test('a site without a package.json, or without the pin, is not held to it', async () => {
    const { dir } = await make();
    rmSync(path.join(dir, 'package.json'));
    assert.deepEqual(await checkSite(dir), []);
  });
});

describe('the command', () => {
  test('lists every problem, exits 1, and tells the reader how to repair', async () => {
    const { root, dir } = await make();
    edit(path.join(root, '.github/workflows/pages.yml'), (t) => `${t}# drift\n`);
    writeFileSync(path.join(dir, 'project.css'), '.a { color: #fff; }\n');
    await assert.rejects(cli(['doctor'], { cwd: dir }), (error) => {
      assert.equal(error.code, 1);
      assert.match(error.stdout, /Drift found: 2 problems/);
      assert.match(error.stdout, /pages\.yml/);
      assert.match(error.stdout, /project\.css/);
      return true;
    });
  });

  test('a folder with no configuration is reported, not a stack trace', async () => {
    const empty = await tempDir('doctor-empty');
    await assert.rejects(cli(['doctor'], { cwd: empty }), (error) => {
      assert.equal(error.code, 1);
      assert.match(error.stderr, /doctor failed: [\s\S]*site\.config\.yaml: not found/);
      return true;
    });
  });

  test('doctor() returns the exit code', async () => {
    const { dir } = await make();
    assert.equal(await doctor({ args: [], cwd: dir }), 0);
    writeFileSync(path.join(dir, 'project.css'), '.a { color: #fff; }\n');
    assert.equal(await doctor({ args: [], cwd: dir }), 1);
  });
});

describe('doctorSuite: the check a site runs inside its own npm test', () => {
  const run = (siteDir) => {
    const registered = [];
    doctorSuite({ siteDir, describe: (name, fn) => fn(), test: (name, fn) => registered.push({ name, fn }) });
    return registered;
  };

  test('registers one passing test for a clean site', async () => {
    const { dir } = await make();
    const registered = run(dir);
    assert.equal(registered.length, 1);
    assert.match(registered[0].name, /has not drifted from the kit/);
    await registered[0].fn();
  });

  test('that test fails, listing the drift, for a site that has drifted', async () => {
    const { dir } = await make();
    writeFileSync(path.join(dir, 'project.css'), '.a { color: #fff; }\n');
    await assert.rejects(run(dir)[0].fn(), /project\.css has a colour literal/);
  });

  test('the package exposes it next to unitSuite', async () => {
    const unit = await import('../kit/suites/unit.mjs');
    assert.equal(typeof unit.unitSuite, 'function');
    assert.equal(typeof unit.doctorSuite, 'function');
  });
});
