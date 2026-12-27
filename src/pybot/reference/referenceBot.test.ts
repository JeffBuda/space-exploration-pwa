import { describe, expect, it } from 'vitest';
import { checkSource } from '../check/check';
import { REFERENCE_BOT_SOURCE } from './referenceBot';

describe('Phase 5 reference script (S5-1)', () => {
  it('passes PyBot v1 Check with zero diagnostics', () => {
    const checked = checkSource(REFERENCE_BOT_SOURCE);
    expect(checked.ok ? [] : checked.diagnostics).toEqual([]);
  });
});
