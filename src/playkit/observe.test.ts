/**
 * `observe` read model (ARC-007 prerequisite) and the no-oracle test (GRD-034): the
 * observation never carries data about systems or bodies the player has not revealed.
 */

import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { getEdgeTravelMetrics } from '@/engine/starMapDiscovery';
import { PORT_LISTING_MIN } from '@/engine/portMarkets';
import { ELEMENTS } from '@/lib/elements';
import { gameReducer } from '@/game/gameReducer';
import { walk } from '@/test/autopilotWalk';
import { winScan } from '@/test/scanBody';
import { REGISTRY } from '@/test/oracles';
import { observe as observeWith } from './observe';

const SEED = 'sol-prime-001';

const observe = (state: GameState) => observeWith(state, REGISTRY);

function hiddenIds(state: GameState): string[] {
  return Object.keys(state.universeNodes).filter((id) => !state.revealedNodeIds.includes(id));
}

function leaksHiddenId(state: GameState): string | null {
  const json = JSON.stringify(observe(state));
  return hiddenIds(state).find((id) => json.includes(`"${id}"`)) ?? null;
}

function docked(): GameState {
  return gameReducer(createInitialGameState(SEED), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

function plotFirstNeighbour(state: GameState): GameState {
  const nodeId = state.revealedNodeIds.find((id) => id !== state.currentLocationId) ?? '';
  return gameReducer(state, { type: 'PLOT_ROUTE_NODE', payload: { nodeId } });
}

describe('observe: fog of war (GRD-034)', () => {
  it('carries no universe tables', () => {
    const keys = Object.keys(observe(createInitialGameState(SEED)));
    expect(keys).not.toContain('universeNodes');
    expect(keys).not.toContain('universeEdges');
    expect(keys).not.toContain('universeBodies');
  });

  it('does not change when only unrevealed systems change', () => {
    const state = createInitialGameState(SEED);
    const hidden = hiddenIds(state);
    expect(hidden.length).toBeGreaterThan(0);
    const altered: GameState = {
      ...state,
      universeNodes: Object.fromEntries(
        Object.entries(state.universeNodes).map(([id, node]) => [
          id,
          hidden.includes(id)
            ? { ...node, name: 'changed', hasSpaceport: !node.hasSpaceport }
            : node,
        ])
      ),
      universeBodies: Object.fromEntries(
        Object.entries(state.universeBodies).map(([id, bodies]) => [
          id,
          hidden.includes(id) ? [] : bodies,
        ])
      ),
    };
    expect(observe(altered)).toEqual(observe(state));
  });

  it('names no unrevealed system at the start', () => {
    expect(leaksHiddenId(createInitialGameState(SEED))).toBeNull();
  });

  it.each(['sol-prime-001', '53', '136'])(
    'names no unrevealed system at any state of the solver trail (seed %s)',
    (seed) => {
      let leaks: string[] = [];
      walk(
        seed,
        (state) => {
          const leaked = leaksHiddenId(state);
          if (leaked !== null) leaks = [...leaks, leaked];
        },
        800
      );
      expect(leaks).toEqual([]);
    }
  );

  it('hides safety and minable elements of a body until it is scanned', () => {
    const state = gameReducer(createInitialGameState(SEED), {
      type: 'COMPLETE_INSTALL',
      payload: { isStandalone: true, existingRun: true },
    });
    const bodies = observe(state).bodies;
    expect(bodies.length).toBeGreaterThan(0);
    for (const body of bodies) {
      expect(body.scanned).toBe(false);
      expect(body.safety).toBeNull();
      expect(body.minableElements).toEqual([]);
    }
    const target = bodies[0];
    const started = gameReducer(state, {
      type: 'START_OR_ADVANCE_SCAN',
      payload: { bodyId: target?.id ?? '' },
    });
    // Starting the scan reveals nothing yet: only winning it lifts the fog.
    expect(observe(started).bodies.find((body) => body.id === target?.id)?.scanned).toBe(false);
    const scanned = winScan(state, target?.id ?? '');
    const after = observe(scanned).bodies.find((body) => body.id === target?.id);
    expect(after?.scanned).toBe(true);
    expect(after?.safety).not.toBeNull();
  });
});

describe('observe: derived facts', () => {
  it('copies the state the intents read', () => {
    const state = createInitialGameState(SEED);
    const obs = observe(state);
    expect(obs.gamePhase).toBe(state.gamePhase);
    expect(obs.credits).toBe(state.credits);
    expect(obs.revealedNodeIds).toEqual(state.revealedNodeIds);
    expect(obs.systemHasSpaceport).toBe(state.universeNodes[state.currentLocationId]?.hasSpaceport);
  });

  it('has no first leg without a route, and prices the first leg of a route', () => {
    const state = createInitialGameState(SEED);
    expect(observe(state).firstLeg).toBeNull();
    const plotted = plotFirstNeighbour(state);
    const leg = observe(plotted).firstLeg;
    const edge = plotted.universeEdges.find(
      (e) => e.sourceId === plotted.activeRoute[0] || e.targetId === plotted.activeRoute[0]
    );
    expect(leg?.toNodeId).toBe(plotted.activeRoute[0]);
    expect(leg?.energyCost).toBe(getEdgeTravelMetrics(edge?.distanceLY ?? 0).energyCost);
  });

  it('has no first leg when the route head is not a lane from here', () => {
    const state = { ...createInitialGameState(SEED), activeRoute: ['nowhere'] };
    expect(observe(state).firstLeg).toBeNull();
  });

  it('shows the market only inside the market', () => {
    const state = docked();
    expect(observe(state).market).toEqual([]);
    const market = gameReducer(state, { type: 'ENTER_MARKET' });
    const quotes = observe(market).market;
    expect(quotes.length).toBeGreaterThanOrEqual(PORT_LISTING_MIN);
    expect(quotes.length).toBeLessThan(ELEMENTS.length);
    expect(quotes.every((quote) => quote.ask > quote.bid)).toBe(true);
  });

  it('shows contract offers only at the job board', () => {
    expect(observe(docked()).contractOffers).toEqual([]);
    let offered = 0;
    let offeredElsewhere = 0;
    walk(
      SEED,
      (state) => {
        const count = observe(state).contractOffers.length;
        if (state.gamePhase === 'SPACEPORT_JOB_BOARD') offered = Math.max(offered, count);
        else offeredElsewhere += count;
      },
      600
    );
    expect(offered).toBeGreaterThan(0);
    expect(offeredElsewhere).toBe(0);
  });

  it('reports no deliverable contract and no active minigame at the start', () => {
    const obs = observe(createInitialGameState(SEED));
    expect(obs.deliverableContractIds).toEqual([]);
    expect(obs.activeMinigame).toBeNull();
    expect(obs.minigameResultPending).toBe(false);
    expect(obs.minigameAttempt).toBeNull();
    expect(obs.activeLoans).toEqual([]);
    expect(obs.finances.maintenanceDue).toBe(0);
    expect(obs.finances.loanPaymentDue).toBe(0);
    expect(obs.finances.bankruptcyLimit).toBeLessThan(0);
  });

  it('projects pending minigame result, attempt count, finances and active loan terms', () => {
    const base = createInitialGameState(SEED);
    const withData: GameState = {
      ...base,
      pendingMaintenanceCredits: 12.8,
      bankruptcyCreditLimit: -500,
      minigames: {
        ...base.minigames,
        active: { kind: 'ORBITAL_PLANET_SCANR', attempt: 2, key: 'k' },
        pendingResult: {
          result: {
            kind: 'ORBITAL_PLANET_SCANR',
            context: 'sol-p1',
            won: true,
            finalMode: 'ASSIST',
          },
          outcome: {},
        },
      },
      activeLoans: [
        {
          id: 'loan-1',
          offerId: 'offer-1',
          systemId: 'sol',
          principalCredits: 1000,
          interestRate: 0.1,
          termHours: 10,
          totalInterestCredits: 100,
          totalOwedCredits: 1100,
          remainingPrincipalCredits: 900,
          interestPaidCredits: 10,
          hoursBilled: 1,
          secondsSinceLastBill: 0,
          accruedSeconds: 3600,
          pendingLoanCredits: 55.9,
          takenAtElapsedSeconds: 0,
        },
      ],
    };
    const obs = observe(withData);
    expect(obs.minigameResultPending).toBe(true);
    expect(obs.minigameAttempt).toBe(2);
    expect(obs.finances).toEqual({
      maintenanceDue: 12,
      loanPaymentDue: 55,
      bankruptcyLimit: -500,
    });
    expect(obs.activeLoans).toEqual([
      {
        id: 'loan-1',
        offerId: 'offer-1',
        systemId: 'sol',
        principalCredits: 1000,
        interestRate: 0.1,
        termHours: 10,
        totalOwedCredits: 1100,
        remainingPrincipalCredits: 900,
        hoursBilled: 1,
        pendingLoanCredits: 55,
      },
    ]);
  });

  it('reports the hop target spaceport while a hop runs', () => {
    const state = createInitialGameState(SEED);
    const hopping: GameState = {
      ...state,
      gamePhase: 'IN_TRANSIT',
      activeHop: { fromNodeId: 'sol', toNodeId: 'sol', remainingSeconds: 5, energyCost: 1 },
    };
    expect(observe(hopping).destinationHasSpaceport).toBe(observe(state).systemHasSpaceport);
  });
});
