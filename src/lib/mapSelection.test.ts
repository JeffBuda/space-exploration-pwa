import { describe, expect, it } from 'vitest';
import {
  selectedBodyIdIn,
  selectionKey,
  selectionSystemId,
  type MapSelection,
} from './mapSelection';

const STAR: MapSelection = { kind: 'system', systemId: 'vega' };
const BODY: MapSelection = { kind: 'body', systemId: 'sol', bodyId: 'terra' };

describe('selectionKey', () => {
  it('differs per target so a new pick remounts the sheet', () => {
    expect(selectionKey(STAR)).toBe('system:vega');
    expect(selectionKey(BODY)).toBe('body:sol:terra');
    expect(selectionKey({ kind: 'body', systemId: 'sol', bodyId: 'luna' })).not.toBe(
      selectionKey(BODY)
    );
  });
});

describe('selectionSystemId', () => {
  it('names the star of a star or a body, and nothing without a pick', () => {
    expect(selectionSystemId(STAR)).toBe('vega');
    expect(selectionSystemId(BODY)).toBe('sol');
    expect(selectionSystemId(null)).toBeNull();
  });
});

describe('selectedBodyIdIn', () => {
  it('reads the body only inside its own system', () => {
    expect(selectedBodyIdIn(BODY, 'sol')).toBe('terra');
    expect(selectedBodyIdIn(BODY, 'vega')).toBeNull();
  });

  it('is null for a star pick or no pick', () => {
    expect(selectedBodyIdIn(STAR, 'vega')).toBeNull();
    expect(selectedBodyIdIn(null, 'sol')).toBeNull();
  });
});
