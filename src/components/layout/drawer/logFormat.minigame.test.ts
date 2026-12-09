/** The Log text of every Jammer result, read through the def's presentation. */
import { describe, expect, it } from 'vitest';
import { minigameLogOf } from '@/game/minigamePresentation';
import { formatLogEntry, type LogNames, type RawLogEntry } from './logFormat';

const NAMES: LogNames = {
  system: (id) => ({ sol: 'Sol', arc: 'Arcturus' })[id] ?? id,
  body: (id) => id,
  minigameLog: minigameLogOf,
};

const HOP = { locationId: 'sol', selectedBodyId: null, hopFromId: 'sol', hopToId: 'arc' };
const RUN = { kind: 'SIGNAL_JAMMER', key: 'k', attempt: 1 };

const entry = (overrides: Partial<RawLogEntry>): RawLogEntry => ({
  timestampMs: 1,
  fromPhase: 'MINIGAME',
  toPhase: 'MINIGAME',
  action: undefined,
  context: HOP,
  ...overrides,
});

const submitted = (won: boolean) =>
  formatLogEntry(
    entry({
      action: { type: 'MINIGAME_SUBMIT', payload: { kind: 'SIGNAL_JAMMER', events: 3, steps: 90 } },
      toPhase: won ? 'IN_TRANSIT' : 'PIRATE_LOSS',
      stateDiff: {
        minigames: { prev: { active: RUN }, next: { active: null, lastResult: { won } } },
      },
    }),
    NAMES
  );

const rolled = (roll: number, succeeded: boolean) =>
  formatLogEntry(
    entry({
      action: { type: 'MINIGAME_ASSIST' },
      stateDiff: {
        minigames: {
          prev: { active: RUN },
          next: { active: null, lastAssist: { roll, threshold: 50, succeeded } },
        },
      },
    }),
    NAMES
  );

describe('Jammer log text', () => {
  it('says the ambush began, with the destination', () => {
    const began = formatLogEntry(
      entry({
        fromPhase: 'IN_TRANSIT',
        action: { type: 'TICK', payload: { deltaSeconds: 1 } },
        stateDiff: { minigames: { prev: { active: null }, next: { active: RUN } } },
      }),
      NAMES
    );
    expect(began).toMatchObject({
      message: 'Pirates intercepted you on the way to Arcturus',
      category: 'pirates',
    });
  });

  it('says whether the signal was jammed', () => {
    expect(submitted(true)).toMatchObject({
      message: 'Jammed the pirate signal',
      category: 'pirates',
    });
    expect(submitted(false)?.message).toBe('The jammer failed; pirates closed in');
  });

  it('says what the d100 meant', () => {
    expect(rolled(73, true)).toMatchObject({
      message: 'Rolled d100: 73 (needed 50+), the pirates let you go',
      category: 'pirates',
    });
    expect(rolled(12, false)?.message).toBe(
      'Rolled d100: 12 (needed 50+), the pirates breached the hold'
    );
  });

  it('says the hop resumes after a win that no action in the Log explains', () => {
    const resumed = formatLogEntry(
      entry({
        action: { type: 'SET_JAMMER_TUNING', payload: { comboTier: 3 } },
        toPhase: 'IN_TRANSIT',
        stateDiff: { minigames: { prev: { active: RUN }, next: { active: null } } },
      }),
      NAMES
    );
    expect(resumed?.message).toBe('Evaded the pirates, resuming the hop to Arcturus');
  });

  it('falls back to neutral lines for an entry that names no game', () => {
    const bare = (action: RawLogEntry['action'], toPhase = 'IN_TRANSIT') =>
      formatLogEntry(entry({ action, toPhase }), NAMES)?.message;
    expect(bare({ type: 'MINIGAME_SUBMIT', payload: {} })).toBe('A minigame ended');
    expect(bare({ type: 'MINIGAME_ASSIST' })).toBe('Rolled the d100');
    expect(
      formatLogEntry(
        entry({ fromPhase: 'IN_TRANSIT', action: { type: 'TICK', payload: {} } }),
        NAMES
      )?.message
    ).toBe('A minigame began');
  });
});
