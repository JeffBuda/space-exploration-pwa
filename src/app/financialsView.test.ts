import { describe, expect, it } from 'vitest';
import { HOURLY_MAINTENANCE_COST_CR } from '@/engine/constants';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { getNetWorth } from '@/engine/balanceSheet';
import { bodyNameOf, colonyPayoutAtTier } from '@/engine/colony';
import { gameReducer } from '@/game/gameReducer';
import { buildFinancialsView } from './financialsView';

describe('buildFinancialsView', () => {
  it('mirrors the engine balance sheet and outlook for a debt-free ship', () => {
    const state = { ...createInitialGameState('fin-view'), credits: 400 };
    const view = buildFinancialsView(state);
    expect(view.netWorthCredits).toBe(getNetWorth(state));
    expect(view.totalLiabilitiesCredits).toBe(0);
    expect(view.nextHourBillsCredits).toBe(HOURLY_MAINTENANCE_COST_CR);
    expect(view.runwayHours).toBeGreaterThan(0);
  });

  it('counts a loan as a liability and raises the hourly bills', () => {
    const bank = { ...createInitialGameState('fin-view'), gamePhase: 'SPACEPORT_BANK' as const };
    const aged = gameReducer(
      gameReducer(bank, { type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-1' } }),
      {
        type: 'TICK',
        payload: { deltaMs: 1_800_000, deltaSeconds: 1800 },
      }
    );
    const view = buildFinancialsView(aged);
    expect(view.totalLiabilitiesCredits).toBeGreaterThan(0);
    expect(view.nextHourBillsCredits).toBeGreaterThan(HOURLY_MAINTENANCE_COST_CR);
    expect(view.netWorthCredits).toBe(view.totalAssetsCredits - view.totalLiabilitiesCredits);
  });

  it('lists each established colony with its share, hourly pay and profit to date', () => {
    const base = createInitialGameState('fin-view');
    const bodyId = base.universeBodies.sol[0]?.id ?? '';
    const state = {
      ...base,
      colonies: [{ bodyId, profitSharePct: 5, establishedAtElapsedSeconds: 0, totalProfitCr: 321 }],
    };
    const [colony] = buildFinancialsView(state).colonies;
    expect(colony).toEqual({
      bodyId,
      bodyName: bodyNameOf(state, bodyId),
      profitSharePct: 5,
      hourlyPayoutCr: colonyPayoutAtTier(state, 5),
      totalProfitCr: 321,
    });
    expect(buildFinancialsView(base).colonies).toEqual([]);
  });
});
