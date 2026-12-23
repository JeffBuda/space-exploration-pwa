import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import { BASE, SOL_NEIGHBORS } from '@/test/phaseStates';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { hostInputOf } from '../../../tests/pybot/support/helperHost';
import { shadowCheckOf } from '../../../tests/pybot/support/shadowCheck';
import { runAndPlan, type PlannedRunInput } from '../host/runAndPlan';
import { emptyMemory } from '../vm/memory';
import { seededRandom } from '../vm/random/mersenne';

/**
 * Charter S3-4, the v1 helper library played headlessly (L9).
 * Active minigames are resolved by the host via d100 assist + result acknowledgement without
 * calling the Python script, matching the live AutoPylot runner.
 */

const MAX_RUNS = 400;
const TICK = { type: 'TICK' as const, payload: { deltaMs: 10_000, deltaSeconds: 10 } };

function startState(): GameState {
  return {
    ...BASE,
    gamePhase: 'STAR_SYSTEM_HUB',
    scannedSystemIds: BASE.scannedSystemIds.filter((id) => id !== BASE.currentLocationId),
    scannedBodyIds: [],
    selectedBodyId: null,
  };
}

/** Host auto-resolution of active minigames via d100 roll without invoking the Python script. */
function resolveHostMinigameStep(state: GameState): GameState | null {
  if (state.minigames.pendingResult) {
    return gameReducer(state, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
  }
  if (state.minigames.active !== null) {
    return gameReducer(state, { type: 'MINIGAME_ASSIST' });
  }
  return null;
}

function inputFor(state: GameState): PlannedRunInput {
  return {
    ...hostInputOf(state),
    changesGame: shadowCheckOf(state, gameReducer),
    callable: () => true,
  };
}

interface Playthrough {
  readonly state: GameState;
  readonly runs: number;
}

function playUntil(
  source: string,
  initial: GameState,
  finished: (state: GameState) => boolean
): Playthrough {
  const program = assertAccepted(source);
  const loop = (state: GameState, runs: number): Playthrough => {
    if (finished(state) || runs >= MAX_RUNS) {
      return { state, runs };
    }
    const minigameResolved = resolveHostMinigameStep(state);
    if (minigameResolved !== null) {
      return loop(minigameResolved, runs + 1);
    }
    const planned = runAndPlan(program, inputFor(state), emptyMemory(), seededRandom(0));
    expect(planned.report.outcome.status, JSON.stringify(planned.report.outcome)).not.toBe(
      'raised'
    );
    const next =
      planned.actions.length === 0
        ? gameReducer(state, TICK)
        : planned.actions.reduce((current, action) => gameReducer(current, action), state);
    return loop(next, runs + 1);
  };
  return loop(initial, 0);
}

const SURVEY_SOURCE = [
  'from pybot.v1 import survey',
  '',
  'def main():',
  '    return survey()',
  '',
].join('\n');

function surveyed(state: GameState): boolean {
  const observation = observe(state, REGISTRY);
  return (
    observation.scannedSystemIds.includes(observation.currentLocationId) &&
    observation.bodies.every((body) => body.scanned)
  );
}

describe('charter S3-4 (L9): a survey script built from the v1 library scans the start system', () => {
  it('scans the system and every body in it, with every command accepted by the engine', () => {
    const result = playUntil(SURVEY_SOURCE, startState(), (state) => {
      const observation = observe(state, REGISTRY);
      return surveyed(state) && observation.gamePhase === 'STAR_SYSTEM_HUB';
    });
    expect(surveyed(result.state)).toBe(true);
    expect(result.runs).toBeLessThan(MAX_RUNS);
  });
});

const travelSource = (target: string): string =>
  [
    'from pybot.v1 import survey, travel',
    '',
    'def main():',
    '    action = survey()',
    '    if action is not None:',
    '        return action',
    `    return travel("${target}")`,
    '',
  ].join('\n');

describe('charter S3-4 (L9): a travel script built from the v1 library reaches a neighbour', () => {
  it('surveys the start system, then warps to a neighbour and stops there', () => {
    const target = SOL_NEIGHBORS[0] ?? '';
    const result = playUntil(travelSource(target), startState(), (state) => {
      const observation = observe(state, REGISTRY);
      return observation.currentLocationId === target && observation.activeHop === null;
    });
    expect(observe(result.state, REGISTRY).currentLocationId).toBe(target);
    expect(result.runs).toBeLessThan(MAX_RUNS);
  });
});
