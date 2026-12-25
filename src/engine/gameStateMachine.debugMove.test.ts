import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import { createInitialGameState } from './gameStateMachine';
import type { CelestialBody, GameAction, GameState } from './gameStateMachine.types';

const BASE: GameState = {
  ...createInitialGameState('debug-move-seed'),
  gamePhase: 'STAR_SYSTEM_HUB',
};

const ALL_BODIES: readonly CelestialBody[] = Object.values(BASE.universeBodies).flat();
const FAR_SYSTEM_ID = Object.keys(BASE.universeNodes).find(
  (id) => id !== 'sol' && !BASE.revealedNodeIds.includes(id)
);
const MOON = ALL_BODIES.find((body) => body.kind === 'moon' && body.systemId !== 'sol');

const move = (state: GameState, placeId: unknown): GameState =>
  gameReducer(state, { type: 'DEBUG_MOVE_PLAYER', payload: { placeId } } as GameAction);

describe('DEBUG_MOVE_PLAYER to a system', () => {
  it('parks the ship at an unrevealed system and makes it known and visited', () => {
    if (FAR_SYSTEM_ID === undefined) throw new Error('the test sector has no far system');
    const next = move(BASE, FAR_SYSTEM_ID);
    expect(next.currentLocationId).toBe(FAR_SYSTEM_ID);
    expect(next.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(next.selectedBodyId).toBeNull();
    expect(next.revealedNodeIds).toContain(FAR_SYSTEM_ID);
    expect(next.visitedSystemIds).toContain(FAR_SYSTEM_ID);
    expect(next.universeNodes[FAR_SYSTEM_ID].isDiscovered).toBe(true);
  });

  it('drops a flight in progress and the plotted route', () => {
    if (FAR_SYSTEM_ID === undefined) throw new Error('the test sector has no far system');
    const flying: GameState = {
      ...BASE,
      gamePhase: 'IN_TRANSIT',
      activeHop: {
        fromNodeId: 'sol',
        toNodeId: BASE.revealedNodeIds[1],
        remainingSeconds: 40,
        energyCost: 3,
      },
      activeRoute: [BASE.revealedNodeIds[1]],
      ambushTriggeredThisLeg: true,
    };
    const next = move(flying, FAR_SYSTEM_ID);
    expect(next.activeHop).toBeNull();
    expect(next.activeRoute).toEqual([]);
    expect(next.ambushTriggeredThisLeg).toBe(false);
    expect(next.gamePhase).toBe('STAR_SYSTEM_HUB');
  });

  it('leaves a landed body and stops its mining', () => {
    const body = ALL_BODIES[0];
    const landed: GameState = {
      ...BASE,
      gamePhase: 'LANDED_MINING',
      currentLocationId: body.systemId,
      selectedBodyId: body.id,
      miningElement: 'Fe',
      miningProgressSeconds: 12,
    };
    const next = move(landed, 'sol');
    expect(next.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(next.miningElement).toBeNull();
    expect(next.miningProgressSeconds).toBe(0);
  });

  it('does not cost energy or credits', () => {
    if (FAR_SYSTEM_ID === undefined) throw new Error('the test sector has no far system');
    const next = move(BASE, FAR_SYSTEM_ID);
    expect(next.currentEnergy).toBe(BASE.currentEnergy);
    expect(next.credits).toBe(BASE.credits);
  });
});

describe('DEBUG_MOVE_PLAYER to a body', () => {
  it('puts the ship in orbit of a moon in its own system', () => {
    if (MOON === undefined) throw new Error('the test sector has no moon outside Sol');
    const next = move(BASE, MOON.id);
    expect(next.gamePhase).toBe('ORBITING_BODY');
    expect(next.currentLocationId).toBe(MOON.systemId);
    expect(next.selectedBodyId).toBe(MOON.id);
    expect(next.revealedNodeIds).toContain(MOON.systemId);
  });

  it('puts the ship in orbit of a planet', () => {
    const planet = ALL_BODIES.find((body) => body.kind === 'planet' && body.systemId !== 'sol');
    if (planet === undefined) throw new Error('the test sector has no planet outside Sol');
    const next = move(BASE, planet.id);
    expect(next.selectedBodyId).toBe(planet.id);
    expect(next.currentLocationId).toBe(planet.systemId);
  });
});

describe('DEBUG_MOVE_PLAYER refusals', () => {
  it.each([
    ['an unknown place', 'no-such-place'],
    ['an inherited key', 'constructor'],
    ['an empty id', ''],
    ['a number', 7],
    ['nothing', undefined],
    ['null', null],
  ])('leaves the ship where it is for %s', (_label, placeId) => {
    expect(move(BASE, placeId).currentLocationId).toBe(BASE.currentLocationId);
    expect(move(BASE, placeId).gamePhase).toBe(BASE.gamePhase);
  });

  it.each(['INSTALL_GATE', 'MINIGAME', 'END_GAME', 'PIRATE_LOSS'] as const)(
    'refuses to move the ship on the %s screen',
    (gamePhase) => {
      const stuck: GameState = { ...BASE, gamePhase };
      expect(move(stuck, 'sol').currentLocationId).toBe(stuck.currentLocationId);
      expect(move(stuck, MOON?.id ?? 'sol').gamePhase).toBe(gamePhase);
    }
  );

  it('still marks the run as having used a debug command', () => {
    expect(move(BASE, 'no-such-place').debug.commandUsed).toBe(true);
  });
});
