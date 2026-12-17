import { describe, expect, it } from 'vitest';
import { createInitialGameState } from './gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import type { GameState } from './gameStateMachine.types';
import {
  GAME_CONSTANTS,
  HOURLY_MAINTENANCE_COST_CR,
  TRANSIT_EXPENSE_CR_PER_HOUR,
} from './constants';
import { handleEngageWarp } from './gameStateMachine.transitions';
import {
  buildTransitConfirmationViewModel,
  calculateTransitExpenseCredits,
} from './transitConfirmation';
import { findLaneEdge } from './pirates';
import { deepFreeze } from '@/test/deepFreeze';
import { uiWarpAction } from '@/test/warpAction';

function stateWith(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createInitialGameState('transit-confirmation-seed'),
    gamePhase: 'STAR_SYSTEM_HUB',
    credits: 100,
    currentEnergy: 100,
    maxEnergy: 100,
    ...overrides,
  };
}

/** A revealed Sol neighbour and the leg to it, as the route summary would report. */
function solLeg(
  state: GameState,
  overrides: Partial<{ energyCost: number; seconds: number }> = {}
) {
  const toNodeId = state.revealedNodeIds.find((id) => id !== 'sol') ?? 'sol';
  return {
    toNodeId,
    energyCost: overrides.energyCost ?? 10,
    durationSeconds: overrides.seconds ?? 3600,
  };
}

describe('calculateTransitExpenseCredits', () => {
  it('charges nothing for a zero or invalid duration', () => {
    expect(calculateTransitExpenseCredits(0)).toBe(0);
    expect(calculateTransitExpenseCredits(-60)).toBe(0);
    expect(calculateTransitExpenseCredits(Number.NaN)).toBe(0);
  });

  it('charges a minimum of 1 CR for any positive-duration hop', () => {
    expect(calculateTransitExpenseCredits(1)).toBe(1);
    expect(calculateTransitExpenseCredits(60)).toBe(1);
  });

  it('prorates the per-hour operating rate by duration and stays whole', () => {
    expect(calculateTransitExpenseCredits(3600)).toBe(TRANSIT_EXPENSE_CR_PER_HOUR);
    expect(calculateTransitExpenseCredits(1800)).toBe(Math.floor(TRANSIT_EXPENSE_CR_PER_HOUR / 2));
    expect(calculateTransitExpenseCredits(7200)).toBe(TRANSIT_EXPENSE_CR_PER_HOUR * 2);
    for (const seconds of [61, 599, 1234, 9999]) {
      expect(Number.isInteger(calculateTransitExpenseCredits(seconds))).toBe(true);
    }
  });

  it('scales proportionally: longer hops cost more', () => {
    expect(calculateTransitExpenseCredits(3600)).toBeGreaterThan(
      calculateTransitExpenseCredits(600)
    );
    expect(calculateTransitExpenseCredits(600)).toBeGreaterThanOrEqual(1);
  });
});

