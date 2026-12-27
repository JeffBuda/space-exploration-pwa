/**
 * Tester reveal: put systems on the map as if the ship had seen them, or scanned them (which also
 * reveals their neighbours and charts their lanes, exactly as a real scan does). Every payload comes
 * from free text, so unknown ids are ignored and a request that changes nothing returns the same state.
 */
import { lookup } from '../lib/records';
import type { GameAction, GameState } from './gameStateMachine.types';
import { revealAdjacentOnSystemScan } from './starMapDiscovery';

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null;

function knownIds(state: GameState, ids: unknown): readonly string[] {
  if (!Array.isArray(ids)) return [];
  const wanted: readonly unknown[] = ids;
  return wanted.filter(
    (id): id is string => typeof id === 'string' && lookup(state.universeNodes, id) !== undefined
  );
}

function scanned(state: GameState, ids: readonly string[]): GameState {
  const scan = ids
    .filter((id) => !state.scannedSystemIds.includes(id))
    .reduce(
      (found, id) =>
        revealAdjacentOnSystemScan(
          found.universeNodes,
          found.revealedNodeIds,
          found.scannedSystemIds,
          id,
          state.universeEdges
        ),
      {
        universeNodes: state.universeNodes,
        revealedNodeIds: state.revealedNodeIds,
        scannedSystemIds: state.scannedSystemIds,
      }
    );
  return scan.scannedSystemIds.length === state.scannedSystemIds.length
    ? state
    : { ...state, ...scan };
}

function revealed(state: GameState, ids: readonly string[]): GameState {
  const next = [...new Set([...state.revealedNodeIds, ...ids])];
  return next.length === state.revealedNodeIds.length ? state : { ...state, revealedNodeIds: next };
}

export function revealSystems(state: GameState, payload: unknown): GameState {
  if (!isRecord(payload) || typeof payload.scan !== 'boolean') return state;
  const ids = knownIds(state, payload.systemIds);
  return payload.scan ? scanned(state, ids) : revealed(state, ids);
}

export const handleDebugReveal = (state: GameState, action: GameAction): GameState =>
  action.type === 'DEBUG_REVEAL' ? revealSystems(state, action.payload) : state;
