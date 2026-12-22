import { describe, expect, it } from 'vitest';
import { createIdlePyBot } from '@/pybot/runner';
import {
  activeDebugFrame,
  activeDebugLine,
  countBreakpointEvents,
  debugContinue,
  debugPauseAtEntry,
  debugStepInto,
  debugStepOver,
  startDebugRun,
} from './debugSession';
import { createSeedGameState, DEFAULT_SEED } from './session';

const DEBUG_HELPER_SCRIPT = [
  'from pybot.debug import breakpoint, watch, dump_memory',
  'from pybot.log import emit',
  'from pybot.memory import set',
  '',
  'def double(n):',
  '    doubled = n * 2',
  '    breakpoint()',
  '    return doubled',
  '',
  'def main():',
  '    x = 7',
  '    set("last", x)',
  '    emit("probe ping")',
  '    watch(x)',
  '    dump_memory()',
  '    y = double(x)',
  '    breakpoint()',
  '    watch(y)',
  '    return None',
  '',
].join('\n');

const STEP_SCRIPT = [
  'def helper(v):',
  '    out = v + 1',
  '    return out',
  '',
  'def main():',
  '    a = 10',
  '    b = helper(a)',
  '    c = b + 5',
  '    return None',
  '',
].join('\n');

describe('PyBotIDE Visual Studio-style debugSession', () => {
  it('pauses at breakpoint() with call stack frames, locals, logs, debugEvents and live memory', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const pybot = createIdlePyBot(0);
    const res = startDebugRun(DEBUG_HELPER_SCRIPT, state, pybot);

    expect(res.status).toBe('paused');
    expect(res.pause?.reason).toBe('breakpoint');
    expect(res.pause?.line).toBe(7);
    expect(res.selectedFrameIndex).toBe(1);
    expect(activeDebugFrame(res)?.name).toBe('double');
    expect(activeDebugLine(res)).toBe(7);
    expect(res.pause?.frames.map((f) => f.name)).toEqual(['main', 'double']);
    expect(res.memoryAfter).toEqual({ last: 7 });
    expect(res.logs).toEqual([{ message: 'probe ping', level: 'info', line: 13 }]);
    expect(countBreakpointEvents(res.debugEvents)).toBe(1);

    const outer = { ...res, selectedFrameIndex: 0 };
    expect(activeDebugFrame(outer)?.name).toBe('main');
    expect(activeDebugLine(outer)).toBe(16);
  });

  it('continues across multiple breakpoints to completion', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const pybot = createIdlePyBot(0);
    const first = startDebugRun(DEBUG_HELPER_SCRIPT, state, pybot);
    expect(first.status).toBe('paused');
    expect(first.pause?.line).toBe(7);

    const second = debugContinue(DEBUG_HELPER_SCRIPT, state, pybot, first.breakpointsSkipped);
    expect(second.status).toBe('paused');
    expect(second.pause?.line).toBe(17);
    expect(second.breakpointsSkipped).toBe(1);

    const done = debugContinue(DEBUG_HELPER_SCRIPT, state, pybot, second.breakpointsSkipped);
    expect(done.status).toBe('completed');
    expect(done.commandText).toBe('None');
    expect(done.usage?.instructions).toBeGreaterThan(0);
  });

  it('steps cleanly from a breakpoint pause with Next Step without sticking on the breakpoint', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const pybot = createIdlePyBot(0);
    const paused = startDebugRun(DEBUG_HELPER_SCRIPT, state, pybot);
    expect(paused.status).toBe('paused');
    expect(paused.pause?.line).toBe(7);

    const afterBp = debugStepOver(DEBUG_HELPER_SCRIPT, state, pybot, {
      stepCount: paused.pause?.stepCount ?? 0,
      depth: paused.pause?.frames.length ?? 1,
      skipBreakpoints: countBreakpointEvents(paused.debugEvents),
      fromBreakpoint: true,
    });
    expect(afterBp.status).toBe('paused');
    expect(afterBp.pause?.reason).toBe('step');
    expect(afterBp.pause?.line).toBe(8);

    const backInMain = debugStepOver(DEBUG_HELPER_SCRIPT, state, pybot, {
      stepCount: afterBp.pause?.stepCount ?? 0,
      depth: afterBp.pause?.frames.length ?? 1,
      skipBreakpoints: countBreakpointEvents(afterBp.debugEvents),
      fromBreakpoint: false,
    });
    expect(backInMain.status).toBe('paused');
    expect(backInMain.pause?.line).toBe(17);
    expect(backInMain.pause?.frames.map((f) => f.name)).toEqual(['main']);
  });

  it('supports Pause at entry, Step Into helper calls, and Next Step over helper calls', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const pybot = createIdlePyBot(0);
    const entry = debugPauseAtEntry(STEP_SCRIPT, state, pybot);
    expect(entry.status).toBe('paused');
    expect(entry.pause?.line).toBe(6);

    const atCall = debugStepInto(STEP_SCRIPT, state, pybot, {
      stepCount: entry.pause?.stepCount ?? 0,
    });
    expect(atCall.pause?.line).toBe(7);

    const intoHelper = debugStepInto(STEP_SCRIPT, state, pybot, {
      stepCount: atCall.pause?.stepCount ?? 0,
    });
    expect(intoHelper.pause?.line).toBe(2);
    expect(intoHelper.pause?.frames.map((f) => f.name)).toEqual(['main', 'helper']);

    const overHelper = debugStepOver(STEP_SCRIPT, state, pybot, {
      stepCount: atCall.pause?.stepCount ?? 0,
      depth: atCall.pause?.frames.length ?? 1,
    });
    expect(overHelper.pause?.line).toBe(8);
    expect(overHelper.pause?.frames.map((f) => f.name)).toEqual(['main']);
  });

  it('plans valid commands, rejects illegal commands as CommandRejected faults, and catches check errors', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const pybot = { ...createIdlePyBot(0), memory: { keep: 1 } };

    const checkErr = startDebugRun('def main(:\n', state, pybot);
    expect(checkErr.status).toBe('check-error');
    expect(checkErr.diagnostics.length).toBeGreaterThan(0);
    expect(activeDebugFrame(checkErr)).toBeNull();
    expect(activeDebugLine(checkErr)).toBeNull();

    const ok = startDebugRun(
      'from pybot.commands import enter_market\ndef main():\n    return enter_market()\n',
      state,
      pybot
    );
    expect(ok.status).toBe('completed');
    expect(ok.commandText).toBe('enter_market()');
    expect(ok.plannedActions.length).toBeGreaterThan(0);

    const rejected = startDebugRun(
      'from pybot.commands import warp\nfrom pybot.memory import set\ndef main():\n    set("dirty", 9)\n    return warp()\n',
      state,
      pybot
    );
    expect(rejected.status).toBe('fault');
    expect(rejected.fault?.kind).toBe('CommandRejected');
    expect(rejected.memoryAfter).toEqual({ keep: 1 });

    const divZero = startDebugRun('def main():\n    x = 1 // 0\n    return None\n', state, pybot);
    expect(divZero.status).toBe('fault');
    expect(divZero.fault?.kind).toBe('ZeroDivisionError');
  });
});
