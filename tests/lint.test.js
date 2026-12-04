import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { FILES, lint } from './helpers.mjs';

describe('designmd lint', () => {
  for (const [theme, file] of Object.entries(FILES)) {
    test(`${theme}: ${file.split('/').pop()} has zero errors and zero warnings`, () => {
      const { status, report, stdout, stderr } = lint(file);
      assert.ok(report, `lint printed no JSON. stdout: ${stdout} stderr: ${stderr}`);
      const bad = report.findings.filter((f) => f.severity === 'error' || f.severity === 'warning');
      assert.deepEqual(bad, [], `findings:\n${JSON.stringify(bad, null, 2)}`);
      assert.equal(report.summary.errors, 0);
      assert.equal(report.summary.warnings, 0);
      assert.equal(status, 0, 'designmd lint must exit 0');
    });
  }
});
