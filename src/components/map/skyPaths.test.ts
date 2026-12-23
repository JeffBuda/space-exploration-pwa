import { describe, expect, it } from 'vitest';
import type { BackdropSpeck } from '@/engine/sectorBackdrop';
import { batchSpecks } from './skyPaths';

const identity = (x: number, y: number) => ({ x, y });

const speck = (over: Partial<BackdropSpeck> = {}): BackdropSpeck => ({
  x: 1,
  y: 2,
  radiusPx: 0.4,
  opacity: 0.1,
  tint: 0,
  ...over,
});

describe('batchSpecks', () => {
  it('returns no batches for no specks', () => {
    expect(batchSpecks([], identity)).toEqual([]);
  });

  it('draws every speck as a filled circle in its batch, at its projected position', () => {
    const batches = batchSpecks([speck({ x: 3, y: 4 }), speck({ x: 5, y: 6 })], identity);
    expect(batches).toHaveLength(1);
    expect(batches[0].d.match(/M/g)).toHaveLength(2);
    expect(batches[0].d.startsWith('M2.6 4a')).toBe(true);
  });

  it('splits specks by tint, size and brightness into separate paths', () => {
    const batches = batchSpecks(
      [speck({ tint: 0 }), speck({ tint: 1 }), speck({ radiusPx: 0.8 }), speck({ opacity: 0.4 })],
      identity
    );
    expect(batches).toHaveLength(4);
    expect(new Set(batches.map((b) => b.key)).size).toBe(4);
  });

  it('gives each size its own radius', () => {
    const [small, large] = batchSpecks([speck(), speck({ radiusPx: 0.8 })], identity).sort(
      (a, b) => a.radiusPx - b.radiusPx
    );
    expect(small.radiusPx).toBeLessThan(large.radiusPx);
  });

  it('quantises brightness to a few fixed levels', () => {
    const levels = new Set(
      batchSpecks(
        [0.08, 0.15, 0.2, 0.3, 0.45].map((opacity) => speck({ opacity })),
        identity
      ).map((b) => b.opacity)
    );
    expect(levels.size).toBeLessThanOrEqual(3);
  });
});
