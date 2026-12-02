import { describe, it, expect } from 'vitest';
import { formatLogEntry, type RawLogEntry } from './logFormat';

function raw(overrides: Partial<RawLogEntry> = {}): RawLogEntry {
  return {
    timestampMs: 1_000,
    fromPhase: 'STAR_SYSTEM_HUB',
    toPhase: 'ORBITING_BODY',
    action: undefined,
    ...overrides,
  };
}

describe('formatLogEntry', () => {
  it('maps undefined action to a generic transition row', () => {
    expect(formatLogEntry(raw())).toEqual({
      timestamp: 1_000,
      phase: 'STAR_SYSTEM_HUB → ORBITING_BODY',
      message: 'Transition',
    });
  });

  it('humanizes known actions with their payload', () => {
    expect(
      formatLogEntry(raw({ action: { type: 'SELECT_BODY', payload: { bodyId: 'earth' } } }))
    ).toEqual({
      timestamp: 1_000,
      phase: 'STAR_SYSTEM_HUB → ORBITING_BODY',
      message: 'Selected body earth',
    });

    expect(
      formatLogEntry(
        raw({
          action: {
            type: 'EXECUTE_TRADE',
            payload: { direction: 'BUY', symbol: 'Fe', quantity: 3, price: 10, atomicNumber: 26 },
          },
        })
      )
    ).toEqual({
      timestamp: 1_000,
      phase: 'STAR_SYSTEM_HUB → ORBITING_BODY',
      message: 'BUY 3 Fe',
    });

    expect(
      formatLogEntry(
        raw({
          action: {
            type: 'ADVANCE_MINING',
            payload: { elementSymbol: 'Fe', units: 5, atomicNumber: 26 },
          },
        })
      )
    ).toEqual({
      timestamp: 1_000,
      phase: 'STAR_SYSTEM_HUB → ORBITING_BODY',
      message: 'Mined 5 Fe',
    });
  });

  it('falls back to the action type for unknown actions', () => {
    expect(formatLogEntry(raw({ action: { type: 'TOGGLE_DEBUG_CONSOLE' } }))).toEqual({
      timestamp: 1_000,
      phase: 'STAR_SYSTEM_HUB → ORBITING_BODY',
      message: 'TOGGLE_DEBUG_CONSOLE',
    });
  });
});
