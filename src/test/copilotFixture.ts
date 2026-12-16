/**
 * A tiny hand-built sector for Co-Pilot tests, so system names and distances are known:
 *
 *   sol ──3 LY── Kepler-186 ──4 LY── Tesla     Ghost (never revealed)
 *
 * Sol and Kepler-186 are scanned, so both lanes are charted. Sol has a spaceport and two
 * bodies (Earth, and its moon Luna).
 */
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';

function node(id: string, name: string, x: number, extra: Partial<StarNode> = {}): StarNode {
  return {
    id,
    name,
    x,
    y: 0,
    isDiscovered: true,
    hasSpaceport: false,
    isFrontier: false,
    safety: 'Safe',
    bodyCount: 2,
    resourceHints: ['Fe', 'C'],
    ...extra,
  };
}

function body(id: string, name: string, kind: 'planet' | 'moon', extra = {}): CelestialBody {
  return {
    id,
    systemId: 'sol',
    parentBodyId: kind === 'moon' ? 'sol-earth' : null,
    kind,
    name,
    safety: 'Safe',
    resourceHints: ['Fe'],
    minableElements: ['Fe', 'C'],
    ...extra,
  };
}

const EDGES: readonly RouteEdge[] = [
  { id: 'e-sol-kepler', sourceId: 'sol', targetId: 'kepler-186', distanceLY: 3, hasPirates: false },
  {
    id: 'e-kepler-tesla',
    sourceId: 'kepler-186',
    targetId: 'tesla',
    distanceLY: 4,
    hasPirates: false,
  },
  { id: 'e-tesla-ghost', sourceId: 'tesla', targetId: 'ghost', distanceLY: 2, hasPirates: false },
];

/** The same hub state with the d100 minigame assist standing order switched on. Test-only. */
export function withMinigameD100(state: GameState): GameState {
  return {
    ...state,
    autobot: {
      ...state.autobot,
      orders: { ...state.autobot.orders, allowMinigameD100: true },
    },
  };
}

/** A Star System Hub state in the mini sector; `overrides` win over the defaults. */
export function buildCopilotState(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createInitialGameState('copilot-test'),
    universeNodes: {
      sol: node('sol', 'Sol', 0, { hasSpaceport: true }),
      'kepler-186': node('kepler-186', 'Kepler-186', 3, { bodyCount: 5 }),
      tesla: node('tesla', 'Tesla', 7, { isFrontier: true, safety: 'Unsafe' }),
      ghost: node('ghost', 'Ghost', 9),
    },
    universeEdges: EDGES,
    universeBodies: {
      sol: [body('sol-earth', 'Earth', 'planet'), body('sol-luna', 'Luna', 'moon')],
    },
    revealedNodeIds: ['sol', 'kepler-186', 'tesla'],
    scannedSystemIds: ['sol', 'kepler-186'],
    gamePhase: 'STAR_SYSTEM_HUB',
    currentLocationId: 'sol',
    lastSpaceportSystemId: 'sol',
    currentEnergy: 100,
    maxEnergy: 100,
    credits: 1000,
    ...overrides,
  };
}
