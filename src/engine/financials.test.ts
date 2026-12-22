import { describe, expect, it } from 'vitest';
import { createInitialGameState } from './gameStateMachine';
import type { GameState } from './gameStateMachine.types';
import { HOURLY_MAINTENANCE_COST_CR, MAINTENANCE_INTERVAL_SECONDS } from './constants';
import {
  applyDockingFee,
  dockingFeeForNode,
  evaluateFinancialAlerts,
  pendingMaintenanceFor,
} from './financials';
import { advanceHourlyEconomy } from './hourlyEconomy';
import { resolveOfflineProgression } from './offlineProgression';
import { generateUniverseFromSeed } from './universeGenerator';
import { getAvailableContractsForPort } from './contractEngine';
import { gameReducer } from '@/game/gameReducer';
import { portQuote } from '@/test/portQuote';

function base(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createInitialGameState('financials-test-seed'),
    gamePhase: 'STAR_SYSTEM_HUB',
    ...overrides,
  };
}

function frozenTick(state: GameState, deltaSeconds: number): GameState {
  const frozen = Object.freeze(state);
  return gameReducer(frozen, {
    type: 'TICK',
    payload: { deltaMs: deltaSeconds * 1000, deltaSeconds },
  });
}

describe('pending maintenance accrual', () => {
  it('accrues minute-by-minute without deducting credits or writing ledger entries', () => {
    const state = base({ credits: 100 });
    const next = frozenTick(state, 600);
    expect(next.credits).toBe(100);
    expect(next.financialLedger).toHaveLength(0);
    expect(next.hourlyRemainderSeconds).toBe(600);
    expect(next.pendingMaintenanceCredits).toBeCloseTo(pendingMaintenanceFor(600), 5);
    expect(pendingMaintenanceFor(600)).toBeGreaterThan(0);
  });

  it('ignores sub-minute seconds for the pending bill', () => {
    expect(pendingMaintenanceFor(59)).toBe(0);
    expect(pendingMaintenanceFor(60)).toBeCloseTo(HOURLY_MAINTENANCE_COST_CR / 60, 2);
  });
});

describe('hourly billing', () => {
  it('deducts exactly one hourly rate at the 3600s boundary and ledgers it', () => {
    const state = base({ credits: 100 });
    const settled = advanceHourlyEconomy(state, MAINTENANCE_INTERVAL_SECONDS);
    expect(settled.summary.hoursSettled).toBe(1);
    expect(settled.summary.maintenanceExpenseCr).toBe(HOURLY_MAINTENANCE_COST_CR);
    expect(settled.state.credits).toBe(100 - HOURLY_MAINTENANCE_COST_CR);
    expect(settled.state.hourlyRemainderSeconds).toBe(0);
    expect(settled.state.pendingMaintenanceCredits).toBe(0);
    const entry = settled.state.financialLedger.at(-1);
    expect(entry?.kind).toBe('MAINTENANCE_BILL');
    expect(entry?.deltaCredits).toBe(-HOURLY_MAINTENANCE_COST_CR);
    expect(entry?.balanceAfter).toBe(100 - HOURLY_MAINTENANCE_COST_CR);
  });

  it('carries remainder seconds forward past an hour', () => {
    const settled = advanceHourlyEconomy(base(), MAINTENANCE_INTERVAL_SECONDS + 900);
    expect(settled.summary.hoursSettled).toBe(1);
    expect(settled.state.hourlyRemainderSeconds).toBe(900);
    expect(settled.state.pendingMaintenanceCredits).toBeCloseTo(pendingMaintenanceFor(900), 5);
  });

  it('bills sequential hours for a multi-hour advance', () => {
    const settled = advanceHourlyEconomy(base({ credits: 100 }), 3 * 3600 + 60);
    expect(settled.summary.hoursSettled).toBe(3);
    expect(settled.state.credits).toBe(100 - 3 * HOURLY_MAINTENANCE_COST_CR);
    expect(settled.state.financialLedger.filter((e) => e.kind === 'MAINTENANCE_BILL')).toHaveLength(
      3
    );
    expect(settled.state.hourlyRemainderSeconds).toBe(60);
  });

  it('bills through TICK identically (StarBot waits dispatch TICK)', () => {
    const viaTick = frozenTick(base({ credits: 100 }), 7200);
    const viaClock = advanceHourlyEconomy(base({ credits: 100 }), 7200);
    expect(viaTick.credits).toBe(viaClock.state.credits);
    expect(viaTick.financialLedger).toEqual(viaClock.state.financialLedger);
  });
});

