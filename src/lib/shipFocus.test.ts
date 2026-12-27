import { describe, expect, it } from 'vitest';
import { MAP_ZOOM_TIER_START } from '@/lib/mapZoomTier';
import { centerOnPoint, focalPoint, isCentred, shipFocusStepFor } from './shipFocus';

const at = (x: number, y: number, scale: number) => ({ x, y, scale });
const CENTRED = at(200, 300, 1);

describe('shipFocusStepFor', () => {
  it('re-centres first when the ship is off its centred spot', () => {
    expect(shipFocusStepFor(at(260, 300, 1), CENTRED, true)).toBe('recenter');
    expect(shipFocusStepFor(at(200, 330, 1), CENTRED, false)).toBe('recenter');
  });

  it('counts a small drift as centred', () => {
    expect(shipFocusStepFor(at(205, 304, 1), CENTRED, true)).not.toBe('recenter');
  });

  it('then zooms in to the system while parked and shallower than the deep tier', () => {
    expect(shipFocusStepFor(CENTRED, CENTRED, true)).toBe('orbit');
    expect(shipFocusStepFor(at(200, 300, MAP_ZOOM_TIER_START.deep - 0.1), CENTRED, true)).toBe(
      'orbit'
    );
  });

  it('rests once centred at the deep tier', () => {
    expect(shipFocusStepFor(at(200, 300, MAP_ZOOM_TIER_START.deep), CENTRED, true)).toBe('locked');
  });

  it('never offers the system orbit mid-lane', () => {
    expect(shipFocusStepFor(CENTRED, CENTRED, false)).toBe('locked');
  });

  it('rests when the ship has no position', () => {
    expect(shipFocusStepFor(CENTRED, null, true)).toBe('locked');
  });
});

describe('focalPoint', () => {
  it('is the middle of the width and 45% down the height', () => {
    expect(focalPoint({ width: 400, height: 600 })).toEqual({ x: 200, y: 270 });
  });

  it('is the spot a centred point lands on, whatever the zoom', () => {
    const size = { width: 400, height: 600 };
    const point = { x: 10, y: -20 };
    const { x, y, scale } = centerOnPoint(point, 3, size);
    expect({ x: x + point.x * scale, y: y + point.y * scale }).toEqual(focalPoint(size));
  });
});

describe('centerOnPoint', () => {
  it('puts the point at the middle of the width and 45% down the height', () => {
    expect(centerOnPoint({ x: 10, y: -20 }, 2, { width: 400, height: 600 })).toEqual({
      x: 180,
      y: 310,
      scale: 2,
    });
  });
});

describe('isCentred', () => {
  it('allows a few px of drift and no more', () => {
    expect(isCentred(at(205, 304, 1), CENTRED)).toBe(true);
    expect(isCentred(at(200, 313, 1), CENTRED)).toBe(false);
  });
});
