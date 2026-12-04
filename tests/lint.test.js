import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { FILES, lint } from './helpers.mjs';

// The dark file reports exactly one warning, and it is expected. The highlight is display text (42 to 76px), so
// WCAG's large-text minimum of 3:1 applies, and scripts/check-accent.mjs enforces it (on-accent-large on accent-fill
// is 3.78:1 in dark, which passes 3:1). The linter's contrast-ratio rule applies 4.5:1 to every component pair and does
// not model text size, so it reports this one pair. The match is exact: any other warning, and any error, still fails.
const DARK_LARGE_TEXT_WARNING = {
  severity: 'warning',
  path: 'components.highlight',
  rule: 'contrast-ratio',
  message: 'textColor (#ffffff) on backgroundColor (#f72585) has contrast ratio 3.78:1, below WCAG AA minimum of 4.5:1.',
};

const CASES = [
  { theme: 'light', file: FILES.light, expected: [], what: 'has zero errors and zero warnings' },
  { theme: 'dark', file: FILES.dark, expected: [DARK_LARGE_TEXT_WARNING], what: 'has zero errors and only the one expected large-text warning' },
];

describe('designmd lint', () => {
  for (const { theme, file, expected, what } of CASES) {
    test(`${theme}: ${file.split('/').pop()} ${what}`, () => {
      const { status, report, stdout, stderr } = lint(file);
      assert.ok(report, `lint printed no JSON. stdout: ${stdout} stderr: ${stderr}`);
      const bad = report.findings.filter((f) => f.severity === 'error' || f.severity === 'warning');
      assert.deepEqual(bad, expected, `findings:\n${JSON.stringify(bad, null, 2)}`);
      assert.equal(report.summary.errors, 0);
      assert.equal(report.summary.warnings, expected.length);
      assert.equal(status, 0, 'designmd lint must exit 0');
    });
  }
});
