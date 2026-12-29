import { describe, expect, it } from 'vitest';
import { withMinHeap } from './runVitest.mjs';

describe('withMinHeap', () => {
  it('sets a 4 GB heap when NODE_OPTIONS is empty or missing', () => {
    expect(withMinHeap('')).toBe('--max-old-space-size=4096');
    expect(withMinHeap(undefined)).toBe('--max-old-space-size=4096');
  });

  it('keeps the other options and adds the heap', () => {
    expect(withMinHeap('--enable-source-maps')).toBe(
      '--enable-source-maps --max-old-space-size=4096'
    );
  });

  it('raises a smaller heap to 4 GB, once', () => {
    expect(withMinHeap('--max-old-space-size=2048 --trace-warnings')).toBe(
      '--trace-warnings --max-old-space-size=4096'
    );
    expect(withMinHeap('--max_old_space_size=512')).toBe('--max-old-space-size=4096');
  });

  it('leaves a heap that is already large enough alone', () => {
    expect(withMinHeap('--max-old-space-size=8192')).toBe('--max-old-space-size=8192');
    expect(withMinHeap('--max-old-space-size=4096')).toBe('--max-old-space-size=4096');
  });

  it('takes the floor as an argument', () => {
    expect(withMinHeap('', 6144)).toBe('--max-old-space-size=6144');
  });
});
