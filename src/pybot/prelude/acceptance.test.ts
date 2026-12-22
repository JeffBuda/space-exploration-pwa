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
 * Charter S3-4, the helper library played headlessly (L9; TESTING.md "Prelude helpers"). A script built only from the
 * library, the real reducer and the real universe (L8) does its job: it surveys the start system and every body in it,
 * then travels to a neighbour (a spaceport docks the ship on arrival, as in the game). Each run is planned against the reducer, so a helper that asks for a command the engine
 * refuses faults the test. A minigame's held result is acknowledged by the player here, as the UI does, because
 * PyBot cannot acknowledge it until observe() reports the pending result (PLAN.md, to-do list).
 * Oracle: the engine's own state (the system and its bodies are scanned, the ship is at the neighbour and no hop is
 * running). Hostile: a run cap, so a helper that stalls fails the test instead of hanging.
 */

const MAX_RUNS = 400;
const TICK = { type: 'TICK' as const, payload: { deltaMs: 10_000, deltaSeconds: 10 } };

/** The hub at the start system, with the system and its bodies not yet scanned (the engine's own fixture). */
function startState(): GameState {
  return {
    ...BASE,
    gamePhase: 'STAR_SYSTEM_HUB',
    scannedSystemIds: BASE.scannedSystemIds.filter((id) => id !== BASE.currentLocationId),
    scannedBodyIds: [],
    selectedBodyId: null,
  };
}

/** The player's click on a held minigame result, which PyBot cannot make yet. */
function acknowledgeHeldResult(state: GameState): GameState {
  return state.minigames.pendingResult
    ? gameReducer(state, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' })
    : state;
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

/**
 * Runs the script once per step: plans what it returns against the real reducer and applies it. A run that returns no
 * command lets the clock advance, as the runner's heartbeat does, until `finished` holds or the run cap is reached.
 */
function playUntil(
  source: string,
  initial: GameState,
  finished: (state: GameState) => boolean
): Playthrough {
  const program = assertAccepted(source);
  const loop = (held: GameState, runs: number): Playthrough => {
    const state = acknowledgeHeldResult(held);
    if (finished(state) || runs >= MAX_RUNS) {
      return { state, runs };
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
  'from pybot.helpers import minigame_step, survey_step',
  '',
  'def main():',
  '    step = minigame_step()',
  '    if step is not None:',
  '        return step',
  '    return survey_step()',
  '',
].join('\n');

function surveyed(state: GameState): boolean {
  const observation = observe(state, REGISTRY);
  return (
    observation.scannedSystemIds.includes(observation.currentLocationId) &&
    observation.bodies.every((body) => body.scanned)
  );
}

describe('charter S3-4 (L9): a survey script built from the library scans the start system', () => {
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
    'from pybot.helpers import minigame_step, survey_step, travel_step',
    '',
    'def main():',
    '    step = minigame_step()',
    '    if step is not None:',
    '        return step',
    '    step = survey_step()',
    '    if step is not None:',
    '        return step',
    `    return travel_step("${target}")`,
    '',
  ].join('\n');

describe('charter S3-4 (L9): a travel script built from the library reaches a neighbour', () => {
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
