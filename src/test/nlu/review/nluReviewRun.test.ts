import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseReviewFile } from './nluReviewLine';
import { buildNluReviewReport, formatNluReviewReport } from './nluReviewReport';

function requiredPath(name: string): string {
  const value = process.env[name];
  if (value === undefined) throw new Error(`${name} must name a file`);
  return value;
}

/** `npm run nlu:review -- <file>` sets both variables. An ordinary test run skips this block. */
describe.runIf(process.env.NLU_REVIEW_FILE !== undefined)('NLU review run', () => {
  it('writes the report for the reviewed utterances to the report file', () => {
    const reviews = parseReviewFile(readFileSync(requiredPath('NLU_REVIEW_FILE'), 'utf8'));
    const report = formatNluReviewReport(buildNluReviewReport(reviews));
    const reportPath = requiredPath('NLU_REVIEW_OUT');
    mkdirSync(dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, report);
    expect(report).toContain('# NLU review report');
  });
});
