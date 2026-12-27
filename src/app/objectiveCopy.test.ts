import { describe, expect, it } from 'vitest';
import { describeObjective, describeObjectiveElaboration } from './objectiveCopy';
import type { Objective } from '@/playkit/autopilot/objective';

const names = {
  node: (id: string) => `Node ${id}`,
  body: (id: string) => `Body ${id}`,
};

function asObjective(kind: Objective['kind']): Objective {
  switch (kind) {
    case 'COMPLETE_CONTRACT':
      return { kind, contractId: 'c1' };
    case 'SELL_CARGO':
      return { kind, symbol: 'Fe', quantity: 2 };
    case 'MINE':
      return { kind, bodyId: 'b1', newSymbols: ['Fe'] };
    case 'SCAN_BODY':
      return { kind, bodyId: 'b1' };
    case 'TRAVEL_TO':
      return { kind, nodeId: 'n1', reason: 'CONTRACT', energyCost: 10 };
    case 'ARRIVING':
      return { kind, nodeId: 'n1', secondsLeft: 30 };
    case 'WAIT_FOR_ENERGY':
      return { kind, needed: 5, seconds: 60 };
    case 'END_GAME':
      return { kind };
    case 'EXPLORE_FREELY':
      return { kind };
    case 'EVADE_PIRATES':
    case 'ACKNOWLEDGE_PIRATE_LOSS':
    case 'SCAN_SYSTEM':
    case 'TAKE_LOAN':
      return { kind };
  }
}

describe('describeObjectiveElaboration', () => {
  it('covers every objective kind with non-empty explanation, mission connection and label', () => {
    const kinds: Objective['kind'][] = [
      'EVADE_PIRATES',
      'COMPLETE_CONTRACT',
      'TAKE_LOAN',
      'SELL_CARGO',
      'MINE',
      'SCAN_BODY',
      'TRAVEL_TO',
      'SCAN_SYSTEM',
      'ARRIVING',
      'WAIT_FOR_ENERGY',
      'ACKNOWLEDGE_PIRATE_LOSS',
      'END_GAME',
      'EXPLORE_FREELY',
    ];
    for (const kind of kinds) {
      const elab = describeObjectiveElaboration(asObjective(kind), names);
      expect(elab.explanation.length).toBeGreaterThan(0);
      expect(elab.missionConnection.length).toBeGreaterThan(0);
      expect(elab.primaryLabel.length).toBeGreaterThan(0);
    }
  });

  it('travel-to uses reason-specific words', () => {
    const contract = describeObjectiveElaboration(
      { kind: 'TRAVEL_TO', nodeId: 'n1', reason: 'CONTRACT', energyCost: 10 },
      names
    );
    expect(contract.explanation).toContain('a delivery destination');
    expect(contract.missionConnection).toContain('Delivering the contract');

    const survey = describeObjectiveElaboration(
      { kind: 'TRAVEL_TO', nodeId: 'n1', reason: 'SURVEY', energyCost: 10 },
      names
    );
    expect(survey.explanation).toContain('a system with bodies left to scan');

    const frontier = describeObjectiveElaboration(
      { kind: 'TRAVEL_TO', nodeId: 'n1', reason: 'FRONTIER', energyCost: 10 },
      names
    );
    expect(frontier.explanation).toContain('an unscanned frontier system');
    expect(frontier.missionConnection).toContain('Charting new systems');

    const finance = describeObjectiveElaboration(
      { kind: 'TRAVEL_TO', nodeId: 'n1', reason: 'FINANCE', energyCost: 10 },
      names
    );
    expect(finance.explanation).toContain('the nearest port that buys your cargo');
  });

  it('travel details say why the trip is worth its energy', () => {
    const detailOf = (reason: 'CONTRACT' | 'SURVEY' | 'FRONTIER' | 'FINANCE') =>
      describeObjective({ kind: 'TRAVEL_TO', nodeId: 'n1', reason, energyCost: 10 }, names).detail;
    expect(detailOf('CONTRACT')).toContain('Delivery destination');
    expect(detailOf('SURVEY')).toContain('Bodies left to scan');
    expect(detailOf('FRONTIER')).toContain('Unscanned frontier');
    expect(detailOf('FINANCE')).toContain('Port to sell cargo');
  });

  it('mine and scan name the target body', () => {
    const mine = describeObjectiveElaboration(
      { kind: 'MINE', bodyId: 'b1', newSymbols: ['Fe'] },
      names
    );
    expect(mine.explanation).toContain('Body b1');
    const scan = describeObjectiveElaboration({ kind: 'SCAN_BODY', bodyId: 'b1' }, names);
    expect(scan.explanation).toContain('Body b1');
  });

  it('arriving names the destination node', () => {
    const elab = describeObjectiveElaboration(
      { kind: 'ARRIVING', nodeId: 'n1', secondsLeft: 30 },
      names
    );
    expect(elab.explanation).toContain('Node n1');
  });
});
