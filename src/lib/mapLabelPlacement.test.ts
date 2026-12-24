import { describe, expect, it } from 'vitest';
import { lyToCanvasPx } from '@/engine/constants';
import {
  canvasPointOf,
  nearestNeighbourLY,
  nearestToCenter,
  placeLabels,
  textWidthPx,
  type LabelBox,
} from './mapLabelPlacement';

const box = (id: string, x0: number, y0: number, x1: number, y1: number): LabelBox => ({
  id,
  x0,
  y0,
  x1,
  y1,
});

describe('placeLabels', () => {
  it('keeps every label when none overlap', () => {
    const kept = placeLabels([box('a', 0, 0, 10, 10), box('b', 50, 0, 60, 10)]);
    expect([...kept]).toEqual(['a', 'b']);
  });

  it('drops the lower-priority label of an overlapping pair', () => {
    const kept = placeLabels([box('a', 0, 0, 40, 10), box('b', 20, 5, 60, 15)]);
    expect([...kept]).toEqual(['a']);
  });

  it('treats a label inside the gap margin as overlapping', () => {
    const kept = placeLabels([box('a', 0, 0, 10, 10), box('b', 11, 0, 20, 10)]);
    expect([...kept]).toEqual(['a']);
  });

  it('never keeps two overlapping boxes, whatever the order', () => {
    const boxes = Array.from({ length: 30 }, (_, i) =>
      box(`b${i}`, (i * 7) % 50, (i * 13) % 40, ((i * 7) % 50) + 24, ((i * 13) % 40) + 12)
    );
    const kept = placeLabels(boxes).values();
    const keptBoxes = boxes.filter((b) => new Set(kept).has(b.id));
    for (const a of keptBoxes) {
      for (const b of keptBoxes.filter((other) => other.id !== a.id)) {
        const apart = a.x1 + 3 <= b.x0 || b.x1 + 3 <= a.x0 || a.y1 + 3 <= b.y0 || b.y1 + 3 <= a.y0;
        expect(apart).toBe(true);
      }
    }
  });
});

describe('textWidthPx', () => {
  it('is the character count times the glyph width', () => {
    expect(textWidthPx('Fe Au', 6)).toBe(30);
  });
});

describe('nearestNeighbourLY', () => {
  const node = (id: string, x: number, y: number) => ({ id, x, y }) as never;
  it('measures to the closest other star', () => {
    const result = nearestNeighbourLY([node('a', 0, 0), node('b', 3, 4), node('c', 0, 10)]);
    expect(result.a).toBe(5);
    expect(result.b).toBe(5);
    expect(result.c).toBeCloseTo(Math.hypot(3, 6));
  });

  it('is Infinity for a lone star', () => {
    expect(nearestNeighbourLY([node('a', 0, 0)]).a).toBe(Infinity);
  });
});

describe('nearestToCenter', () => {
  it('picks the closest point, or null when there are none', () => {
    const points = [
      { id: 'far', at: { x: 100, y: 100 } },
      { id: 'near', at: { x: 12, y: 9 } },
    ];
    expect(nearestToCenter(points, { x: 10, y: 10 })).toBe('near');
    expect(nearestToCenter([], { x: 0, y: 0 })).toBeNull();
  });
});

describe('canvasPointOf', () => {
  it('converts light-years to canvas px', () => {
    expect(canvasPointOf({ x: 2, y: -1 })).toEqual({ x: lyToCanvasPx(2), y: lyToCanvasPx(-1) });
  });
});
