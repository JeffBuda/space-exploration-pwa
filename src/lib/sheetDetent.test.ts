import { describe, expect, it } from 'vitest';
import { DETENT_DRAG_THRESHOLD_PX, nextDetentAfterDrag } from './sheetDetent';

describe('nextDetentAfterDrag', () => {
  it('opens the sheet on a drag up and keeps an open one open', () => {
    expect(nextDetentAfterDrag('peek', -DETENT_DRAG_THRESHOLD_PX)).toBe('expanded');
    expect(nextDetentAfterDrag('expanded', -80)).toBe('expanded');
  });

  it('folds an expanded sheet on a drag down and closes a peeking one', () => {
    expect(nextDetentAfterDrag('expanded', DETENT_DRAG_THRESHOLD_PX)).toBe('peek');
    expect(nextDetentAfterDrag('peek', DETENT_DRAG_THRESHOLD_PX)).toBe('closed');
  });

  it('ignores a wobble shorter than the threshold', () => {
    const wobble = DETENT_DRAG_THRESHOLD_PX - 1;
    expect(nextDetentAfterDrag('peek', wobble)).toBe('peek');
    expect(nextDetentAfterDrag('expanded', -wobble)).toBe('expanded');
    expect(nextDetentAfterDrag('peek', 0)).toBe('peek');
  });
});
