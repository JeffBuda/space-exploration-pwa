import { describe, expect, it } from 'vitest';
import { MAP_LENS_OPTIONS, parseMapLens } from './mapLens';

describe('parseMapLens', () => {
  it('accepts every lens in the options and nothing else', () => {
    for (const { value } of MAP_LENS_OPTIONS) expect(parseMapLens(value)).toBe(value);
    expect(parseMapLens('')).toBeNull();
    expect(parseMapLens('heat')).toBeNull();
  });
});
