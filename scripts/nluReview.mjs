#!/usr/bin/env node
// `npm run nlu:review -- <reviews.jsonl> [report.md]`: scores reviewed utterances with the real
// StarBot pipeline and writes a Markdown report. It reads one local file and sends nothing out.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [reviewFile, reportArg = 'artifacts/nlu-review/report.md'] = process.argv.slice(2);
if (reviewFile === undefined) {
  console.error('Usage: npm run nlu:review -- <reviews.jsonl> [report.md]');
  process.exit(2);
}

const reportFile = resolve(reportArg);
const result = spawnSync(
  process.execPath,
  ['node_modules/vitest/vitest.mjs', 'run', 'src/test/nlu/review/nluReviewRun.test.ts'],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      NLU_REVIEW_FILE: resolve(reviewFile),
      NLU_REVIEW_OUT: reportFile,
    },
  }
);
if (result.status !== 0) process.exit(result.status ?? 1);
process.stdout.write(readFileSync(reportFile, 'utf8'));
