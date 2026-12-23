import { describe, expect, it } from 'vitest';
import { reduceAllLogged, simMillis, unlogged } from './loggedReduce';
import { createSeedGameState } from './seedState';

describe('reduceAllLogged', () => {
  const start = createSeedGameState('log-seed');

  it('keeps the entry of each logged action, stamped with simulated time', () => {
    const run = reduceAllLogged(unlogged(start), [
      { type: 'ENTER_MARKET' },
      { type: 'LEAVE_MARKET' },
    ]);
    expect(run.log).toHaveLength(2);
    expect(run.log.map((entry) => entry.timestampMs)).toEqual([simMillis(start), simMillis(start)]);
  });

  it('adds to the log it was given', () => {
    const first = reduceAllLogged(unlogged(start), [{ type: 'ENTER_MARKET' }]);
    const second = reduceAllLogged(first, [{ type: 'LEAVE_MARKET' }]);
    expect(second.log).toHaveLength(2);
  });

  it('logs nothing for an empty plan', () => {
    expect(reduceAllLogged(unlogged(start), []).log).toEqual([]);
  });
});
