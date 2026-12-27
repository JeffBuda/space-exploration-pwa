import { describe, expect, it } from 'vitest';
import { withSafetyAndHintsRemoved } from './saveMigrations.retiredWorldFields';

const oldSave = {
  credits: 5,
  universeNodes: {
    sol: { id: 'sol', name: 'Sol', safety: 'Safe', resourceHints: ['Fe'], hasSpaceport: true },
  },
  universeBodies: {
    sol: [
      { id: 'earth', safety: 'Safe', resourceHints: ['Fe'], minableElements: ['Fe'] },
      { id: 'rock', safety: 'Unsafe', resourceHints: [], minableElements: [] },
    ],
  },
};

describe('withSafetyAndHintsRemoved', () => {
  it('strips the retired fields from every system and body and keeps the rest', () => {
    expect(withSafetyAndHintsRemoved(oldSave)).toEqual({
      credits: 5,
      universeNodes: { sol: { id: 'sol', name: 'Sol', hasSpaceport: true } },
      universeBodies: {
        sol: [
          { id: 'earth', minableElements: ['Fe'] },
          { id: 'rock', minableElements: [] },
        ],
      },
    });
  });

  it('leaves a save without a world, and a non-object, as it is', () => {
    expect(withSafetyAndHintsRemoved({ credits: 1 })).toEqual({
      credits: 1,
      universeNodes: undefined,
      universeBodies: undefined,
    });
    expect(withSafetyAndHintsRemoved(null)).toBeNull();
    expect(withSafetyAndHintsRemoved('save')).toBe('save');
  });

  it('keeps entries that are not records or lists untouched', () => {
    const odd = { universeNodes: { a: 3 }, universeBodies: { a: 'none' } };
    expect(withSafetyAndHintsRemoved(odd)).toEqual(odd);
  });
});
