import { describe, expect, it } from 'vitest';
import { GAME_CONSTANTS } from '@/engine/constants';
import {
  IDENTITY_PROJECTION,
  clampZoom,
  createProjection,
  glyphScaleFor,
  zoomAround,
} from './mapProjection';

const { MIN_MAP_ZOOM, MAX_MAP_ZOOM, MAP_GLYPH_MIN_SCALE, MAP_GLYPH_MAX_SCALE } = GAME_CONSTANTS;

describe('createProjection', () => {
  it('scales canvas positions by zoom and offsets them by the pan', () => {
    const p = createProjection({ x: 10, y: -20, scale: 2 });
    expect(p.project({ x: 5, y: 7 })).toEqual({ x: 20, y: -6 });
  });

  it('spacing between two stars grows linearly with zoom', () => {
    const gap = (scale: number) => {
      const p = createProjection({ x: 0, y: 0, scale });
      return p.project({ x: 72, y: 0 }).x - p.project({ x: 0, y: 0 }).x;
    };
    expect(gap(0.5)).toBe(36);
    expect(gap(1)).toBe(72);
    expect(gap(3)).toBe(216);
  });

  it('identity projection leaves canvas px untouched at natural glyph size', () => {
    expect(IDENTITY_PROJECTION.project({ x: 3, y: 4 })).toEqual({ x: 3, y: 4 });
    expect(IDENTITY_PROJECTION.glyphScale).toBe(1);
  });
});

describe('glyphScaleFor', () => {
  it('is 1 at 1.0x and clamped to the legible band at every extreme', () => {
    expect(glyphScaleFor(1)).toBe(1);
    expect(glyphScaleFor(MIN_MAP_ZOOM)).toBe(MAP_GLYPH_MIN_SCALE);
    expect(glyphScaleFor(MAX_MAP_ZOOM)).toBe(MAP_GLYPH_MAX_SCALE);
  });

  it('never exceeds the band across the whole zoom range', () => {
    for (let z = MIN_MAP_ZOOM; z <= MAX_MAP_ZOOM; z += 0.05) {
      const g = glyphScaleFor(z);
      expect(g).toBeGreaterThanOrEqual(MAP_GLYPH_MIN_SCALE);
      expect(g).toBeLessThanOrEqual(MAP_GLYPH_MAX_SCALE);
    }
  });
});

describe('clampZoom / zoomAround', () => {
  it('clamps to the zoom range', () => {
    expect(clampZoom(0)).toBe(MIN_MAP_ZOOM);
    expect(clampZoom(99)).toBe(MAX_MAP_ZOOM);
    expect(clampZoom(1.5)).toBe(1.5);
  });

  it('keeps the anchor point fixed on screen', () => {
    const before = { x: 30, y: 40, scale: 1 };
    const anchor = { x: 200, y: 150 };
    const after = zoomAround(before, 2.5, anchor);
    const canvasUnderAnchor = { x: (anchor.x - before.x) / 1, y: (anchor.y - before.y) / 1 };
    expect(after.x + canvasUnderAnchor.x * after.scale).toBeCloseTo(anchor.x);
    expect(after.y + canvasUnderAnchor.y * after.scale).toBeCloseTo(anchor.y);
  });

  it('lets a vast chart lower the floor, and still caps at the maximum', () => {
    expect(clampZoom(0.0005, 0.0004)).toBe(0.0005);
    expect(clampZoom(0.0001, 0.0004)).toBe(0.0004);
    expect(clampZoom(99, 0.0004)).toBe(MAX_MAP_ZOOM);
    const out = zoomAround({ x: 0, y: 0, scale: 0.01 }, 0.0006, { x: 0, y: 0 }, 0.0005);
    expect(out.scale).toBe(0.0006);
    expect(zoomAround({ x: 0, y: 0, scale: 0.01 }, 0.0001, { x: 0, y: 0 }, 0.0005).scale).toBe(
      0.0005
    );
  });

  it('clamps the requested scale before anchoring', () => {
    expect(zoomAround({ x: 0, y: 0, scale: 1 }, 50, { x: 0, y: 0 }).scale).toBe(MAX_MAP_ZOOM);
  });
});
