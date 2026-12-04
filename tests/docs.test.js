import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import YAML from 'yaml';
import { ROOT, existsSync, read } from './helpers.mjs';

// The two written docs: the plugin skill and the README. The skill must not restate token values, so it
// holds no colour literal. Both files name only repo paths that exist and npm scripts that package.json
// defines, and neither uses a forbidden spelling. The forbidden words are assembled here, as in forbidden.test.js.

const SKILL = 'skills/alo-design/SKILL.md';
const README = 'README.md';
const DOCS = [SKILL, README];
const PKG = JSON.parse(read('package.json'));
const FORBIDDEN = [['silver', ' ', 'bullet'], ['silver', '-', 'bullet'], ['exo', '-', 'kernel']].map((p) => p.join(''));
const EXT = /\.(md|css|js|mjs|svg|html|json)$/;

// The file must exist before its content is checked; the message names it.
function docText(file) {
  assert.ok(existsSync(path.join(ROOT, file)), `${file} is missing`);
  return read(file);
}

// Splits a SKILL.md into its YAML front matter and its body.
function splitSkill(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  assert.ok(m, `${SKILL} must open with YAML front matter between two --- lines`);
  return { data: YAML.parse(m[1]), body: m[2] };
}

const exists = (p) => existsSync(path.join(ROOT, p));
const SLUG = /^[\w.-]+\/[\w.-]+$/; // owner/repo as GitHub names it, for example the marketplace in an install command

