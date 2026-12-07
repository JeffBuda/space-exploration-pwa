import { describe, expect, it, vi } from 'vitest';
import { resetDisplacedScroll, type ScrollableNode } from './viewportReset';

function node(scrollTop: number, scrollLeft: number, parent: ScrollableNode | null) {
  return { scrollTop, scrollLeft, parentElement: parent };
}

describe('resetDisplacedScroll', () => {
  it('scrolls the window to the origin even without an anchor', () => {
    const scrollTo = vi.fn();
    resetDisplacedScroll(null, { scrollTo });
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('zeroes displaced scroll on every ancestor but not on the anchor itself', () => {
    const root = node(40, 0, null);
    const drawer = node(12, 6, root);
    const anchor = node(9, 9, drawer);
    resetDisplacedScroll(anchor, { scrollTo: vi.fn() });
    expect(root).toMatchObject({ scrollTop: 0, scrollLeft: 0 });
    expect(drawer).toMatchObject({ scrollTop: 0, scrollLeft: 0 });
    expect(anchor).toMatchObject({ scrollTop: 9, scrollLeft: 9 });
  });

  it('only writes nodes that are actually displaced', () => {
    const writes: string[] = [];
    const clean = {
      get scrollTop() {
        return 0;
      },
      set scrollTop(_value: number) {
        writes.push('top');
      },
      get scrollLeft() {
        return 0;
      },
      set scrollLeft(_value: number) {
        writes.push('left');
      },
      parentElement: null,
    };
    resetDisplacedScroll(node(0, 0, clean), { scrollTo: vi.fn() });
    expect(writes).toEqual([]);
  });
});
