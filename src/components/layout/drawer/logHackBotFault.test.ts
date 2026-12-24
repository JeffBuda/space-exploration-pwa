import { describe, expect, it } from 'vitest';
import { expectNoNpcWord } from '@/test/noNpcCopy';
import { formatLogEntry, type LogNames, type RawLogEntry } from './logFormat';

const NAMES: LogNames = {
  system: (id) => id,
  body: (id) => id,
  lane: (id) => id,
};

const fault = (id: string, name: string, line: number, trace: string) => ({
  id,
  name,
  line,
  trace,
});

function tickEntry(prev: unknown[], next: unknown[]): RawLogEntry {
  return {
    timestampMs: 5,
    fromPhase: 'STAR_SYSTEM_HUB',
    toPhase: 'STAR_SYSTEM_HUB',
    action: { type: 'TICK', payload: {} },
    stateDiff: { hackBots: { prev: { faults: prev }, next: { faults: next } } },
  };
}

describe('the Log line for a freighter fault', () => {
  it('names the bot and the reason, with its script line when the script caused it', () => {
    const row = formatLogEntry(
      tickEntry([], [fault('a', 'Freighter Bot 3', 4, 'NameError: x is not defined')]),
      NAMES
    );
    expect(row?.message).toBe('Freighter Bot 3 stopped: NameError: x is not defined (line 4)');
    expect(row?.category).toBe('trade');
  });

  it('leaves the line out when the game refused the command rather than the script failing', () => {
    const row = formatLogEntry(
      tickEntry([], [fault('a', 'Freighter Bot 3', 0, 'CommandRejected: The hold is full.')]),
      NAMES
    );
    expect(row?.message).toBe('Freighter Bot 3 stopped: CommandRejected: The hold is full.');
    expectNoNpcWord(row?.message);
  });

  it('writes one line for several bots that stopped together, and only the new ones', () => {
    const old = fault('a', 'Freighter Bot 1', 2, 'Old');
    const row = formatLogEntry(
      tickEntry(
        [old],
        [old, fault('b', 'Freighter Bot 2', 0, 'B'), fault('c', 'Freighter Bot 5', 7, 'C')]
      ),
      NAMES
    );
    expect(row?.message).toBe('Freighter Bot 2 stopped: B | Freighter Bot 5 stopped: C (line 7)');
  });

  it('says nothing for a tick whose faults did not grow, or a malformed summary', () => {
    expect(formatLogEntry(tickEntry([], []), NAMES)).toBeNull();
    const malformed: RawLogEntry = {
      ...tickEntry([], []),
      stateDiff: { hackBots: { prev: null, next: { faults: [{ id: 3 }, 'x'] } } },
    };
    expect(formatLogEntry(malformed, NAMES)).toBeNull();
  });
});
