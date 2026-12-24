/**
 * Deterministic offline catch-up runner for AutoPylot (`pybot`).
 * Advances an ACTIVE AutoPylot script through `elapsedSeconds` using the exact same pure
 * `step()` + `TICK` transitions as live play, with bounded fast-forward across idle stretches
 * so wake-up stays fast on mobile while matching live determinism.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { resolveOfflineProgression, type PyBotOfflineAdvancer } from '@/engine/offlineProgression';
import type { HackBotTurnEvaluator } from '@/engine/hackBotTurn.types';
import type { ProbeTurnEvaluator } from '@/engine/probe.types';
import { gameReducer } from '@/game/gameReducer';
import { lookup } from '@/lib/records';
import { isRegistryCallable } from '@/pybot/host/intents';
import { step } from '@/pybot/runner';
import { tickDeltaFor } from '@/pybot/runner/fastForward';
import {
  checkPyBotScript,
  observeGameForPyBot,
  toGameActions,
  toPyBotRunnerState,
  toPyBotSlice,
  type PyBotStepReducer,
} from './pybotRuntime';

const MAX_OFFLINE_STEPS = 400;
const MIN_TICK_SECONDS = 0.05;

function destinationHasSpaceportOf(state: GameState): boolean {
  const targetId = state.activeHop?.toNodeId ?? state.currentLocationId;
  return lookup(state.universeNodes, targetId)?.hasSpaceport ?? false;
}

function finishRemainingOffline(
  state: GameState,
  remainingSeconds: number,
  evaluateProbeTurn?: ProbeTurnEvaluator,
  evaluateHackBotTurn?: HackBotTurnEvaluator
): GameState {
  if (remainingSeconds <= MIN_TICK_SECONDS) return state;
  const baseMs = 1_000;
  return resolveOfflineProgression(
    state,
    baseMs + remainingSeconds * 1000,
    baseMs,
    destinationHasSpaceportOf(state),
    evaluateProbeTurn,
    undefined,
    evaluateHackBotTurn
  ).state;
}

function advanceOneTick(
  state: GameState,
  deltaSeconds: number,
  reduce: PyBotStepReducer
): GameState {
  return reduce(state, {
    type: 'TICK',
    payload: {
      deltaMs: deltaSeconds * 1000,
      deltaSeconds,
      destinationHasSpaceport: destinationHasSpaceportOf(state),
    },
  });
}

function runOfflinePyBotLoop(
  initial: GameState,
  elapsedSeconds: number,
  reduce: PyBotStepReducer,
  evaluateProbeTurn?: ProbeTurnEvaluator,
  evaluateHackBotTurn?: HackBotTurnEvaluator
): GameState {
  if (initial.pybot.mode !== 'ACTIVE' || initial.pybot.source.trim() === '') {
    return finishRemainingOffline(initial, elapsedSeconds, evaluateProbeTurn, evaluateHackBotTurn);
  }
  const checked = checkPyBotScript(initial.pybot.source);
  if (!checked.ok) {
    return finishRemainingOffline(initial, elapsedSeconds, evaluateProbeTurn, evaluateHackBotTurn);
  }

  const endElapsed = initial.elapsedSeconds + elapsedSeconds;
  let current: GameState = {
    ...initial,
    pybot: { ...initial.pybot, offlineSeconds: elapsedSeconds },
  };
  let steps = 0;

  while (
    steps < MAX_OFFLINE_STEPS &&
    current.pybot.mode === 'ACTIVE' &&
    current.gamePhase !== 'INSTALL_GATE' &&
    current.gamePhase !== 'END_GAME'
  ) {
    const runnerState = toPyBotRunnerState(current.pybot, current.originalSeed);
    const result = step<GameState>(current, runnerState, {
      reduce: (state, action) => {
        const valid = toGameActions([action]).at(0);
        return valid !== undefined ? reduce(state, valid) : state;
      },
      observe: observeGameForPyBot,
      program: checked.program,
      callable: isRegistryCallable,
    });

    if (result.executed) {
      const commit = toPyBotSlice(result.pybot, current.pybot.lastVerifiedSnapshot);
      const next = reduce(current, {
        type: 'PYBOT_STEP',
        payload: { commit, actions: toGameActions(result.actions) },
      });
      if (next !== current) {
        current = next;
        steps += 1;
      }
    }

    const remaining = endElapsed - current.elapsedSeconds;
    if (remaining <= MIN_TICK_SECONDS || current.pybot.mode !== 'ACTIVE') break;

    const deltaSeconds = computeOfflineStepDelta(
      current,
      endElapsed,
      remaining,
      result.actions.length > 0
    );
    current = advanceOneTick(current, deltaSeconds, reduce);
    steps += 1;
  }

  const leftover = endElapsed - current.elapsedSeconds;
  return finishRemainingOffline(current, leftover, evaluateProbeTurn, evaluateHackBotTurn);
}

function computeOfflineStepDelta(
  current: GameState,
  endElapsed: number,
  remaining: number,
  acted: boolean
): number {
  if (acted) return Math.min(remaining, MIN_TICK_SECONDS);
  if (current.gamePhase === 'IN_TRANSIT' && current.activeHop !== null) {
    return Math.min(remaining, Math.max(MIN_TICK_SECONDS, current.activeHop.remainingSeconds));
  }
  const latestRunner = toPyBotRunnerState(current.pybot, current.originalSeed);
  const rawDelta = tickDeltaFor(
    current,
    latestRunner,
    { maxGameSeconds: endElapsed, fastForward: true },
    false
  );
  // While holding for solar energy regen, advance in 10s chunks instead of 100ms/1s micro-ticks.
  const holdingEnergy =
    current.pybot.memory._holding === true && current.currentEnergy < current.maxEnergy;
  const effectiveDelta = holdingEnergy ? Math.max(rawDelta, 10) : rawDelta;
  return Math.min(remaining, Math.max(MIN_TICK_SECONDS, effectiveDelta));
}

/** Build a pure `PyBotOfflineAdvancer` bound to `reduce` (defaults to `gameReducer`). */
export function createPyBotOfflineAdvancer(
  reduce: PyBotStepReducer = gameReducer
): PyBotOfflineAdvancer {
  return (state, elapsedSeconds, evaluateProbeTurn, evaluateHackBotTurn) =>
    runOfflinePyBotLoop(state, elapsedSeconds, reduce, evaluateProbeTurn, evaluateHackBotTurn);
}
