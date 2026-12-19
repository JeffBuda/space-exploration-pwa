import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { OfflineResolution, OfflineSummary } from '@/engine/offlineProgression';
import type { ActiveContract, GameState } from '@/engine/gameStateMachine.types';
import { buildAwayReport, resolveAwayCta, systemNameResolver } from './awayReport';

const base = createInitialGameState('away-seed');
const neighbour = Object.values(base.universeNodes).find((n) => n.id !== 'sol');
if (!neighbour) throw new Error('fixture: a second system');

function resolution(summary: Partial<OfflineSummary>, state: GameState = base): OfflineResolution {
  return {
    state,
    showWelcomeBack: true,
    elapsedMs: 3_600_000,
    elapsedSeconds: 3600,
    summary: { energyRecharged: 0, ...summary },
  };
}

const iron = { symbol: 'Fe', name: 'Iron', atomicNumber: 26, units: 1234, newlyDiscovered: false };
const ready: ActiveContract = {
  id: 'job-1',
  kind: 'passenger',
  distanceTier: 'local',
  deadlineBucket: 'session',
  passengerName: 'Amara Okafor',
  originSystemId: neighbour.id,
  destinationSystemId: 'sol',
  hopCount: 1,
  timeLimitSeconds: 600,
  bidCredits: 1228,
  depositCredits: 48,
  acceptedAtElapsedSeconds: 0,
  remainingSeconds: 500,
};

describe('buildAwayReport: colony income', () => {
  const withColony: GameState = {
    ...base,
    colonies: [{ bodyId: 'sol-earth', profitSharePct: 4, establishedAtElapsedSeconds: 0 }],
  };

  it('shows the offline profit share as a summary row when a colony paid out', () => {
    const sections = buildAwayReport(
      resolution({ colonyIncomeCredits: 42 }, withColony),
      () => 'x'
    );
    const row = sections[0].rows.find((r) => r.id === 'summary-colonies');
    expect(row?.text).toBe('Colony income +42 CR');
    expect(row?.detail).toBe('Profit share from 1 mining colony');
  });

  it('omits the row when no colony income was earned', () => {
    const sections = buildAwayReport(resolution({}, withColony), () => 'x');
    expect(sections[0].rows.some((r) => r.id === 'summary-colonies')).toBe(false);
  });
});

describe('buildAwayReport', () => {
  it('always reports the headline deltas, even when nothing moved', () => {
    const sections = buildAwayReport(resolution({}), () => 'x');
    expect(sections.map((s) => s.id)).toEqual(['summary']);
    const rows = sections[0].rows;
    expect(rows[0]).toMatchObject({ text: 'Energy +0 EN' });
    expect(rows[1]).toMatchObject({ text: 'Expenses 0 CR' });
    expect(rows[2].text).toMatch(/Codex \d+ \/ 118 discovered/);
    expect(rows[2].detail).toMatch(/elements remaining to find/);
    expect(rows[3]).toMatchObject({ text: 'No contracts expired' });
  });

  it('folds maintenance and forfeited deposits into the expense delta', () => {
    const sections = buildAwayReport(
      resolution({
        maintenanceBilledCredits: 120,
        expiredContracts: [
          {
            id: 'job-9',
            kind: 'passenger',
            title: 'Amara Okafor',
            originSystemId: 'sol',
            destinationSystemId: neighbour.id,
            depositCredits: 48,
            bidCredits: 480,
            expiredAtTick: 77,
          },
        ],
      }),
      () => 'x'
    );
    const summary = sections.find((s) => s.id === 'summary');
    const credits = summary?.rows.find((r) => r.id === 'summary-credits');
    expect(credits?.text).toBe('Expenses -168 CR');
    expect(credits?.detail).toContain('Maintenance -120 CR');
    expect(credits?.detail).toContain('Deposits forfeited -48 CR');
    expect(summary?.rows.find((r) => r.id === 'summary-contracts')?.text).toBe(
      '1 contract expired'
    );
  });

  it('reports mining with a formatted count and a New star only for a first find', () => {
    const plain = buildAwayReport(resolution({ mined: iron }), () => 'x');
    const finished = plain.find((s) => s.id === 'finished');
    expect(finished?.rows[0]).toMatchObject({ text: 'Mined 1,234 × Iron', badge: undefined });
    const fresh = buildAwayReport(
      resolution({ mined: { ...iron, newlyDiscovered: true } }),
      () => 'x'
    );
    expect(fresh.find((s) => s.id === 'finished')?.rows[0].badge).toBe('★ New');
  });

  it('reports an arrival by system name and energy in the summary', () => {
    const r = resolution({ arrivedAt: neighbour.id, energyRecharged: 37 });
    const sections = buildAwayReport(r, systemNameResolver(r));
    expect(sections.map((s) => s.id)).toEqual(['summary', 'finished']);
    expect(sections[1].rows[0].text).toBe(`Arrived at ${neighbour.name}`);
    expect(sections[0].rows[0].text).toBe('Energy +37 EN');
  });

  it('lists deliveries that are ready here, with the payout', () => {
    const r = resolution(
      {},
      {
        ...base,
        gamePhase: 'SPACEPORT_WELCOME',
        currentLocationId: 'sol',
        activeContracts: [ready],
      }
    );
    const waiting = buildAwayReport(r, systemNameResolver(r)).find((s) => s.id === 'waiting');
    expect(waiting?.rows[0]).toMatchObject({
      text: 'Deliver Amara Okafor',
      detail: 'Ready here · +1,228 CR',
    });
  });

  it('shows an unfinished warp as Waiting with the time left', () => {
    const state: GameState = {
      ...base,
      gamePhase: 'IN_TRANSIT',
      activeHop: {
        fromNodeId: 'sol',
        toNodeId: neighbour.id,
        remainingSeconds: 130,
        energyCost: 5,
      },
    };
    const r = resolution({ transitRemainingSeconds: 130 }, state);
    const waiting = buildAwayReport(r, systemNameResolver(r)).find((s) => s.id === 'waiting');
    expect(waiting?.rows[0]).toEqual({
      id: 'warp',
      text: `Warp to ${neighbour.name}`,
      detail: '2:10 left',
    });
  });

  it('lists expired contracts under Lost with the forfeited deposit', () => {
    const r = resolution({
      expiredContracts: [
        {
          id: 'job-9',
          kind: 'passenger',
          title: 'Amara Okafor',
          originSystemId: 'sol',
          destinationSystemId: neighbour.id,
          depositCredits: 48,
          bidCredits: 480,
          expiredAtTick: 77,
        },
      ],
    });
    const lost = buildAwayReport(r, systemNameResolver(r)).find((s) => s.id === 'lost');
    expect(lost?.rows[0].text).toBe('Contract expired: Amara Okafor');
    expect(lost?.rows[0].detail).toBe(
      `Sol → ${neighbour.name} · Deposit forfeited -48 CR · Payout missed 480 CR`
    );
  });

  it('flags a Codex completed while away', () => {
    expect(
      buildAwayReport(resolution({ codexVictory: true }), () => 'x').find(
        (s) => s.id === 'finished'
      )?.rows[0].text
    ).toContain('Codex complete');
  });
});

