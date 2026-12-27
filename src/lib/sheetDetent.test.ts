import { describe, expect, it } from 'vitest';
import { DETENT_DRAG_THRESHOLD_PX, nextDetentAfterDrag, toggledDetent } from './sheetDetent';

const FAR = DETENT_DRAG_THRESHOLD_PX;

describe('nextDetentAfterDrag', () => {
  it('expands on a drag up from the peek', () => {
    expect(nextDetentAfterDrag('peek', -FAR)).toBe('expanded');
  });

  it('folds an expanded sheet to its peek on a drag down', () => {
    expect(nextDetentAfterDrag('expanded', FAR)).toBe('peek');
  });

  it('closes a peek on a drag down', () => {
    expect(nextDetentAfterDrag('peek', FAR)).toBe('close');
  });

  it('leaves the detent alone for a drag shorter than the threshold', () => {
    expect(nextDetentAfterDrag('peek', FAR - 1)).toBe('peek');
    expect(nextDetentAfterDrag('expanded', -(FAR - 1))).toBe('expanded');
  });

  it('stays expanded on a drag up from expanded', () => {
    expect(nextDetentAfterDrag('expanded', -FAR * 3)).toBe('expanded');
  });
});

describe('toggledDetent', () => {
  it('swaps peek and expanded', () => {
    expect(toggledDetent('peek')).toBe('expanded');
    expect(toggledDetent('expanded')).toBe('peek');
  });
});
