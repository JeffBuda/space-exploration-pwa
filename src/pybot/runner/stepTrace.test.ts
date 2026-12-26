import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import { make, PHASE_STATES } from '@/test/phaseStates';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { activatePyBot, createIdlePyBot, type PyBotState } from './state';
import { step, type StepDeps } from './step';

/**
 * Charter: a runner step hands back the instruction trace of the run it made when the caller asks for it
 * (`StepDeps.trace`), and an empty one otherwise, for a step that did not run, and for a minigame step. A faulted run
 * keeps its trace though its writes are rolled back. Asking for the trace changes nothing else the step returns.
 * Oracle: the step's own usage.instructions.
 */

const OK = 'def main():\n    return None\n';
const FAULTS = 'def main():\n    return 1 / 0\n';

const depsFor = (source: string, trace?: boolean): StepDeps<GameState> => ({
  reduce: (s, a) => gameReducer(s, a),
  observe: (s) => observe(s, REGISTRY),
  program: assertAccepted(source),
  callable: () => true,
  ...(trace === undefined ? {} : { trace }),
});

const activeBot = (): PyBotState =>
  activatePyBot(createIdlePyBot(3), {
    scriptId: 'test',
    scriptName: 'test',
    source: '',
    languageVersion: 1,
    nowSeconds: 0,
  });

const state = (): GameState => make({ gamePhase: 'STAR_SYSTEM_HUB', elapsedSeconds: 5 });

describe('step: the instruction trace', () => {
  it('returns every charge of the run when asked, ending at the usage', () => {
    const result = step(state(), activeBot(), depsFor(OK, true));
    expect(result.trace.map((record) => record.kind)).toEqual([
      'FunctionDef',
      'enter main',
      'Return',
      'Constant',
    ]);
    expect(result.trace.at(-1)?.total).toBe(result.usage?.instructions);
  });

  it('returns an empty trace unless asked', () => {
    expect(step(state(), activeBot(), depsFor(OK)).trace).toEqual([]);
    expect(step(state(), activeBot(), depsFor(OK, false)).trace).toEqual([]);
  });

  it('keeps the trace of a run that faulted', () => {
    const result = step(state(), activeBot(), depsFor(FAULTS, true));
    expect(result.pybot.mode).toBe('FAULT');
    expect(result.trace.at(-1)?.total).toBe(result.usage?.instructions);
    expect(result.trace.length).toBeGreaterThan(0);
  });

  it('is empty when the step did not run the script', () => {
    const idle = step(state(), { ...activeBot(), mode: 'PAUSED' }, depsFor(OK, true));
    expect(idle.executed).toBe(false);
    expect(idle.trace).toEqual([]);
  });

  it('is empty for a minigame step, which the host plays without the script', () => {
    const minigame: GameState = { ...PHASE_STATES.MINIGAME, elapsedSeconds: 12 };
    const result = step(minigame, activeBot(), depsFor(FAULTS, true));
    expect(result.executed).toBe(true);
    expect(result.trace).toEqual([]);
  });

  it('changes nothing else the step returns', () => {
    const traced = step(state(), activeBot(), depsFor(OK, true));
    expect({ ...traced, trace: [] }).toEqual(step(state(), activeBot(), depsFor(OK)));
  });
});