describe('buildTransitConfirmationViewModel flavors', () => {
  it('standard: names, duration, balances and projection, no warnings', () => {
    const state = stateWith();
    const leg = solLeg(state);
    const view = buildTransitConfirmationViewModel(state, leg);
    expect(view.currentSystemName).toBe('Sol');
    expect(view.destinationSystemName).toBe(
      state.universeNodes[leg.toNodeId]?.name ?? leg.toNodeId
    );
    expect(view.travelDuration).toBe('1h');
    expect(view.upfrontExpenseCredits).toBe(TRANSIT_EXPENSE_CR_PER_HOUR);
    expect(view.currentEnergy).toBe(100);
    expect(view.currentCredits).toBe(100);
    expect(view.projectedEnergyAfterLaunch).toBe(90);
    expect(view.projectedCreditsAfterDeparture).toBe(100 - TRANSIT_EXPENSE_CR_PER_HOUR);
    expect(view.variant).toBe('standard');
    expect(view.canDepart).toBe(true);
    expect(view.energyShortfall).toBe(0);
    expect(view.nearestContractRemainingSeconds).toBeNull();
    expect(view.hasPirateRisk).toBe(false);
  });

  it('low_energy: affordable hop leaving under 25% max energy', () => {
    const state = stateWith({ currentEnergy: 30 });
    const view = buildTransitConfirmationViewModel(state, solLeg(state, { energyCost: 10 }));
    expect(view.projectedEnergyAfterLaunch).toBe(20);
    expect(view.variant).toBe('low_energy');
    expect(view.isLowEnergy).toBe(true);
    expect(view.canDepart).toBe(true);
  });

  it('insufficient_energy: exact shortfall and departure blocked', () => {
    const state = stateWith({ currentEnergy: 4 });
    const view = buildTransitConfirmationViewModel(state, solLeg(state, { energyCost: 10 }));
    expect(view.variant).toBe('insufficient_energy');
    expect(view.energyShortfall).toBe(6);
    expect(view.canDepart).toBe(false);
  });

  it('low_credits: burn leaves less than two hourly maintenance bills', () => {
    const state = stateWith({ credits: HOURLY_MAINTENANCE_COST_CR * 2 + 5 });
    const view = buildTransitConfirmationViewModel(state, solLeg(state));
    expect(view.projectedCreditsAfterDeparture).toBeLessThan(HOURLY_MAINTENANCE_COST_CR * 2);
    expect(view.variant).toBe('low_credits');
    expect(view.isCreditStrained).toBe(true);
    expect(view.canDepart).toBe(true);
  });

  it('debt_warning: burn would breach the bankruptcy limit and blocks departure', () => {
    const state = stateWith({ credits: -95, bankruptcyCreditLimit: -100 });
    const view = buildTransitConfirmationViewModel(state, solLeg(state));
    expect(view.projectedCreditsAfterDeparture).toBeLessThan(-100);
    expect(view.variant).toBe('debt_warning');
    expect(view.isDebtWarning).toBe(true);
    expect(view.canDepart).toBe(false);
  });

  it('both_low: low energy reserve plus credit strain', () => {
    const state = stateWith({ currentEnergy: 30, credits: 6 });
    const view = buildTransitConfirmationViewModel(state, solLeg(state, { energyCost: 10 }));
    expect(view.variant).toBe('both_low');
    expect(view.isLowEnergy).toBe(true);
    expect(view.isCreditStrained).toBe(true);
  });

  it('reports the nearest timed-contract deadline and ignores untimed contracts', () => {
    const base = stateWith();
    const listing = {
      id: 'c1',
      kind: 'passenger' as const,
      distanceTier: 'local' as const,
      deadlineBucket: 'sprint' as const,
      originSystemId: 'sol',
      destinationSystemId: solLeg(base).toNodeId,
      hopCount: 1,
      timeLimitSeconds: 600,
      bidCredits: 50,
      depositCredits: 5,
    };
    const state = stateWith({
      activeContracts: [
        { ...listing, id: 'far', acceptedAtElapsedSeconds: 0, remainingSeconds: 1800 },
        { ...listing, id: 'near', acceptedAtElapsedSeconds: 0, remainingSeconds: 300 },
        { ...listing, id: 'open', acceptedAtElapsedSeconds: 0, remainingSeconds: null },
      ],
    });
    const view = buildTransitConfirmationViewModel(state, solLeg(state));
    expect(view.nearestContractRemainingSeconds).toBe(300);
  });

  it('pirate risk follows player-known lane intel, never the seeded truth', () => {
    const base = stateWith();
    const leg = solLeg(base);
    const edge = findLaneEdge(base.universeEdges, 'sol', leg.toNodeId);
    expect(edge).toBeDefined();
    // From a non-Sol system with an unknown lane: possible.
    const away = stateWith({ currentLocationId: leg.toNodeId });
    const viewAway = buildTransitConfirmationViewModel(away, {
      fromNodeId: leg.toNodeId,
      toNodeId: 'sol',
      energyCost: 10,
      durationSeconds: 3600,
    });
    expect(viewAway.hasPirateRisk).toBe(true);
    expect(viewAway.pirateLaneKnown).toBe(false);
    // Known-clear lane: no risk. Known-pirated lane: risk, flagged known.
    if (edge) {
      const clearState = stateWith({
        currentLocationId: leg.toNodeId,
        knownClearEdgeIds: [edge.id],
      });
      expect(
        buildTransitConfirmationViewModel(clearState, {
          fromNodeId: leg.toNodeId,
          toNodeId: 'sol',
          energyCost: 10,
          durationSeconds: 3600,
        }).hasPirateRisk
      ).toBe(false);
      const piratedState = stateWith({
        currentLocationId: leg.toNodeId,
        knownPirateEdgeIds: [edge.id],
      });
      const piratedView = buildTransitConfirmationViewModel(piratedState, {
        fromNodeId: leg.toNodeId,
        toNodeId: 'sol',
        energyCost: 10,
        durationSeconds: 3600,
      });
      expect(piratedView.hasPirateRisk).toBe(true);
      expect(piratedView.pirateLaneKnown).toBe(true);
    }
  });

  it('is pure: a deep-frozen state is read, never mutated', () => {
    const state = deepFreeze(stateWith({ credits: 42, currentEnergy: 33 }));
    const view = buildTransitConfirmationViewModel(state, solLeg(state));
    expect(view.currentCredits).toBe(42);
    expect(state.credits).toBe(42);
  });
});

