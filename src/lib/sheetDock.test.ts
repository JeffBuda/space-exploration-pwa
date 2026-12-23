import { describe, expect, it } from 'vitest';
import { SHEET_GUTTER_CLASS, SHEET_WIDTH_CLASS, sheetWidthPx } from './sheetDock';

describe('sheetWidthPx', () => {
  it('is 28rem on a wide stage and 48% of a narrow one', () => {
    expect(sheetWidthPx(1600)).toBe(448);
    expect(sheetWidthPx(800)).toBeCloseTo(384);
  });

  it('matches the width the sheet and its gutter classes ask for', () => {
    for (const cls of [SHEET_WIDTH_CLASS, SHEET_GUTTER_CLASS]) {
      expect(cls).toContain('min(28rem,48%)');
    }
  });
});
