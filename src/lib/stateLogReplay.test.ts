/**
 * State-log replay contract.
 *
 * A bug report ships the `space_idle_logs` ring buffer (initial snapshot + the
 * logged actions). That is only useful if replaying those actions through the
 * pure `gameReducer` deterministically reproduces the exact final `GameState`.
 *
 * Scope: the logger intentionally suppresses steady-state `TICK`s (no phase or
 * milestone change). A session containing such ticks cannot be replayed from the
 * log alone, so the sessions recorded here only dispatch discrete actions and
 * ticks that cross a milestone; `recordSession` asserts nothing was suppressed.
 */
import { describe, expect, it } from 'vitest';
import { createInitialGameState, type GameAction, type GameState } from '@/engine/gameStateMachine';
import { getDirectNeighborIds, getEdgeTravelMetrics } from '@/engine/starMapDiscovery';
import {
  withStateTransitionLogging,
  type LoggedAction,
  type StateTransitionLogEntry,
} from '@/engine/stateLogger';
import { createLogStorage } from '@/lib/logStorage';
import { deepFreeze } from '@/test/deepFreeze';
import { gameReducer } from '@/game/gameReducer';

const SEED = 'state-log-replay-seed';

const tick = (seconds: number): GameAction => ({
  type: 'TICK',
  payload: { deltaMs: seconds * 1000, deltaSeconds: seconds },
});

/** Scripted session: install, scan, land, mine, take off, chart a route and warp. */
function buildSession(initial: GameState): readonly GameAction[] {
  const body = (initial.universeBodies.sol ?? []).find(
    (b) => b.safety === 'Safe' && b.minableElements.length > 0
  );
  if (!body) throw new Error('test setup: sol has no minable safe body');
  const neighbor = getDirectNeighborIds('sol', initial.universeEdges).find(
    (id) =>
      !initial.universeEdges.some(
        (e) =>
          e.hasPirates &&
          [e.sourceId, e.targetId].includes(id) &&
          [e.sourceId, e.targetId].includes('sol')
      )
  );
  if (!neighbor) throw new Error('test setup: sol has no pirate-free neighbour');
  const lane = initial.universeEdges.find(
    (e) => [e.sourceId, e.targetId].includes(neighbor) && [e.sourceId, e.targetId].includes('sol')
  );
  if (!lane) throw new Error('test setup: no lane from sol to the neighbour');
  const leg = getEdgeTravelMetrics(lane.distanceLY);
  return [
    { type: 'COMPLETE_INSTALL', payload: { isStandalone: true, existingRun: false } },
    { type: 'TOGGLE_SYSTEM_MENU' },
    { type: 'TOGGLE_SYSTEM_MENU' },
    { type: 'SCAN_CURRENT_SYSTEM' },
    { type: 'SELECT_BODY', payload: { bodyId: body.id } },
    { type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: body.id } },
    { type: 'APPROACH_LANDING' },
    { type: 'MINIGAME_ASSIST' },
    { type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: body.minableElements[0] } },
    {
      type: 'ADVANCE_MINING',
      payload: { elementSymbol: body.minableElements[0], units: 3, atomicNumber: 26 },
    },
    { type: 'TAKE_OFF' },
    { type: 'BACK_TO_SYSTEM' },
    { type: 'PLOT_ROUTE_NODE', payload: { nodeId: neighbor } },
    { type: 'SAVE_ROUTE_SLOT' },
    {
      type: 'ENGAGE_WARP',
      payload: { firstLegEnergyCost: leg.energyCost, firstLegSeconds: leg.durationSeconds },
    },
    tick(leg.durationSeconds),
  ];
}

interface Recording {
  readonly initial: GameState;
  readonly final: GameState;
  readonly entries: readonly StateTransitionLogEntry[];
}

/** Dispatch through the production logging wrapper and capture what it records. */
function recordSession(initial: GameState, actions: readonly GameAction[]): Recording {
  const entries: StateTransitionLogEntry[] = [];
  const reducer = withStateTransitionLogging(gameReducer, {
    clock: () => entries.length + 1,
    onEntry: (entry) => entries.push(entry),
  });
  let state = deepFreeze(initial);
  actions.forEach((action, index) => {
    state = deepFreeze(reducer(state, action));
    expect(entries.length, `action #${index} (${action.type}) must be logged`).toBe(index + 1);
  });
  return { initial, final: state, entries };
}

const isReplayable = (action: LoggedAction): action is GameAction =>
  !(action.type === 'MINIGAME_SUBMIT' && !('log' in action.payload));

/** A logged MINIGAME_SUBMIT holds only counts, so a log that contains one cannot be replayed. */
const replayable = (entries: readonly StateTransitionLogEntry[]): readonly GameAction[] =>
  entries.map((entry) => entry.action).filter(isReplayable);

const replay = (initial: GameState, actions: readonly GameAction[]): GameState =>
  actions.reduce(gameReducer, initial);

describe('state log replay contract', () => {
  const initial = createInitialGameState(SEED);
  const recording = recordSession(initial, buildSession(initial));
  const loggedActions = replayable(recording.entries);

  it('records a non-trivial session that actually traverses several phases', () => {
    const phases = new Set(recording.entries.map((entry) => entry.toPhase));
    expect(phases.size).toBeGreaterThanOrEqual(4);
    expect(recording.final).not.toEqual(initial);
  });

  it('replaying the logged actions reproduces the exact final GameState', () => {
    expect(replay(initial, loggedActions)).toEqual(recording.final);
  });

  it('is deterministic: replaying twice yields identical states and does not mutate the baseline', () => {
    const frozen = deepFreeze(createInitialGameState(SEED));
    expect(replay(frozen, loggedActions)).toEqual(replay(frozen, loggedActions));
  });

  it('chains phases exactly as logged (each entry starts where the previous ended)', () => {
    recording.entries.forEach((entry, index) => {
      if (index > 0) expect(entry.fromPhase).toBe(recording.entries[index - 1].toPhase);
    });
    expect(recording.entries.at(-1)?.toPhase).toBe(recording.final.gamePhase);
  });

  it('survives the space_idle_logs storage round trip (structured-clone / JSON safe)', () => {
    const storage = createLogStorage();
    storage.resetBaseline(initial);
    recording.entries.forEach((entry) => storage.appendEntry(entry));
    const persisted = JSON.parse(JSON.stringify(storage.getLogSnapshotSync())) as {
      entries: StateTransitionLogEntry[];
      initialSnapshot: GameState;
    };
    expect(persisted.entries).toHaveLength(recording.entries.length);
    const restored = replay(persisted.initialSnapshot, replayable(persisted.entries));
    expect(restored).toEqual(recording.final);
  });

  it('replaying a prefix of the log lands on the state recorded at that point', () => {
    const cut = 8;
    const prefix = recordSession(initial, loggedActions.slice(0, cut));
    expect(replay(initial, loggedActions.slice(0, cut))).toEqual(prefix.final);
  });
});
