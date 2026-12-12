import { describe, expect, it } from 'vitest';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import { miningCycleSeconds } from '@/engine/mining';
import { computePirateToll } from '@/engine/pirates';
import { generateUniverseFromSeed } from '@/engine/universeGenerator';
import { landProbe } from '@/test/lander';
import { winAmbush } from '@/test/pirateHelpers';
import { gameReducer } from '@/game/gameReducer';

const landed = (overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialGameState('mining-pirates-seed'),
  gamePhase: 'LANDED_MINING',
  miningElement: 'Fe',
  ...overrides,
});

const tick = (s: number) => ({
  type: 'TICK' as const,
  payload: { deltaMs: s * 1000, deltaSeconds: s },
});

describe('engine-owned mining timer', () => {
  const cycle = miningCycleSeconds('Fe');

  it('accrues progress without yielding a unit before the cycle completes', () => {
    const r = gameReducer(landed(), tick(cycle - 1));
    expect(r.cargo.Fe).toBeUndefined();
    expect(r.miningProgressSeconds).toBeCloseTo(cycle - 1);
  });

  it('completes a cycle: +1 unit, discovers the element, carries surplus time', () => {
    const r = gameReducer(landed(), tick(cycle + 5));
    expect(r.cargo.Fe).toBe(1);
    expect(r.discoveredElementIds).toContain(26);
    expect(r.miningProgressSeconds).toBeCloseTo(5);
  });

  it('completes several cycles from one large tick', () => {
    expect(gameReducer(landed(), tick(cycle * 3)).cargo.Fe).toBe(3);
  });

  it('TIME_SKIP_CLICK accelerates the active cycle', () => {
    const r = gameReducer(landed({ miningProgressSeconds: cycle - 1 }), {
      type: 'TIME_SKIP_CLICK',
      payload: { comboTier: 10 },
    });
    expect(r.cargo.Fe).toBe(1);
  });

  it('does nothing without a selected element, and resets on element change / take-off', () => {
    expect(gameReducer(landed({ miningElement: null }), tick(999)).cargo).toEqual({});
    const switched = gameReducer(landed({ miningProgressSeconds: 7 }), {
      type: 'SELECT_MINING_ELEMENT',
      payload: { elementSymbol: 'H' },
    });
    expect(switched.miningProgressSeconds).toBe(0);
    const same = gameReducer(landed({ miningProgressSeconds: 7 }), {
      type: 'SELECT_MINING_ELEMENT',
      payload: { elementSymbol: 'Fe' },
    });
    expect(same.miningProgressSeconds).toBe(7);
    expect(gameReducer(landed({ miningProgressSeconds: 7 }), { type: 'TAKE_OFF' })).toMatchObject({
      miningProgressSeconds: 0,
      miningElement: null,
    });
  });
});

describe('landing auto-starts extraction', () => {
  const base = createInitialGameState('mining-auto-seed');
  const body = base.universeBodies.sol?.find(
    (b) => b.safety === 'Safe' && b.minableElements.length > 0
  );
  if (!body) throw new Error('fixture: safe minable Sol body');
  const first = body.minableElements[0] ?? '';
  const onSurface = (overrides: Partial<GameState> = {}): GameState => ({
    ...base,
    gamePhase: 'LANDED_MINING',
    selectedBodyId: body.id,
    scannedBodyIds: [body.id],
    miningElement: null,
    ...overrides,
  });
  const orbiting = (): GameState => onSurface({ gamePhase: 'ORBITING_BODY', miningElement: null });

  it('starting the landing run lands with the first minable element selected', () => {
    const entered = gameReducer(orbiting(), { type: 'APPROACH_LANDING' });
    expect(entered.gamePhase).toBe('MINIGAME');
    const r = landProbe(entered);
    expect(r.gamePhase).toBe('LANDED_MINING');
    expect(r.miningElement).toBe(first);
    expect(r.miningProgressSeconds).toBe(0);
  });

  it('time cannot be skipped during the landing run; winning it lands with the element selected', () => {
    const entered = gameReducer(orbiting(), { type: 'APPROACH_LANDING' });
    expect(gameReducer(entered, { type: 'TIME_SKIP_CLICK', payload: { comboTier: 0 } })).toBe(
      entered
    );
    const r = landProbe(entered);
    expect(r.gamePhase).toBe('LANDED_MINING');
    expect(r.miningElement).toBe(first);
  });

  it('the extraction cycle counts up on its own after touchdown (no element tap needed)', () => {
    const landedState = landProbe(gameReducer(orbiting(), { type: 'APPROACH_LANDING' }));
    const later = gameReducer(landedState, tick(5));
    expect(later.miningProgressSeconds).toBeCloseTo(5);
  });

  it('heals a landed state that has no element (older saves) on the next tick or skip', () => {
    expect(gameReducer(onSurface(), tick(3))).toMatchObject({ miningElement: first });
    const skipped = gameReducer(onSurface(), {
      type: 'TIME_SKIP_CLICK',
      payload: { comboTier: 0 },
    });
    expect(skipped.miningElement).toBe(first);
    expect(skipped.miningProgressSeconds).toBeCloseTo(1);
  });

  it('never overrides the element the player already chose', () => {
    const other = body.minableElements[1] ?? first;
    const r = gameReducer(onSurface({ miningElement: other }), tick(3));
    expect(r.miningElement).toBe(other);
  });

  it('only defaults while landed: orbit does not start mining', () => {
    const r = gameReducer(onSurface({ gamePhase: 'ORBITING_BODY' }), tick(3));
    expect(r.miningElement).toBeNull();
  });
});