describe('ENGAGE_WARP upfront transit expense', () => {
  /** An hour-long hop is a 60 LY lane: the engine prices a leg at 1 EN and 60 s per light-year. */
  const HOUR_LANE_LY = 60;
  const HOUR_LANE_ENERGY = Math.ceil(HOUR_LANE_LY * GAME_CONSTANTS.ENERGY_PER_LY);

  function warp(state: GameState): GameState {
    return handleEngageWarp(state, uiWarpAction(state));
  }

  function routedState(overrides: Partial<GameState> = {}, laneLY = HOUR_LANE_LY): GameState {
    const base = stateWith();
    const toNodeId = solLeg(base).toNodeId;
    return stateWith({
      activeRoute: [toNodeId],
      universeEdges: base.universeEdges.map((edge) =>
        findLaneEdge([edge], 'sol', toNodeId) ? { ...edge, distanceLY: laneLY } : edge
      ),
      ...overrides,
    });
  }

  it('deducts energy and the upfront expense atomically and ledgers it', () => {
    const state = routedState();
    const next = warp(deepFreeze(state));
    expect(next.gamePhase).toBe('IN_TRANSIT');
    expect(next.currentEnergy).toBe(100 - HOUR_LANE_ENERGY);
    expect(next.credits).toBe(100 - TRANSIT_EXPENSE_CR_PER_HOUR);
    expect(next.activeHop?.energyCost).toBe(HOUR_LANE_ENERGY);
    const entry = next.financialLedger.at(-1);
    expect(entry?.kind).toBe('TRANSIT_EXPENSE');
    expect(entry?.deltaCredits).toBe(-TRANSIT_EXPENSE_CR_PER_HOUR);
    expect(entry?.balanceAfter).toBe(100 - TRANSIT_EXPENSE_CR_PER_HOUR);
    // The frozen input was not mutated.
    expect(state.credits).toBe(100);
    expect(state.currentEnergy).toBe(100);
  });

  it('charges the minimum 1 CR for a short hop', () => {
    const next = warp(routedState({}, 1));
    expect(next.credits).toBe(99);
    expect(next.financialLedger.at(-1)?.deltaCredits).toBe(-1);
  });

  it('fires a low-balance financial alert when the burn crosses the threshold', () => {
    const next = warp(routedState({ credits: TRANSIT_EXPENSE_CR_PER_HOUR + 3 }));
    expect(next.credits).toBe(3);
    expect(next.financialAlerts.some((alert) => alert.kind === 'LOW_BALANCE')).toBe(true);
  });

  it('never launches a hop whose burn would breach the bankruptcy limit', () => {
    const state = routedState({ credits: -95, bankruptcyCreditLimit: -100 });
    expect(warp(state)).toBe(state);
  });

  it('still refuses warp without enough energy, charging nothing', () => {
    const state = routedState({ currentEnergy: 5 });
    const next = warp(state);
    expect(next).toBe(state);
    expect(next.financialLedger).toHaveLength(0);
  });

  it('is settled once at departure: later ticks neither refund nor re-charge it', () => {
    const departed = warp(routedState());
    const afterTick = gameReducer(departed, {
      type: 'TICK',
      payload: { deltaMs: 1000, deltaSeconds: 1 },
    });
    const expenses = afterTick.financialLedger.filter((e) => e.kind === 'TRANSIT_EXPENSE');
    expect(expenses).toHaveLength(1);
    expect(afterTick.credits).toBe(departed.credits);
    expect(afterTick.gamePhase).toBe('IN_TRANSIT');
  });
});
