import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { getPortLoanOffers } from '@/engine/loans';
import { gameReducer } from '@/game/gameReducer';
import { buildCopilotState } from '@/test/copilotFixture';
import { walk } from '@/test/autopilotWalk';
import { knownMapOf } from './advisor';
import { pathTo } from './graph';
import { pursuableStops } from './contractRules';
import { createAutopilotMemory, rememberContract } from './memory';
import { nextObjective } from './objective';
import { ORACLES } from '@/test/oracles';
import { solveNextAction } from './solver';

describe('advisor and autopilot share one decision rule', () => {
  it.each(['sol-prime-001', '53', '136'])(
    'plots toward the objective’s destination whenever it is exploring (seed %s)',
    (seed) => {
      let compared = 0;
      walk(
        seed,
        (state, { action }) => {
          const goesExploring =
            action.type === 'PLOT_ROUTE_NODE' &&
            state.activeRoute.length === 0 &&
            pursuableStops(state).every((stop) => stop.id === state.currentLocationId);
          const objective = nextObjective(state);
          const exploring =
            objective.kind === 'TRAVEL_TO' &&
            (objective.reason === 'SURVEY' || objective.reason === 'FRONTIER');
          if (!goesExploring || !exploring) return;
          const { table } = knownMapOf(state);
          expect(action.payload.nodeId).toBe(
            pathTo(table, state.currentLocationId, objective.nodeId)[0]
          );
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

describe('oracle borrowing', () => {
  const atPort = (credits: number, gamePhase: 'SPACEPORT_WELCOME' | 'SPACEPORT_BANK') =>
    buildCopilotState({ gamePhase, credits });

  const decisionOf = (state: GameState) =>
    solveNextAction(state, createAutopilotMemory(), ORACLES).decision.action.type;

  it('borrows when it holds under two hourly bills, exactly like the hint', () => {
    for (const credits of [0, 4, 9]) {
      expect(decisionOf(atPort(credits, 'SPACEPORT_WELCOME'))).toBe('ENTER_BANK');
      expect(decisionOf(atPort(credits, 'SPACEPORT_BANK'))).toBe('TAKE_LOAN');
      expect(nextObjective(atPort(credits, 'SPACEPORT_WELCOME')).kind).toBe('TAKE_LOAN');
    }
  });

  it('keeps its cash when it holds two hourly bills or more', () => {
    for (const phase of ['SPACEPORT_WELCOME', 'SPACEPORT_BANK'] as const) {
      expect(decisionOf(atPort(10, phase))).not.toBe('TAKE_LOAN');
      expect(decisionOf(atPort(10, phase))).not.toBe('ENTER_BANK');
    }
  });

  it('takes the offer with the lightest hourly payment', () => {
    const state = atPort(7, 'SPACEPORT_BANK');
    const step = solveNextAction(state, createAutopilotMemory(), ORACLES).decision.action;
    if (step.type !== 'TAKE_LOAN') throw new Error('expected TAKE_LOAN');
    const offers = getPortLoanOffers(state, state.currentLocationId);
    const lightest = Math.min(...offers.map((offer) => offer.totalOwedCredits / offer.termHours));
    const chosen = offers.find((offer) => offer.id === step.payload.offerId);
    expect((chosen?.totalOwedCredits ?? 0) / (chosen?.termHours ?? 1)).toBe(lightest);
  });

  it('does not stack a loan while payments outrun its cash', () => {
    const borrowed = gameReducer(atPort(0, 'SPACEPORT_BANK'), {
      type: 'TAKE_LOAN',
      payload: { offerId: 'sol-loan-3' },
    });
    const broke: GameState = {
      ...borrowed,
      gamePhase: 'SPACEPORT_BANK',
      credits: 3,
      activeLoans: borrowed.activeLoans.map((loan) => ({ ...loan, secondsSinceLastBill: 3600 })),
    };
    expect(decisionOf(broke)).toBe('LEAVE_BANK');
    expect(nextObjective({ ...broke, gamePhase: 'SPACEPORT_WELCOME' }).kind).not.toBe('TAKE_LOAN');
  });

  it('runs end to end through the reducer: enter the bank, borrow once, leave', () => {
    let state: GameState = atPort(7, 'SPACEPORT_WELCOME');
    const memory = createAutopilotMemory();
    const taken: string[] = [];
    for (let step = 0; step < 4 && state.activeLoans.length === 0; step += 1) {
      const { action } = solveNextAction(state, memory, ORACLES).decision;
      taken.push(action.type);
      state = gameReducer(state, action);
    }
    expect(taken).toEqual(['ENTER_BANK', 'TAKE_LOAN']);
    expect(state.activeLoans).toHaveLength(1);
    expect(state.credits).toBeGreaterThan(7);
    expect(solveNextAction(state, memory, ORACLES).decision.action.type).toBe('LEAVE_BANK');
  });
});
