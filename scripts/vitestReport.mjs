#!/usr/bin/env node
// Reads the failing tests out of a Vitest JSON report (`--reporter=json`), for the verify summary.

import { readFileSync } from 'node:fs';
import path from 'node:path';

const FIRST_LINE = /^[^\n]*/;

/** The failing tests of a parsed report, as `{ file, name }`; a file that did not load is named too. */
export function failingTests(report, root = process.cwd()) {
  const failures = [];
  for (const result of report.testResults ?? []) {
    const file = path.relative(root, result.name).split(path.sep).join('/');
    const failed = (result.assertionResults ?? []).filter((test) => test.status === 'failed');
    for (const test of failed) failures.push({ file, name: test.fullName });
    if (result.status === 'failed' && failed.length === 0) {
      const reason = FIRST_LINE.exec(result.message ?? '')?.[0] ?? '';
      failures.push({ file, name: `(suite did not load) ${reason}`.trim() });
    }
  }
  return failures;
}

/** The failing tests in the report file at `reportPath`; none when it is missing or unreadable. */
export function readFailingTests(reportPath, root = process.cwd()) {
  try {
    return failingTests(JSON.parse(readFileSync(reportPath, 'utf8')), root);
  } catch {
    return [];
  }
}
