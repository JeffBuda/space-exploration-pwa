/**
 * Shared fixtures for the AutoBot tests: a calm, fully deterministic universe (no pirated lanes,
 * one safe planet per system) and helpers that play the parts of the game the planner waits on
 * (a finished scan minigame, the clock running a hop to its end). Test-only module.
 */
import { INITIAL_AUTOBOT_CHARTER } from '@/engine/autobotCharter';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { INITIAL_MINIGAMES } from '@/engine/gameStateMachine.minigames';
import type {
  AutoBotCharter,
  AutoBotStandingOrders,
  CelestialBody,
  GameAction,
  GameState,
} from '@/engine/gameStateMachine.types';
import { SCAN_MINIGAME } from '@/engine/minigames/minigame.types';
import { gameReducer } from '@/game/gameReducer';

export const AUTOBOT_SEED = 'autobot-seed-34';

export function planetOf(
  systemId: string,
  index = 0,
  safety: CelestialBody['safety'] = 'Safe'
): CelestialBody {
  return {
    id: `${systemId}:p${String(index)}`,
    systemId,
    parentBodyId: null,
    kind: 'planet',
    name: `${systemId} ${String(index + 1)}`,
    safety,
    resourceHints: [],
    minableElements: [],
  };
}

export function moonOf(systemId: string, index = 0): CelestialBody {
  return {
    ...planetOf(systemId, index),
    id: `${systemId}:p0:m${String(index)}`,
    parentBodyId: `${systemId}:p0`,
    kind: 'moon',
    name: `${systemId} moon ${String(index + 1)}`,
  };
}

/** A running charter in a calm universe: the ship is at the Sol hub, Sol already scanned. */
export function autobotState(
  overrides: Partial<GameState> = {},
  charter: Partial<AutoBotCharter> = {},
  orders: Partial<AutoBotStandingOrders> = {}
): GameState {
  const created = createInitialGameState(AUTOBOT_SEED);
  const base: GameState = {
    ...created,
    gamePhase: 'STAR_SYSTEM_HUB',
    credits: 1000,
    universeEdges: created.universeEdges.map((edge) => ({ ...edge, hasPirates: false })),
    universeBodies: Object.fromEntries(
      Object.keys(created.universeNodes).map((id) => [id, [planetOf(id)]])
    ),
  };
  return {
    ...base,
    autobot: {
      ...INITIAL_AUTOBOT_CHARTER,
      mode: 'ACTIVE',
      statusReason: 'Charter started',
      ...charter,
      orders: { ...INITIAL_AUTOBOT_CHARTER.orders, ...orders },
    },
    ...overrides,
  };
}

/** The systems one lane from Sol, nearest first (ties by id): the survey's first targets. */
export function neighboursOf(state: GameState, systemId: string): readonly string[] {
  return state.universeEdges
    .filter((edge) => edge.sourceId === systemId || edge.targetId === systemId)
    .map((edge) => ({
      id: edge.sourceId === systemId ? edge.targetId : edge.sourceId,
      distance: edge.distanceLY,
    }))
    .sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id))
    .map((entry) => entry.id);
}

/** Marks every body of `systemId` scanned, as a won scan minigame would. */
export function withScanned(state: GameState, systemId: string): GameState {
  const ids = (state.universeBodies[systemId] ?? []).map((body) => body.id);
  return { ...state, scannedBodyIds: [...state.scannedBodyIds, ...ids] };
}

/** The game side of a body-scan or undock minigame that the player won. */
export function winMinigame(state: GameState): GameState {
  const active = state.minigames.active;
  if (state.gamePhase !== 'MINIGAME' || active === null) return state;
  if (active.kind === SCAN_MINIGAME && state.selectedBodyId !== null) {
    return {
      ...state,
      gamePhase: 'ORBITING_BODY',
      scannedBodyIds: [...state.scannedBodyIds, state.selectedBodyId],
      minigames: INITIAL_MINIGAMES,
    };
  }
  return { ...state, gamePhase: 'STAR_SYSTEM_HUB', minigames: INITIAL_MINIGAMES };
}

/** Runs the clock until the hop in flight lands. */
export function arrive(state: GameState): GameState {
  let current = state;
  for (let guard = 0; guard < 200 && current.gamePhase === 'IN_TRANSIT'; guard += 1) {
    current = gameReducer(current, {
      type: 'TICK',
      payload: { deltaMs: 60_000, deltaSeconds: 60 },
    });
  }
  return current;
}

export const BOOKKEEPING: ReadonlySet<GameAction['type']> = new Set([
  'RECORD_AUTOBOT_STEP',
  'SET_AUTOBOT_MODE',
]);