describe('offline parity', () => {
  it('bills every due hour offline and reports the totals', () => {
    const state = base({ credits: 100, gamePhase: 'STAR_SYSTEM_HUB' });
    const lastSaved = 1_000_000;
    const result = resolveOfflineProgression(state, lastSaved + 5 * 3600 * 1000, lastSaved);
    expect(result.summary.hoursBilled).toBe(5);
    expect(result.summary.maintenanceBilledCredits).toBe(5 * HOURLY_MAINTENANCE_COST_CR);
    expect(result.state.credits).toBe(100 - 5 * HOURLY_MAINTENANCE_COST_CR);
    expect(result.state.financialLedger.filter((e) => e.kind === 'MAINTENANCE_BILL')).toHaveLength(
      5
    );
  });
});

describe('docking fees', () => {
  it('is free at Sol and grows with distance from Sol', () => {
    const universe = generateUniverseFromSeed('docking-seed');
    const nodes = Object.values(universe.universeNodes);
    const sol = nodes.find((n) => n.id === 'sol');
    expect(sol?.dockingFeeCredits).toBe(0);
    expect(dockingFeeForNode('docking-seed', { id: 'sol', x: 0, y: 0, hasSpaceport: true })).toBe(
      0
    );

    const ports = nodes.filter((n) => n.hasSpaceport && n.id !== 'sol');
    expect(ports.length).toBeGreaterThan(0);
    for (const port of ports) expect(port.dockingFeeCredits ?? 0).toBeGreaterThan(0);

    const sorted = [...ports].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
    const nearest = sorted[0];
    const farthest = sorted.at(-1);
    expect(nearest).toBeDefined();
    expect(farthest).toBeDefined();
    if (nearest && farthest) {
      expect((farthest.dockingFeeCredits ?? 0) >= (nearest.dockingFeeCredits ?? 0)).toBe(true);
    }
    // Deterministic: same seed, same fee.
    const again = generateUniverseFromSeed('docking-seed');
    expect(again.universeNodes[nearest?.id ?? '']?.dockingFeeCredits).toBe(
      nearest?.dockingFeeCredits
    );
  });

  it('charges the fee on every spaceport entry', () => {
    const universe = generateUniverseFromSeed('docking-seed');
    const port = Object.values(universe.universeNodes).find(
      (n) => n.hasSpaceport && n.id !== 'sol'
    );
    expect(port).toBeDefined();
    if (!port) return;
    const state = base({
      credits: 1000,
      universeNodes: universe.universeNodes,
      currentLocationId: port.id,
    });
    const fee = port.dockingFeeCredits ?? 0;
    const first = applyDockingFee(state, port.id);
    expect(first.credits).toBe(1000 - fee);
    expect(first.financialLedger.at(-1)?.kind).toBe('DOCKING_FEE');
    const second = applyDockingFee(first, port.id);
    expect(second.credits).toBe(1000 - fee * 2);
    // Sol never charges.
    expect(applyDockingFee(base({ credits: 50 }), 'sol').credits).toBe(50);
  });

  it('charges through ENTER_SPACEPORT from the hub', () => {
    const universe = generateUniverseFromSeed('docking-seed');
    const port = Object.values(universe.universeNodes).find(
      (n) => n.hasSpaceport && n.id !== 'sol'
    );
    if (!port) return;
    const state = base({
      credits: 1000,
      universeNodes: universe.universeNodes,
      currentLocationId: port.id,
      gamePhase: 'STAR_SYSTEM_HUB',
    });
    const next = gameReducer(state, {
      type: 'ENTER_SPACEPORT',
      payload: { hasSpaceport: true },
    });
    expect(next.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(next.credits).toBe(1000 - (port.dockingFeeCredits ?? 0));
  });
});

describe('bankruptcy', () => {
  it('ends the run in END_GAME immediately when an hourly bill breaches the limit', () => {
    const state = base({ credits: -99, bankruptcyCreditLimit: -100 });
    const settled = advanceHourlyEconomy(state, 3600);
    expect(settled.state.gamePhase).toBe('END_GAME');
    expect(settled.state.endGameOutcome?.outcome).toBe('BANKRUPTCY');
    expect(settled.state.endGameOutcome?.reason).toBe('BANKRUPTCY');
  });

  it('respects a dev-configured limit', () => {
    const raised = gameReducer(base({ credits: -95 }), {
      type: 'DEBUG_SET_BANKRUPTCY_LIMIT',
      payload: { limitCredits: -50 },
    });
    expect(raised.bankruptcyCreditLimit).toBe(-50);
    const settled = advanceHourlyEconomy(raised, 3600);
    expect(settled.state.gamePhase).toBe('END_GAME');
  });

  it('a new run after bankruptcy wipes credits, codex and ledger', () => {
    const bankrupt = base({
      credits: -200,
      gamePhase: 'END_GAME',
      discoveredElementIds: [1, 2, 3],
      financialLedger: [
        {
          id: 'x',
          timestampElapsedSeconds: 0,
          kind: 'MAINTENANCE_BILL',
          deltaCredits: -5,
          balanceAfter: -200,
          systemId: 'sol',
          description: 'bill',
        },
      ],
    });
    const fresh = gameReducer(bankrupt, { type: 'RESET_NEW_RUN' });
    expect(fresh.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(fresh.credits).toBeGreaterThan(0);
    expect(fresh.discoveredElementIds).toEqual([]);
    expect(fresh.financialLedger).toEqual([]);
    expect(fresh.endGameOutcome).toBeNull();
    expect(fresh.totalCreditsEarned).toBe(0);
  });

  it('no gameplay action resurrects a bankrupt run', () => {
    const bankrupt = base({
      gamePhase: 'END_GAME',
      credits: -150,
      endGameOutcome: {
        outcome: 'BANKRUPTCY',
        reason: 'BANKRUPTCY',
        headline: 'Bankrupt',
        narrative: 'gone',
      },
    });
    expect(gameReducer(bankrupt, { type: 'SELECT_BODY', payload: { bodyId: 'x' } })).toBe(bankrupt);
    expect(gameReducer(bankrupt, { type: 'ENTER_MARKET' })).toBe(bankrupt);
    expect(gameReducer(bankrupt, { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} })).toBe(bankrupt);
  });

  it('does not offer Endless Mode after bankruptcy', () => {
    const bankrupt = base({
      gamePhase: 'END_GAME',
      endGameOutcome: {
        outcome: 'BANKRUPTCY',
        reason: 'BANKRUPTCY',
        headline: 'Bankrupt',
        narrative: 'gone',
      },
    });
    expect(gameReducer(bankrupt, { type: 'CONTINUE_ENDLESS_MODE' })).toBe(bankrupt);
  });
});

describe('financial risk alerts', () => {
  it('fires LOW_BALANCE once per crossing and re-fires after recovery', () => {
    const low = evaluateFinancialAlerts(base({ credits: 5 }));
    expect(low.financialAlerts.map((a) => a.kind)).toContain('LOW_BALANCE');
    const stillLow = evaluateFinancialAlerts({ ...low, credits: 4 });
    expect(stillLow.financialAlerts.filter((a) => a.kind === 'LOW_BALANCE')).toHaveLength(1);
    const recovered = evaluateFinancialAlerts({ ...stillLow, credits: 500 });
    expect(recovered.triggeredFinancialAlertIds).not.toContain('LOW_BALANCE');
    const lowAgain = evaluateFinancialAlerts({ ...recovered, credits: 3 });
    expect(lowAgain.financialAlerts.filter((a) => a.kind === 'LOW_BALANCE')).toHaveLength(2);
  });

  it('warns of the final bill with the exact seconds until it is due', () => {
    const state = base({
      credits: -97,
      bankruptcyCreditLimit: -100,
      hourlyRemainderSeconds: 1800,
    });
    const warned = evaluateFinancialAlerts(state);
    const alert = warned.financialAlerts.find((a) => a.kind === 'FINAL_BILL_WARNING');
    expect(alert?.secondsUntilFinalBill).toBe(1800);
  });

  it('fires NEGATIVE_BALANCE while below zero but above the limit', () => {
    const warned = evaluateFinancialAlerts(base({ credits: -10 }));
    expect(warned.financialAlerts.map((a) => a.kind)).toContain('NEGATIVE_BALANCE');
  });

  it('dismissal removes the notice without allowing an immediate re-fire', () => {
    const warned = evaluateFinancialAlerts(base({ credits: 5 }));
    const dismissed = gameReducer(warned, {
      type: 'DISMISS_FINANCIAL_ALERT',
      payload: { alertId: warned.financialAlerts[0]?.id },
    });
    expect(dismissed.financialAlerts).toHaveLength(0);
    const stillLow = evaluateFinancialAlerts(dismissed);
    expect(stillLow.financialAlerts).toHaveLength(0);
  });
});

/** The ledger must explain the balance: each entry chains off the previous `balanceAfter`. */
function expectLedgerReconciles(state: GameState, baselineCredits: number): void {
  let running = baselineCredits;
  for (const entry of state.financialLedger) {
    running += entry.deltaCredits;
    expect(entry.balanceAfter).toBe(running);
  }
  expect(state.credits).toBe(running);
}

describe('ledger coverage of credit movements', () => {
  const market = (o: Partial<GameState> = {}): GameState =>
    base({ gamePhase: 'SPACEPORT_MARKET', credits: 1000, cargo: { Fe: 5 }, ...o });
  const trade = (state: GameState, direction: 'BUY' | 'SELL', quantity: number) =>
    gameReducer(state, {
      type: 'EXECUTE_TRADE',
      payload: {
        direction,
        symbol: 'Fe',
        quantity,
        price: portQuote(state, 'Fe', direction),
        atomicNumber: 26,
      },
    });

  it('records a market sell as MARKET_SELL income and grows totalCreditsEarned', () => {
    const state = market({ totalCreditsEarned: 7 });
    const next = trade(state, 'SELL', 2);
    const proceeds = 2 * portQuote(state, 'Fe', 'SELL');
    expect(next.financialLedger.at(-1)).toMatchObject({
      kind: 'MARKET_SELL',
      deltaCredits: proceeds,
      balanceAfter: 1000 + proceeds,
    });
    expect(next.totalCreditsEarned).toBe(7 + proceeds);
    expectLedgerReconciles(next, 1000);
  });

  it('records a market buy as a MARKET_BUY expense', () => {
    const state = market({ cargo: {} });
    const next = trade(state, 'BUY', 3);
    const spent = 3 * portQuote(state, 'Fe', 'BUY');
    expect(next.financialLedger.at(-1)).toMatchObject({
      kind: 'MARKET_BUY',
      deltaCredits: -spent,
      balanceAfter: 1000 - spent,
    });
    expect(next.totalCreditsEarned).toBe(0);
    expectLedgerReconciles(next, 1000);
  });

  it('records a probe purchase as PROBE_BUY', () => {
    const state = base({ gamePhase: 'SPACEPORT_WELCOME', credits: 100 });
    const next = gameReducer(state, { type: 'BUY_PROBE', payload: { tierId: 'recon_mk1' } });
    expect(next.financialLedger.at(-1)).toMatchObject({
      kind: 'PROBE_BUY',
      deltaCredits: -45,
      balanceAfter: 55,
    });
    expectLedgerReconciles(next, 100);
  });

  it('records contract deposit and payout as CONTRACT_DEPOSIT / CONTRACT_PAYOUT', () => {
    const charted = Object.keys(base().universeNodes);
    const start = base({
      gamePhase: 'SPACEPORT_JOB_BOARD',
      credits: 500,
      revealedNodeIds: charted,
      scannedSystemIds: charted,
    });
    const listing = getAvailableContractsForPort(start, 'sol')[0];
    expect(listing).toBeDefined();
    if (!listing) return;
    const accepted = gameReducer(start, {
      type: 'ACCEPT_CONTRACT',
      payload: { contract: listing },
    });
    expect(accepted.financialLedger.at(-1)).toMatchObject({
      kind: 'CONTRACT_DEPOSIT',
      deltaCredits: -listing.depositCredits,
      balanceAfter: 500 - listing.depositCredits,
    });

    const there: GameState = {
      ...accepted,
      currentLocationId: listing.destinationSystemId,
      cargo: { [listing.elementSymbol ?? 'Fe']: listing.elementQuantity ?? 0 },
    };
    const done = gameReducer(there, {
      type: 'COMPLETE_CONTRACT',
      payload: { contractId: listing.id },
    });
    expect(done.financialLedger.at(-1)).toMatchObject({
      kind: 'CONTRACT_PAYOUT',
      deltaCredits: listing.bidCredits + listing.depositCredits,
      balanceAfter: 500 + listing.bidCredits,
    });
    expect(done.totalCreditsEarned).toBe(listing.bidCredits + listing.depositCredits);
    expectLedgerReconciles(done, 500);
  });

  it('maintenance bills never grow totalCreditsEarned', () => {
    const settled = advanceHourlyEconomy(base({ credits: 100, totalCreditsEarned: 7 }), 3600);
    expect(settled.state.totalCreditsEarned).toBe(7);
    expectLedgerReconciles(settled.state, 100);
  });

  it('never mutates a frozen input state', () => {
    const state = Object.freeze(base({ credits: 100 }));
    expect(() => advanceHourlyEconomy(state, 7200)).not.toThrow();
    expect(() => applyDockingFee(state, 'sol')).not.toThrow();
    expect(state.credits).toBe(100);
    expect(state.financialLedger).toHaveLength(0);
  });
});

describe('run stats for the end-game summary', () => {
  it('tracks visited systems on arrival', () => {
    const state = base({ credits: 1000 });
    const neighbor = state.revealedNodeIds.find((id) => id !== 'sol') ?? 'sol';
    const inTransit: GameState = {
      ...state,
      gamePhase: 'IN_TRANSIT',
      activeHop: {
        fromNodeId: 'sol',
        toNodeId: neighbor,
        remainingSeconds: 1,
        totalSeconds: 1,
        energyCost: 1,
      },
      currentLocationId: 'sol',
    };
    const arrived = frozenTick(inTransit, 5);
    expect(arrived.visitedSystemIds).toContain(neighbor);
    expect(arrived.visitedSystemIds).toContain('sol');
  });
});
