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
const sectionIds = (r: OfflineResolution) =>
  buildAwayReport(r, systemNameResolver(r)).map((s) => s.id);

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

describe('buildAwayReport', () => {
  it('omits every section when nothing happened', () => {
    expect(sectionIds(resolution({}))).toEqual([]);
  });

  it('reports mining with a formatted count and a New star only for a first find', () => {
    const plain = buildAwayReport(resolution({ mined: iron }), () => 'x');
    expect(plain[0].rows[0]).toMatchObject({ text: 'Mined 1,234 × Iron', badge: undefined });
    const fresh = buildAwayReport(
      resolution({ mined: { ...iron, newlyDiscovered: true } }),
      () => 'x'
    );
    expect(fresh[0].rows[0].badge).toBe('★ New');
  });

  it('reports an arrival by system name and energy as Gained', () => {
    const r = resolution({ arrivedAt: neighbour.id, energyRecharged: 37 });
    const sections = buildAwayReport(r, systemNameResolver(r));
    expect(sections.map((s) => s.id)).toEqual(['finished', 'gained']);
    expect(sections[0].rows[0].text).toBe(`Arrived at ${neighbour.name}`);
    expect(sections[1].rows[0].text).toBe('+37 EN');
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
      buildAwayReport(resolution({ codexVictory: true }), () => 'x')[0].rows[0].text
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
