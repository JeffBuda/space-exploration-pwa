import { describe, expect, it } from 'vitest';
import { checkSim } from '@/engine/minigames/simChecks';
import { BAD_SIMS, GOOD_SIM, WINNING_PLAN } from './badSims';

describe('the contract checks, tested with deliberately bad sims', () => {
  it('report nothing for a sound sim', () => {
    expect(checkSim(GOOD_SIM, null, WINNING_PLAN, { expectWin: true })).toEqual([]);
  });

  it.for(Object.entries(BAD_SIMS))('%s', ([, fixture]) => {
    const codes = checkSim(fixture.sim, null, fixture.plan, { expectWin: fixture.expectWin }).map(
      ({ code }) => code
    );
    for (const code of fixture.expected) expect(codes).toContain(code);
  });

  it('does not ask for a win from a corner of the range when told not to', () => {
    const losing = [{ step: 0, input: 0 }];
    expect(checkSim(GOOD_SIM, null, losing, { expectWin: false })).toEqual([]);
  });
});
