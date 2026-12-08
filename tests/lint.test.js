import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { FILES, lint } from './helpers.mjs';

// Both files lint clean. With the magenta house accent (#B5179E), white text on accent-fill is 5.86:1, so the headline
// highlight passes the linter's flat 4.5:1 in both themes (it used to warn in dark under the old hot-pink fill). The
// match is exact: any warning or error fails.
const CASES = [
  { theme: 'light', file: FILES.light, expected: [], what: 'has zero errors and zero warnings' },
  { theme: 'dark', file: FILES.dark, expected: [], what: 'has zero errors and zero warnings' },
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
