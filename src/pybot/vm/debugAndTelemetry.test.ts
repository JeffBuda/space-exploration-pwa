import { describe, expect, it } from 'vitest';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { checkSource } from '../check/check';
import { PROBE_VM_LIMITS } from '../limits';
import { emptyMemory } from './memory';
import { seededRandom } from './random/mersenne';
import { runProgramWithOptions, runWithOptions } from './run';
import { dictValue, intValue, strValue, type DictKey, type Value } from './values';

describe('pybot.debug hooks: noop mode vs ide mode', () => {
  const debugScript = [
    'from pybot.v1.debug import breakpoint, watch, dump_memory',
    'from pybot.v1 import memory',
    '',
    'def double(n):',
    '    doubled = n * 2',
    '    breakpoint()',
    '    return doubled',
    '',
    'def main():',
    '    x = 7',
    '    memory["last"] = x',
    '    watch(x)',
    '    dump_memory()',
    '    y = double(x)',
    '    watch(y)',
    '    return None',
    '',
  ].join('\n');

  it('executes breakpoint, watch, and dump_memory as safe no-ops in default noop mode and records DebugEvents', () => {
    const report = runProgramWithOptions(assertAccepted(debugScript), {
      random: seededRandom(1),
      memory: emptyMemory(),
      options: { debugMode: 'noop' },
    });
    expect(report.outcome).toEqual({ status: 'returned', value: { type: 'None' } });
    expect(report.debugEvents).toEqual([
      { kind: 'watch', line: 12, col: 5, valueRepr: '7' },
      { kind: 'dump_memory', line: 13, col: 5, memoryBytes: 10 },
      { kind: 'breakpoint', line: 6, col: 5 },
      { kind: 'watch', line: 15, col: 5, valueRepr: '14' },
    ]);
  });

  it('pauses at breakpoint() in ide mode with captured call stack frames, locals, and live memory', () => {
    const report = runProgramWithOptions(assertAccepted(debugScript), {
      random: seededRandom(1),
      memory: emptyMemory(),
      options: { debugMode: 'ide' },
    });
    expect(report.outcome.status).toBe('paused');
    if (report.outcome.status !== 'paused') {
      throw new Error('expected paused outcome');
    }
    expect(report.outcome.pause.reason).toBe('breakpoint');
    expect(report.outcome.pause.line).toBe(6);
    expect(report.outcome.pause.frames).toEqual([
      {
        name: 'main',
        line: 14,
        col: 9,
        locals: [{ name: 'x', typeName: 'int', repr: '7' }],
      },
      {
        name: 'double',
        line: 6,
        col: 5,
        locals: [
          { name: 'doubled', typeName: 'int', repr: '14' },
          { name: 'n', typeName: 'int', repr: '7' },
        ],
      },
    ]);
    expect(report.memory).toEqual(dictValue(new Map<DictKey, Value>([['last', intValue(7)]])));
  });

  it('resumes past earlier breakpoints when skipBreakpoints is set', () => {
    const report = runProgramWithOptions(assertAccepted(debugScript), {
      random: seededRandom(1),
      memory: emptyMemory(),
      options: { debugMode: 'ide', skipBreakpoints: 1 },
    });
    expect(report.outcome.status).toBe('returned');
    expect(report.debugEvents.map((e) => e.kind)).toEqual([
      'watch',
      'dump_memory',
      'breakpoint',
      'watch',
    ]);
  });

  it('supports single-statement step_into and step_over in ide mode', () => {
    const stepScript = [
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
    const program = assertAccepted(stepScript);

    const step0 = runProgramWithOptions(program, {
      options: { debugMode: 'ide', stepMode: 'step_into', stopAfterSteps: 0 },
    });
    expect(step0.outcome.status === 'paused' ? step0.outcome.pause.line : 0).toBe(6);

    const stepIntoHelper = runProgramWithOptions(program, {
      options: { debugMode: 'ide', stepMode: 'step_into', stopAfterSteps: 2 },
    });
    expect(stepIntoHelper.outcome.status).toBe('paused');
    if (stepIntoHelper.outcome.status === 'paused') {
      expect(stepIntoHelper.outcome.pause.line).toBe(2);
      expect(stepIntoHelper.outcome.pause.frames.map((f) => f.name)).toEqual(['main', 'helper']);
    }

    const stepOverHelper = runProgramWithOptions(program, {
      options: {
        debugMode: 'ide',
        stepMode: 'step_over',
        stopAfterSteps: 2,
        stepOverDepth: 1,
      },
    });
    expect(stepOverHelper.outcome.status).toBe('paused');
    if (stepOverHelper.outcome.status === 'paused') {
      expect(stepOverHelper.outcome.pause.line).toBe(8);
      expect(stepOverHelper.outcome.pause.frames.map((f) => f.name)).toEqual(['main']);
      expect(stepOverHelper.outcome.pause.frames[0]?.locals).toEqual([
        { name: 'a', typeName: 'int', repr: '10' },
        { name: 'b', typeName: 'int', repr: '11' },
      ]);
    }
  });
});

describe('probe log and persistent memory', () => {
  it('emits structured logs with info/warn levels, caps at 50 lines, and preserves logs on fault', () => {
    const source = [
      'from pybot.v1.probe.log import info, warn',
      'def main():',
      '    info("hello")',
      '    warn("watch out")',
      '    for i in range(60):',
      '        info("line " + str(i))',
      '    return 1 // 0',
      '',
    ].join('\n');
    const probe = checkSource(source, { target: 'probe' });
    expect(probe.ok).toBe(true);
    if (!probe.ok) return;
    const report = runWithOptions(probe.program);
    expect(report.outcome.status).toBe('raised');
    expect(report.logs.length).toBe(50);
    expect(report.logs[0]).toEqual({ message: 'hello', level: 'info', line: 3 });
    expect(report.logs[1]).toEqual({ message: 'watch out', level: 'warn', line: 4 });
  });

  it('reads and writes bounded JSON memory through the memory dict, rolling back on fault', () => {
    const good = [
      'from pybot.v1 import memory',
      'def main():',
      '    prev = memory.get("count", 0)',
      '    memory["count"] = prev + 1',
      '    memory["label"] = "ok"',
      '    return memory.get("count")',
      '',
    ].join('\n');
    const r1 = runWithOptions(assertAccepted(good), { memory: emptyMemory() });
    expect(r1.outcome).toEqual({ status: 'returned', value: intValue(1) });
    expect(r1.memory).toEqual(
      dictValue(
        new Map<DictKey, Value>([
          ['count', intValue(1)],
          ['label', strValue('ok')],
        ])
      )
    );

    const bad = [
      'from pybot.v1 import memory',
      'def main():',
      '    memory["good"] = 1',
      '    memory["bad"] = (1, 2)',
      '    return None',
      '',
    ].join('\n');
    const r2 = runProgramWithOptions(assertAccepted(bad), { memory: r1.memory });
    expect(r2.outcome).toMatchObject({ status: 'raised', error: { kind: 'MemoryTypeError' } });
    expect(r2.memory).toEqual(r1.memory);
  });
});

describe('VM telemetry (peakStack, memoryBytes) and PROBE_VM_LIMITS', () => {
  it('tracks peakStack across recursive calls and memoryBytes for final memory', () => {
    const source = [
      'from pybot.v1 import memory',
      'def dive(n):',
      '    if n == 0:',
      '        return 0',
      '    return dive(n - 1)',
      '',
      'def main():',
      '    dive(4)',
      '    memory["tag"] = "alpha"',
      '    return None',
      '',
    ].join('\n');
    const report = runProgramWithOptions(assertAccepted(source));
    expect(report.outcome.status).toBe('returned');
    // main (1) + dive(4..0) (5) = 6 frames
    expect(report.usage.peakStack).toBe(6);
    // {"tag":"alpha"} = 15 UTF-8 bytes
    expect(report.usage.memoryBytes).toBe(15);
  });

  it('enforces PROBE_VM_LIMITS 2,000-instruction budget override', () => {
    const loop = [
      'def main():',
      '    total = 0',
      '    for i in range(1500):',
      '        total = total + i',
      '    return None',
      '',
    ].join('\n');
    const program = assertAccepted(loop);
    // Passes under default 10,000 ship limit
    expect(runProgramWithOptions(program).outcome.status).toBe('returned');
    // Faults under 2,000 probe limit
    const probeReport = runProgramWithOptions(program, { options: { limits: PROBE_VM_LIMITS } });
    expect(probeReport.outcome).toMatchObject({
      status: 'raised',
      error: { kind: 'BudgetExceeded' },
    });
  });
});