describe('systemNameResolver', () => {
  it('falls back to the id for an unknown system', () => {
    expect(systemNameResolver(resolution({}))('nowhere')).toBe('nowhere');
  });
});

describe('resolveAwayCta', () => {
  it('is null without a Next strip', () => {
    expect(resolveAwayCta(resolution({}), undefined, vi.fn())).toBeNull();
  });

  it('uses the strip title and acknowledges before running the strip action', () => {
    const order: string[] = [];
    const cta = resolveAwayCta(
      resolution({}),
      { title: 'Mine Sol b', detail: 'New: Cr', onPress: () => order.push('strip') },
      () => order.push('ack')
    );
    expect(cta?.label).toBe('Mine Sol b');
    cta?.onPress();
    expect(order).toEqual(['ack', 'strip']);
  });

  it('still acknowledges when the strip has no action', () => {
    const ack = vi.fn();
    resolveAwayCta(resolution({}), { title: 'Mine Sol b', detail: '' }, ack)?.onPress();
    expect(ack).toHaveBeenCalledTimes(1);
  });

  it('routes a completed Codex to the victory screen', () => {
    const ack = vi.fn();
    const cta = resolveAwayCta(
      resolution({ codexVictory: true }),
      { title: 'Mine Sol b', detail: '' },
      ack
    );
    expect(cta?.label).toBe('See your victory');
    cta?.onPress();
    expect(ack).toHaveBeenCalledTimes(1);
  });
});

describe('buildAwayReport loans', () => {
  it('shows offline loan payments in the summary and the Lost section', () => {
    const sections = buildAwayReport(resolution({ loanPaidCredits: 42 }), () => 'x');
    const credits = sections
      .find((s) => s.id === 'summary')
      ?.rows.find((r) => r.id === 'summary-credits');
    expect(credits?.text).toContain('42');
    expect(credits?.detail).toContain('Loan payments -42 CR');
    const lost = sections.find((s) => s.id === 'lost');
    expect(lost?.rows.some((r) => r.text.includes('Loan payments deducted'))).toBe(true);
  });

  it('omits loan rows when nothing was paid while away', () => {
    const sections = buildAwayReport(resolution({}), () => 'x');
    const lost = sections.find((s) => s.id === 'lost');
    expect(lost?.rows.some((r) => r.text.includes('Loan')) ?? false).toBe(false);
  });
});
