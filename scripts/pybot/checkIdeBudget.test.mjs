import { describe, expect, it } from 'vitest';
import { SOFT_BUDGET_BYTES, summarizeIdeBundle } from './check-ide-budget.mjs';

describe('PyBotIDE soft size budget', () => {
  it('is within budget at exactly the soft limit and over it one byte later', () => {
    const atLimit = summarizeIdeBundle([{ path: 'assets/app.js', gzipBytes: SOFT_BUDGET_BYTES }]);
    const overLimit = summarizeIdeBundle([
      { path: 'assets/app.js', gzipBytes: SOFT_BUDGET_BYTES + 1 },
    ]);
    expect(atLimit.overSoftBudget).toBe(false);
    expect(overLimit.overSoftBudget).toBe(true);
  });

  it('counts only JavaScript and CSS files', () => {
    const summary = summarizeIdeBundle([
      { path: 'assets/app.js', gzipBytes: 1000 },
      { path: 'assets/app.css', gzipBytes: 200 },
      { path: 'index.html', gzipBytes: 5000 },
      { path: 'assets/app.js.map', gzipBytes: 9000 },
    ]);
    expect(summary.totalBytes).toBe(1200);
    expect(summary.files).toEqual(['assets/app.js', 'assets/app.css']);
  });

  it('reports a zero total for an empty build', () => {
    expect(summarizeIdeBundle([])).toEqual({
      totalBytes: 0,
      overSoftBudget: false,
      files: [],
    });
  });
});