// Repo paths named in backticks and in fenced code blocks. Each span is split on spaces. A token counts as a path
// when it has a slash or ends in a known file extension. Quotes, trailing punctuation, a leading
// ${CLAUDE_PLUGIN_ROOT}/ and a leading <project>/ are removed first. Tokens that still hold a placeholder, a glob, a
// URL, a flag, an absolute path, an npm scope (@scope/name) or a GitHub owner/repo slug that is not a repo path are
// skipped.
function pathsIn(text) {
  const spans = [...text.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);
  const fenced = [...text.matchAll(/^```[^\n]*\n([\s\S]*?)^```/gm)].map((m) => m[1]);
  const tokens = [...spans, ...fenced].flatMap((s) => s.split(/\s+/));
  return tokens
    .map((t) => t.replace(/^["']+|["']+$/g, '').replace(/[.,;:)]+$/, ''))
    .map((t) => t.replace(/^\$\{CLAUDE_PLUGIN_ROOT\}\//, '').replace(/^<project>\//, ''))
    .filter((t) => t && !t.startsWith('-') && !t.startsWith('/') && !t.startsWith('@') && !t.includes('://'))
    .filter((t) => !/[<>${}*]/.test(t))
    .filter((t) => t.includes('/') || EXT.test(t))
    .filter((t) => !(SLUG.test(t) && !EXT.test(t) && !exists(t)));
}

describe('README.md and skills/alo-design/SKILL.md name only what exists', () => {
  for (const file of DOCS) {
    test(`${file}: every repo path in backticks exists`, () => {
      const named = pathsIn(docText(file));
      assert.ok(named.length > 0, `${file} names no repo path; the check would pass vacuously`);
      assert.deepEqual(named.filter((p) => !exists(p)), [], 'paths named in the doc that are absent from the repo');
    });

    test(`${file}: names only npm scripts that package.json defines`, () => {
      const text = docText(file);
      const named = [...text.matchAll(/\bnpm run ([\w:-]+)/g)].map((m) => m[1]);
      if (/\bnpm test\b/.test(text)) named.push('test');
      assert.deepEqual(named.filter((s) => !(s in PKG.scripts)), [], 'npm scripts named but not in package.json');
    });

    test(`${file}: names no forbidden spelling (case-insensitive)`, () => {
      const text = docText(file).toLowerCase();
      assert.deepEqual(FORBIDDEN.filter((w) => text.includes(w)), []);
    });
  }
});

describe(SKILL, () => {
  test('exists, with frontmatter name alo-design and a non-empty one-sentence description', () => {
    const { data } = splitSkill(docText(SKILL));
    assert.equal(data.name, 'alo-design');
    assert.equal(typeof data.description, 'string', 'description must be a string');
    const d = data.description.trim();
    assert.ok(d.length > 0, 'description is empty');
    assert.ok(!d.includes('\n'), 'description is one line');
    assert.equal((d.match(/[.!?](?=\s|$)/g) ?? []).length, 1, 'description is one sentence');
  });

  test('the description says when to use it and when not to', () => {
    const { data } = splitSkill(docText(SKILL));
    for (const needle of ['Ālo Labs', 'website', 'landing page', 'docs site', '404', 'other brands']) {
      assert.ok(data.description.includes(needle), `description lacks "${needle}"`);
    }
  });

  test('the body is at most 170 lines', () => {
    const { body } = splitSkill(docText(SKILL));
    const lines = body.replace(/\n+$/, '').split('\n').length;
    assert.ok(lines <= 170, `body is ${lines} lines`);
  });

  test('it holds no colour literal, so it restates no token value', () => {
    const text = docText(SKILL);
    const hits = [
      ...text.matchAll(/(?<![\w&])#[0-9a-fA-F]{3,8}(?![\w-])/g),
      ...text.matchAll(/\b(?:rgba?|hsla?|oklch|oklab|hwb)\(/gi),
    ].map((m) => m[0]);
    assert.deepEqual(hits, []);
  });

  test('it covers the setup files, the accent override, the checks and the hard rules', () => {
    const text = docText(SKILL);
    const must = [
      'css/alo-fonts.css', 'css/alo-tokens.css', 'css/alo.css', 'assets/fonts/', 'assets/theme-init.js', 'assets/alo.js',
      'assets/favicon.svg', 'templates/', 'previews/', 'DESIGN.md', 'DESIGN.dark.md', 'scripts/check-accent.mjs',
      '${CLAUDE_PLUGIN_ROOT}', 'data-theme-key', '<project>-theme', 'badge-alpha', 'npm install',
      '--accent-fill', '--on-accent', '--on-accent-large', '--accent', '--accent-soft', ':root[data-theme="dark"]',
      'npx -p @google/design.md designmd lint DESIGN.md',
      'data-theme="dark"', 'prefers-color-scheme', '.hl', 'weight 500', 'bold', 'opacity', 'self-host', '44px', 'focus',
      'prefers-reduced-motion', '360', '390', '1440', 'sideways', 'bottom', 'Codex', 'exokernel',
    ];
    assert.deepEqual(must.filter((s) => !text.includes(s)), []);
  });
});

describe(README, () => {
  test('it says what this is, the standard, the install commands, the pipeline and the checks', () => {
    const text = docText(README);
    const must = [
      'Ālo Labs', 'Quiet dark', 'optimax.alolabs.dev', 'google-labs-code/design.md', 'DESIGN.md',
      '/plugin marketplace add alo-labs/agent-plugins', '/plugin install alo-design@alo-labs',
      'Claude Design', '@dsCard', 'Node.js 22', 'npm install', 'npm run build', 'npm test', 'npm run test:browser',
      'npx playwright install chromium', 'node e2e/server.mjs', 'css/alo-tokens.css', 'dist/tokens.dtcg.json',
      'dist/theme.tailwind.css', 'Hanken Grotesk', 'Geist Mono', 'SIL Open Font License', 'assets/fonts', 'MIT',
      'npx -p @google/design.md designmd lint DESIGN.md', 'node scripts/check-accent.mjs',
    ];
    assert.deepEqual(must.filter((s) => !text.includes(s)), []);
  });

  test('its table of contents names every top-level part of the repo', () => {
    const text = docText(README);
    const parts = ['DESIGN.md', 'DESIGN.dark.md', 'tokens/extensions.json', 'css/', 'assets/', 'templates/', 'previews/',
      'skills/alo-design/SKILL.md', 'scripts/', 'dist/', 'tests/', 'e2e/', '.claude-plugin/plugin.json'];
    assert.deepEqual(parts.filter((p) => !text.includes(`\`${p}`)), []);
  });

  test('it says the plugin is listed in the Ālo Labs marketplace, not that it is pending', () => {
    const text = docText(README);
    assert.equal(text.includes('is being added'), false);
    assert.equal(text.includes('Once it is listed'), false);
    assert.equal(text.includes('is listed in the Ālo Labs marketplace'), true);
  });
});

// Review fixes: the prose must say exactly what the code does.
const THEME_RULE = 'Nothing in the page CSS or scripts reads `prefers-color-scheme`; the favicon is the one exception.';
const DESIGNS = ['DESIGN.md', 'DESIGN.dark.md'];

describe('the prose matches the code', () => {
  for (const file of [...DESIGNS, SKILL, README]) {
    test(`${file}: states the prefers-color-scheme rule and its favicon exception`, () => {
      assert.ok(docText(file).includes(THEME_RULE), `${file} lacks: ${THEME_RULE}`);
    });
  }

  for (const file of DESIGNS) {
    const text = () => docText(file);
    test(`${file}: the rule appears in the Overview principles and in Do's and Don'ts`, () => {
      const overview = text().split('## Colors')[0];
      const dos = text().split("## Do's and Don'ts")[1] ?? '';
      assert.ok(overview.includes(THEME_RULE), 'Overview');
      assert.ok(dos.includes(THEME_RULE), "Do's and Don'ts");
      assert.doesNotMatch(text(), /Nothing reads `prefers-color-scheme`;/);
    });

    test(`${file}: the shadow is on frames and the search panel, not on frames only`, () => {
      assert.doesNotMatch(text(), /only shadow is on frames \(/);
      assert.match(text(), /shadow[^.\n]*frames[^.\n]*search panel/i);
    });

    test(`${file}: states the target rule: 44px for main controls, WCAG 2.2 AA 2.5.8 (24px) for inline text links`, () => {
      const t = text();
      assert.doesNotMatch(t, /Interactive targets are at least 44px/);
      assert.doesNotMatch(t, /every interactive target at least 44px/);
      for (const needle of ['44px', '2.5.8', '24px', '.btn--sm', '.copy', '.seg', '.doc-nav', '.doc-crumb', '.doc-toc', '.ver', '.pill']) {
        assert.ok(t.includes(needle), `${file} lacks "${needle}"`);
      }
    });
  }

  for (const file of DESIGNS) {
    test(`${file}: five accent tokens, the 3:1 large-text rule, and the highlight near-black in light, white in dark`, () => {
      const t = docText(file);
      assert.doesNotMatch(t, new RegExp(['four', 'accent tokens'].join(' ')));
      assert.match(t, /five accent tokens/);
      assert.match(t, /on-accent-large/);
      assert.match(t, /3:1/);
      assert.match(t, /near-black in light, white in dark/);
    });
  }

  test(`${SKILL}: names the five accent tokens, the on-accent-large token and the 3:1 rule`, () => {
    const t = docText(SKILL);
    for (const needle of ['five accent tokens', '--on-accent-large', '3:1', 'ten values (five per theme)']) {
      assert.ok(t.includes(needle), `SKILL lacks "${needle}"`);
    }
  });

  test(`${README}: the example accent JSON is the reference accent, five tokens per theme`, () => {
    const block = docText(README).match(/```json\n([\s\S]*?)\n```/);
    assert.ok(block, 'README has no JSON example');
    assert.deepEqual(JSON.parse(block[1]), {
      light: { 'accent-fill': '#F72585', 'on-accent': '#1A0610', 'on-accent-large': '#1A0610', accent: '#BC0261', 'accent-soft': 'rgba(247,37,133,.11)' },
      dark: { 'accent-fill': '#F72585', 'on-accent': '#1A0610', 'on-accent-large': '#FFFFFF', accent: '#FF689E', 'accent-soft': 'rgba(247,37,133,.13)' },
    });
  });

  test('both DESIGN files carry identical prose apart from the colour list and the opening line', () => {
    const prose = (f) => docText(f).replace(/^---\n[\s\S]*?\n---\n/, '').split('\n')
      .filter((l) => !/^- \*\*[\w ]+\*\* \(`[\w-]+`, #/.test(l) && !/^This file is the/.test(l)).join('\n');
    assert.equal(prose('DESIGN.dark.md'), prose('DESIGN.md'));
  });

  test(`${SKILL}: the target note matches the house: no main control is below 44px`, () => {
    const t = docText(SKILL);
    assert.doesNotMatch(t, /Some house classes are shorter than the 44px target/);
    assert.ok(t.includes('2.5.8'), 'names WCAG 2.2 AA 2.5.8');
  });

  test(`${README}: links LICENSE and does not say "as declared" or "as package.json states"`, () => {
    const t = docText(README);
    assert.match(t, /\[LICENSE\]\(LICENSE\)/);
    assert.doesNotMatch(t, /as declared|state\.\s*$|as `package\.json`/m);
    assert.doesNotMatch(t, /will not find the plugin/);
  });

  test('tests and scripts cite DESIGN.md, not a DESIGN-SYSTEM.md that does not exist', () => {
    const files = ['tests/components.test.js', 'scripts/build-tokens.mjs'];
    assert.deepEqual(files.filter((f) => read(f).includes('DESIGN-SYSTEM.md')), []);
  });

  test('scripts/build-tokens.mjs says the dist exports come from DESIGN.md (light) only', () => {
    assert.match(read('scripts/build-tokens.mjs').split('import')[0], /dist\/[\s\S]*DESIGN\.md \(light\) only/);
  });
});
