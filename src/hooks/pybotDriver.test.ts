import { beforeEach, describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { clearPyBotConsole, getPyBotConsoleSnapshot } from '@/lib/pybotConsole';
import { checkPyBotScript, runPyBotTrial } from '@/lib/pybotRuntime';
import { drivePyBot } from './pybotDriver';

const SEED = 'pybot-driver-seed';

function started(): GameState {
  return gameReducer(createInitialGameState(SEED), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

describe('S8-2: effect-free pybotDriver', () => {
  beforeEach(() => {
    clearPyBotConsole();
  });

  it('dispatches one atomic PYBOT_STEP when active and due, and writes console output', () => {
    const base = started();
    const active = gameReducer(base, {
      type: 'PYBOT_ACTIVATE',
      payload: {
        scriptId: 'market-test',
        scriptName: 'Market Bot',
        source: 'def main():\n    print("entering market")\n    return enter_market()\n',
        languageVersion: 1,
      },
    });
    const dispatched: GameAction[] = [];
    const ran = drivePyBot(active, (action) => dispatched.push(action), false, true);
    expect(ran).toBe(true);
    expect(dispatched).toHaveLength(1);
    expect(dispatched[0]?.type).toBe('PYBOT_STEP');

    const first = dispatched[0];
    if (!first) throw new Error('expected PYBOT_STEP');
    const next = gameReducer(active, first);
    expect(next.gamePhase).toBe('SPACEPORT_MARKET');
    expect(next.pybot.counters).toEqual({ runs: 1, commandsSent: 1 });

    const consoleLines = getPyBotConsoleSnapshot();
    expect(
      consoleLines.some((entry) => entry.kind === 'print' && entry.message === 'entering market')
    ).toBe(true);
    expect(
      consoleLines.some(
        (entry) => entry.kind === 'command' && entry.message.includes('enter_market()')
      )
    ).toBe(true);
  });

  it('does not run when disabled by flag, waiting, or idle', () => {
    const active = gameReducer(started(), {
      type: 'PYBOT_ACTIVATE',
      payload: {
        scriptId: 's',
        scriptName: 'S',
        source: 'def main():\n    return dock()\n',
        languageVersion: 1,
      },
    });
    const dispatched: GameAction[] = [];
    expect(drivePyBot(active, (a) => dispatched.push(a), false, false)).toBe(false);
    expect(drivePyBot(active, (a) => dispatched.push(a), true, true)).toBe(false);
    expect(drivePyBot(started(), (a) => dispatched.push(a), false, true)).toBe(false);
    expect(dispatched).toHaveLength(0);
  });

  it('faults cleanly when a script raises at runtime or fails Check', () => {
    const base = started();
    const brokenRuntime = gameReducer(base, {
      type: 'PYBOT_ACTIVATE',
      payload: {
        scriptId: 'bad',
        scriptName: 'Bad',
        source: 'def main():\n    return 1 / 0\n',
        languageVersion: 1,
      },
    });
    const dispatched: GameAction[] = [];
    drivePyBot(brokenRuntime, (a) => dispatched.push(a), false, true);
    expect(dispatched).toHaveLength(1);
    const firstFault = dispatched[0];
    if (!firstFault) throw new Error('expected PYBOT_STEP');
    const after = gameReducer(brokenRuntime, firstFault);
    expect(after.pybot.mode).toBe('FAULT');
    expect(after.pybot.fault?.kind).toBe('ZeroDivisionError');
    expect(getPyBotConsoleSnapshot().some((e) => e.kind === 'fault')).toBe(true);

    // Syntax error fails Check before entering VM
    const syntaxBroken = gameReducer(base, {
      type: 'PYBOT_ACTIVATE',
      payload: {
        scriptId: 'bad-syntax',
        scriptName: 'Syntax Bad',
        source: 'def main(:\n    pass\n',
        languageVersion: 1,
      },
    });
    const syntaxDispatched: GameAction[] = [];
    expect(drivePyBot(syntaxBroken, (a) => syntaxDispatched.push(a), false, true)).toBe(true);
    expect(syntaxDispatched).toHaveLength(1);
    const syntaxAction = syntaxDispatched[0];
    if (!syntaxAction) throw new Error('expected PYBOT_STEP');
    const afterSyntax = gameReducer(syntaxBroken, syntaxAction);
    expect(afterSyntax.pybot.mode).toBe('FAULT');
    expect(afterSyntax.pybot.fault?.kind).toBe('SyntaxError');

    // AutoBot active pauses PyBot via PYBOT_PAUSE
    const withAutobot: GameState = {
      ...brokenRuntime,
      pybot: { ...brokenRuntime.pybot, source: 'def main():\n    return None\n' },
      autobot: { ...brokenRuntime.autobot, mode: 'ACTIVE' },
    };
    const pauseDispatched: GameAction[] = [];
    expect(drivePyBot(withAutobot, (a) => pauseDispatched.push(a), false, true)).toBe(true);
    expect(pauseDispatched[0]?.type).toBe('PYBOT_PAUSE');
  });

  it('runs read-only trials without mutating state and caches Check outcomes', () => {
    const state = started();
    const trial = runPyBotTrial(state, 'def main():\n    print("hi")\n    return enter_market()\n');
    expect(trial.ok).toBe(true);
    expect(trial.commandText).toBe('enter_market()');
    expect(trial.plannedActionTypes).toEqual(['ENTER_MARKET']);
    expect(trial.consoleLines).toEqual(['hi']);

    const bad = runPyBotTrial(state, 'def main(x):\n    return None\n');
    expect(bad.ok).toBe(false);
    expect(bad.diagnostics.length).toBeGreaterThan(0);

    const first = checkPyBotScript('def main():\n    return None\n');
    const second = checkPyBotScript('def main():\n    return None\n');
    expect(first).toBe(second);
  });
});