describe('seeded pirate lanes', () => {
  const universe = generateUniverseFromSeed('pirate-lane-seed');

  it('is deterministic and spares every Sol lane', () => {
    expect(generateUniverseFromSeed('pirate-lane-seed').universeEdges).toEqual(
      universe.universeEdges
    );
    const solLanes = universe.universeEdges.filter(
      (e) => e.sourceId === 'sol' || e.targetId === 'sol'
    );
    expect(solLanes.every((e) => !e.hasPirates)).toBe(true);
  });

  it('pirates some, but not all, other lanes', () => {
    const others = universe.universeEdges.filter(
      (e) => e.sourceId !== 'sol' && e.targetId !== 'sol'
    );
    const pirated = others.filter((e) => e.hasPirates).length;
    expect(pirated).toBeGreaterThan(0);
    expect(pirated).toBeLessThan(others.length);
  });

  function inTransitOn(hasPirates: boolean): GameState {
    const base = createInitialGameState('pirate-lane-seed');
    const edge = base.universeEdges.find(
      (e) => e.sourceId !== 'sol' && e.targetId !== 'sol' && e.hasPirates === hasPirates
    );
    if (!edge) throw new Error('test setup: no such lane');
    return {
      ...base,
      gamePhase: 'IN_TRANSIT',
      currentLocationId: edge.sourceId,
      activeRoute: [edge.targetId],
      activeHop: {
        fromNodeId: edge.sourceId,
        toNodeId: edge.targetId,
        remainingSeconds: 60,
        energyCost: 2,
      },
    };
  }

  it('a pirated lane ambushes before any travel time elapses, once per leg', () => {
    const ambushed = gameReducer(inTransitOn(true), tick(10));
    expect(ambushed.gamePhase).toBe('MINIGAME');
    expect(ambushed.activeHop?.remainingSeconds).toBe(60);
    const resumed = winAmbush(ambushed);
    expect(gameReducer(resumed, tick(10)).activeHop?.remainingSeconds).toBe(50);
  });

  it('a clear lane never ambushes', () => {
    expect(gameReducer(inTransitOn(false), tick(10)).gamePhase).toBe('IN_TRANSIT');
  });
});

describe('pirate toll (engine-owned)', () => {
  it('takes half of the most valuable stack, at least 1; empty hold → nothing', () => {
    expect(computePirateToll({ Fe: 10, Au: 4 })).toEqual({ Au: 2 });
    expect(computePirateToll({ H: 1 })).toEqual({ H: 1 });
    expect(computePirateToll({})).toEqual({});
  });

  it('ACKNOWLEDGE_PIRATE_LOSS applies the toll when the caller names none', () => {
    const state = {
      ...createInitialGameState('toll-seed'),
      gamePhase: 'PIRATE_LOSS' as const,
      cargo: { Fe: 10, Au: 4 },
    };
    const r = gameReducer(state, { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: {} });
    expect(r.cargo).toEqual({ Fe: 10, Au: 2 });
  });
});
