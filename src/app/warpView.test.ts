import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { ActiveContract, GameState } from '@/engine/gameStateMachine.types';
import { getElementBySymbol } from '@/lib/game';
import { buildWarpView } from './warpView';

const base = createInitialGameState('warp-view-seed');
const target = Object.values(base.universeNodes).find(
  (n) => n.id !== 'sol' && n.resourceHints.length > 0
);
if (!target) throw new Error('fixture: a system with hints');

const contract = (destinationSystemId: string): ActiveContract => ({
  id: 'job-1',
  kind: 'passenger',
  distanceTier: 'local',
  deadlineBucket: 'session',
  passengerName: 'Amara Okafor',
  originSystemId: 'sol',
  destinationSystemId,
  hopCount: 1,
  timeLimitSeconds: 600,
  bidCredits: 480,
  depositCredits: 48,
  acceptedAtElapsedSeconds: 0,
  remainingSeconds: 500,
});

function inTransit(overrides: Partial<GameState> = {}): GameState {
  return {
    ...base,
    gamePhase: 'IN_TRANSIT',
    activeHop: {
      fromNodeId: 'sol',
      toNodeId: target?.id ?? '',
      remainingSeconds: 177,
      energyCost: 5,
    },
    revealedNodeIds: [...base.revealedNodeIds, target?.id ?? ''],
    ...overrides,
  };
}

describe('buildWarpView', () => {
  it('formats the time left and the arrival clock from the injected now', () => {
    const now = new Date(2026, 11, 8, 19, 30, 0).getTime();
    const view = buildWarpView(inTransit(), now, 300);
    expect(view.arrivesIn).toBe('2:57');
    expect(view.arrivalClock).toBe(
      new Date(now + 177_000).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    );
    expect(view.progress).toBeCloseTo(41, 0);
  });

  it('has zero progress for a zero-length leg', () => {
    expect(buildWarpView(inTransit(), 0, 0).progress).toBe(0);
  });

  it('lists the contract served by the destination, with its payout', () => {
    const state = inTransit({
      activeContracts: [contract(target?.id ?? ''), contract('elsewhere')],
    });
    const cards = buildWarpView(state, 0, 300).waitCards;
    expect(cards.map((c) => c.title)).toContain('Deliver: Amara Okafor');
    expect(cards.find((c) => c.id === 'job-1')?.detail).toBe('Pays 480 CR on arrival');
    expect(cards.filter((c) => c.id === 'job-1')).toHaveLength(1);
  });

  it('shows the destination details only once the system is on the map', () => {
    const hidden = inTransit({
      revealedNodeIds: base.revealedNodeIds.filter((id) => id !== target?.id),
    });
    expect(buildWarpView(hidden, 0, 300).waitCards.some((c) => c.id === 'system')).toBe(false);
    const shown = buildWarpView(inTransit(), 0, 300).waitCards.find((c) => c.id === 'system');
    expect(shown?.title).toBe(`${target?.name} Details`);
  });

  it('hides an unscanned destination behind ??? and never lists its hints', () => {
    const card = buildWarpView(inTransit(), 0, 300).waitCards.find((c) => c.id === 'system');
    expect(card?.detail).toBe('???');
    expect(card?.chips).toBeUndefined();
    expect(JSON.stringify(card)).not.toContain('may hold');
  });

  it('counts planets and moons and lists only minerals of scanned bodies once scanned', () => {
    const bodies = base.universeBodies[target?.id ?? ''] ?? [];
    const scannedBody = bodies.find((b) => b.minableElements.length > 0);
    const state = inTransit({
      scannedSystemIds: [...base.scannedSystemIds, target?.id ?? ''],
      scannedBodyIds: [...base.scannedBodyIds, scannedBody?.id ?? ''],
    });
    const card = buildWarpView(state, 0, 300).waitCards.find((c) => c.id === 'system');
    const planets = bodies.filter((b) => b.kind === 'planet').length;
    const moons = bodies.filter((b) => b.kind === 'moon').length;
    expect(card?.detail.startsWith(`${planets} planet${planets === 1 ? '' : 's'} · `)).toBe(true);
    expect(card?.detail).toContain(`${moons} moon${moons === 1 ? '' : 's'}`);
    expect(card?.chips?.length).toBeGreaterThan(0);
    for (const symbol of scannedBody?.minableElements ?? []) {
      expect(card?.chips).toContain(getElementBySymbol(symbol)?.name ?? symbol);
    }
  });

  it('says so when a scanned system has no minerals on its scanned bodies', () => {
    const state = inTransit({
      scannedSystemIds: [...base.scannedSystemIds, target?.id ?? ''],
      scannedBodyIds: [],
    });
    const card = buildWarpView(state, 0, 300).waitCards.find((c) => c.id === 'system');
    expect(card?.detail).toMatch(/no minerals identified yet$/);
    expect(card?.chips).toEqual([]);
  });

  it('is empty without an active hop', () => {
    expect(buildWarpView({ ...base, activeHop: null }, 0, 300)).toMatchObject({
      arrivesIn: '0:00',
      waitCards: [],
    });
  });
});
