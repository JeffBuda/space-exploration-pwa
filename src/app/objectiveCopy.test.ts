import { describe, expect, it } from 'vitest';
import type { Objective } from '@/playkit/autopilot/objective';
import { describeObjective, type ObjectiveNames } from './objectiveCopy';

const names: ObjectiveNames = {
  node: (id) => `System ${id}`,
  body: (id) => `Body ${id}`,
};

const CASES: readonly (readonly [Objective, string, string])[] = [
  [
    { kind: 'EVADE_PIRATES' },
    'Evade the pirates',
    'Tune the jammer to the red signal, or roll d100.',
  ],
  [
    { kind: 'COMPLETE_CONTRACT', contractId: 'c' },
    'Deliver your contract',
    'Turn it in here for the payout.',
  ],
  [{ kind: 'MINE', bodyId: 'b', newSymbols: ['Fe', 'Au'] }, 'Mine Body b', 'New: Fe, Au'],
  [{ kind: 'SCAN_BODY', bodyId: 'b', newSymbols: [] }, 'Scan Body b', 'Nothing new here'],
  [
    { kind: 'TRAVEL_TO', nodeId: 'n', reason: 'CODEX_HINT', newSymbols: ['He'], energyCost: 6.4 },
    'Travel to System n',
    'New: He · 7 EN',
  ],
  [
    { kind: 'TRAVEL_TO', nodeId: 'n', reason: 'CODEX_HINT', newSymbols: [], energyCost: 6.4 },
    'Travel to System n',
    'Nothing new known · 7 EN',
  ],
  [
    { kind: 'TRAVEL_TO', nodeId: 'n', reason: 'CONTRACT', newSymbols: [], energyCost: 3 },
    'Travel to System n',
    'Delivery destination · 3 EN',
  ],
  [
    { kind: 'TRAVEL_TO', nodeId: 'n', reason: 'FRONTIER', newSymbols: [], energyCost: 2 },
    'Travel to System n',
    'Unscanned frontier · 2 EN',
  ],
  [{ kind: 'SCAN_SYSTEM' }, 'Scan this system', 'Reveals the lanes out of it.'],
  [{ kind: 'ARRIVING', nodeId: 'n', secondsLeft: 297.4 }, 'Arriving at System n', '4m 58s left'],
  [
    { kind: 'WAIT_FOR_ENERGY', needed: 4.2, seconds: 120 },
    'Wait for energy',
    'Need 5 EN · about 2m',
  ],
  [{ kind: 'END_GAME' }, 'Screenshot your run', 'for later, then Start New Run…'],
  [{ kind: 'EXPLORE_FREELY' }, 'Explore freely', 'Nothing left to chase.'],
];

describe('describeObjective', () => {
  it.each(CASES)('describes %j', (objective, title, detail) => {
    expect(describeObjective(objective, names)).toEqual({ title, detail });
  });

  it('never prints a raw float', () => {
    for (const [objective] of CASES) {
      const { title, detail } = describeObjective(objective, names);
      expect(`${title} ${detail}`).not.toMatch(/\d+\.\d{2,}/);
    }
  });
});
