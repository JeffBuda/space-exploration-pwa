import { describe, expect, it } from 'vitest';
import type { PendingMinigameResult } from '@/engine/minigames/minigame.types';
import { minigameResultView } from './minigameResultView';

function pending(overrides: Partial<PendingMinigameResult> = {}): PendingMinigameResult {
  return {
    result: {
      kind: 'SOLDIERING_CIRCUIT',
      context: 'lane',
      won: true,
      finalMode: 'WON',
    },
    outcome: {},
    ...overrides,
  };
}

describe('minigameResultView', () => {
  it('words a practice win with the return to its origin screen', () => {
    const view = minigameResultView(pending({ practice: { origin: 'STAR_SYSTEM_HUB' } }));
    expect(view.title).toBe('Soldiering');
    expect(view.headline).toBe('Soldiering: you made it.');
    expect(view.tone).toBe('success');
    expect(view.detail).toBe(
      'Practice run — nothing was spent or applied. Continue returns you to the star system hub.'
    );
  });

  it('words a live loss as settling the result', () => {
    const view = minigameResultView(
      pending({ result: { kind: 'SIGNAL_JAMMER', context: 'lane', won: false, finalMode: 'LOST' } })
    );
    expect(view.headline).toBe('Pirate Ambush: not this time.');
    expect(view.tone).toBe('danger');
    expect(view.detail).toBe('Continue settles this result.');
  });

  it('calls out a d100-decided run and a faulted game', () => {
    const assisted = minigameResultView(
      pending({
        outcome: { assisted: true },
        practice: { origin: 'SPACEPORT_WELCOME' },
      })
    );
    expect(assisted.headline).toBe('Soldiering: you made it, by d100 roll.');
    expect(assisted.detail).toContain('the spaceport');

    const faulted = minigameResultView(
      pending({
        result: { kind: 'SOLDIERING_CIRCUIT', context: 'lane', won: false, finalMode: 'FAULT' },
        outcome: { assisted: true },
      })
    );
    expect(faulted.headline).toBe("Soldiering couldn't run — the d100 assist decided.");
    expect(faulted.tone).toBe('caution');
  });

  it('falls back gracefully for an unknown game or origin', () => {
    const view = minigameResultView(
      pending({
        result: { kind: 'SIGNAL_JAMMER', context: 'lane', won: true, finalMode: 'WON' },
        practice: { origin: 'SOMEWHERE_ELSE' },
      })
    );
    expect(view.detail).toContain('the screen you came from');
    const unknown = minigameResultView(
      pending({
        result: { kind: 'NOPE', context: 'lane', won: true, finalMode: 'WON' } as never,
      })
    );
    expect(unknown.title).toBe('NOPE');
  });
});
