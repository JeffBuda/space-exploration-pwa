import { describe, expect, it } from 'vitest';
import {
  bodySelection,
  selectedBodyId,
  selectedSystemId,
  selectionKey,
  systemSelection,
} from './mapSelection';

describe('mapSelection', () => {
  it('names the system a selection sits in, or none', () => {
    expect(selectedSystemId(null)).toBeNull();
    expect(selectedSystemId(systemSelection('vega'))).toBe('vega');
    expect(selectedSystemId(bodySelection('sol', 'terra'))).toBe('sol');
  });

  it('names the body a body selection holds, and no body for a star or nothing', () => {
    expect(selectedBodyId(bodySelection('sol', 'terra'))).toBe('terra');
    expect(selectedBodyId(systemSelection('sol'))).toBeNull();
    expect(selectedBodyId(null)).toBeNull();
  });

  it('gives each target its own key', () => {
    const keys = [
      selectionKey(systemSelection('sol')),
      selectionKey(systemSelection('vega')),
      selectionKey(bodySelection('sol', 'terra')),
      selectionKey(bodySelection('sol', 'luna')),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('keeps the same key for the same target', () => {
    expect(selectionKey(bodySelection('sol', 'terra'))).toBe(
      selectionKey(bodySelection('sol', 'terra'))
    );
  });
});
