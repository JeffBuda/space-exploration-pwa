import { describe, expect, it } from 'vitest';
import { walk } from '@/test/autopilotWalk';
import { rankDestinations } from './advisor';
import { pursuableStops } from './contractRules';
import { createAutopilotMemory, rememberContract } from './memory';
import { ORACLES } from '@/test/oracles';
import { solveNextAction } from './solver';

describe('advisor and autopilot share one decision rule', () => {
  it.each(['sol-prime-001', '53', '136'])(
    'plots toward the top ranked destination whenever no contract is pursued (seed %s)',
    (seed) => {
      let compared = 0;
      walk(
        seed,
        (state, { action }) => {
          const goesToHint =
            action.type === 'PLOT_ROUTE_NODE' &&
            state.activeRoute.length === 0 &&
            pursuableStops(state).every((stop) => stop.id === state.currentLocationId);
          const ranked = rankDestinations(state, 1);
          if (!goesToHint || ranked.length === 0) return;
          expect(action.payload.nodeId).toBe(ranked[0].path[0]);
          compared += 1;
        },
        1200
      );
      expect(compared).toBeGreaterThan(3);
    }
  );
});

describe('autopilot memory', () => {
  it('remembers an accepted contract without changing the memory it was given', () => {
    const before = createAutopilotMemory();
    const after = rememberContract(before, 'c-1');
    expect(before.takenContractIds.has('c-1')).toBe(false);
    expect(after.takenContractIds.has('c-1')).toBe(true);
    expect(after.cache).toBe(before.cache);
  });

  it('gives the same trail on two runs of one seed', () => {
    const trail = (): string[] => {
      const reasons: string[] = [];
      walk('53', (_state, decision) => reasons.push(JSON.stringify(decision)), 300);
      return reasons;
    };
    expect(trail()).toEqual(trail());
  });

  it('answers the same twice for one state and one memory', () => {
    walk(
      '136',
      (state) => {
        const memory = createAutopilotMemory();
        expect(solveNextAction(state, memory, ORACLES)).toEqual(
          solveNextAction(state, memory, ORACLES)
        );
      },
      150
    );
  });
});
