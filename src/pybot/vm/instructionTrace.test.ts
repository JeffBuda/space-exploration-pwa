import { describe, expect, it } from 'vitest';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { EMPTY_TRACE, finishTrace, MAX_RESULT_CHARS, resultText } from './instructionTrace';
import { emptyMemory } from './memory';
import { seededRandom } from './random/mersenne';
import { runProgramWithOptions, type RunReport } from './run';
import type { Host } from './state';
import { formatInstruction, formatTrace } from './traceFormat';
import { NONE, floatValue, intValue, listValue, strValue, tupleValue } from './values';

/**
 * Charter: a run that asks for it (`VmOptions.trace`) reports one record for every instruction charge it made, in
 * order, so the costs add up to the usage the run reports; an expression's record carries the value it produced; the
 * records of a def survive its return; a fault or the budget ends the trace at the last charge made. Tracing never
 * changes what a run does. Hostile: a faulting run, a run that runs out of budget, a trace longer than one chunk,
 * values that are huge or have no printed form. Oracle: the run's own usage.instructions.
 */

const SMALL = 'def main():\n    x = 1 + 2\n    return None\n';

function tracedRun(source: string, host?: Host, limit?: number): RunReport {
  return runProgramWithOptions(assertAccepted(source), {
    random: seededRandom(1),
    memory: emptyMemory(),
    host,
    options: { trace: true, ...(limit === undefined ? {} : { limits: { instructions: limit } }) },
  });
}

function untracedRun(source: string): RunReport {
  return runProgramWithOptions(assertAccepted(source), {
    random: seededRandom(1),
    memory: emptyMemory(),
  });
}

const shape = (report: RunReport) =>
  report.trace.map((record) => [record.kind, record.line, record.col, record.cost, record.total]);

describe('the instruction trace of a run', () => {
  it('is empty unless the run asks for it', () => {
    expect(untracedRun(SMALL).trace).toEqual([]);
  });

  it('records every charge in order with its place, kind, cost and running total', () => {
    expect(shape(tracedRun(SMALL))).toEqual([
      ['FunctionDef', 1, 1, 1, 1],
      ['enter main', 1, 1, 1, 2],
      ['Assign', 2, 5, 1, 3],
      ['BinOp', 2, 9, 1, 4],
      ['Constant', 2, 9, 1, 5],
      ['Constant', 2, 13, 1, 6],
      ['Return', 3, 5, 1, 7],
      ['Constant', 3, 12, 1, 8],
    ]);
  });

  it('gives an expression the value it produced and leaves statements without one', () => {
    const [, , assign, binOp, one, two] = tracedRun(SMALL).trace;
    expect([assign.result, binOp.result, one.result, two.result]).toEqual([
      undefined,
      '3',
      '1',
      '2',
    ]);
  });

  it('adds up to the usage the run reports, with seq and total running without gaps', () => {
    const report = tracedRun(SMALL);
    expect(report.trace.reduce((sum, record) => sum + record.cost, 0)).toBe(
      report.usage.instructions
    );
    expect(report.trace.map((record) => record.seq)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(report.trace.at(-1)?.total).toBe(report.usage.instructions);
  });

  it('never changes the outcome, usage, memory or generator of the run', () => {
    const source =
      'import random\nfrom pybot.v1 import memory\ndef main():\n    memory["r"] = random.randint(1, 6)\n    return None\n';
    const withTrace = tracedRun(source);
    expect({ ...withTrace, trace: [] }).toEqual(untracedRun(source));
  });
});

describe('what the trace keeps through calls, charges and faults', () => {
  const CALLS = [
    'import random',
    'def double(n):',
    '    return n * 2',
    'def main():',
    '    x = double(3) + 1',
    '    r = random.randint(1, 6)',
    '    s = sorted([1, 2, 3])',
    '    return None',
    '',
  ].join('\n');

  it('keeps the records of a def after it returns, labelled by its name', () => {
    const report = tracedRun(CALLS);
    const kinds = report.trace.map((record) => record.kind);
    expect(kinds).toContain('enter double');
    expect(kinds.indexOf('enter double')).toBeLessThan(kinds.lastIndexOf('Return'));
    expect(report.trace.at(-1)?.total).toBe(report.usage.instructions);
  });

  it('labels a random draw and the scan of a builtin with their extra cost', () => {
    const extra = tracedRun(CALLS).trace.filter((record) => record.cost > 1);
    expect(extra.map((record) => [record.kind, record.cost])).toEqual([
      ['draw random.randint', 5],
      ['scan items', 3],
    ]);
  });

  it('labels a native query with its name and table cost', () => {
    const source =
      'from pybot.v1 import memory\nfrom pybot.v1 import route_cost\n\ndef main():\n    memory["r"] = route_cost("sol")\n    return None\n';
    const host: Host = { global: () => undefined, query: () => intValue(4) };
    const query = tracedRun(source, host).trace.find((record) => record.cost > 1);
    expect([query?.kind, query?.cost]).toEqual(['query route_cost', 10]);
  });

  it('ends at the last charge made before a fault', () => {
    const report = tracedRun('def main():\n    return 1 / 0\n');
    expect(report.outcome.status).toBe('raised');
    expect(report.trace.at(-1)?.total).toBe(report.usage.instructions);
    expect(report.trace.at(-1)?.kind).toBe('Constant');
  });

  it('ends at the budget: the charge that would pass the limit is not recorded', () => {
    const report = tracedRun(
      'def main():\n    for i in range(1000):\n        pass\n',
      undefined,
      20
    );
    expect(report.outcome.status).toBe('raised');
    expect(report.trace).toHaveLength(20);
    expect(report.trace.at(-1)?.total).toBe(20);
  });

  it('keeps every record when the trace is longer than one chunk', () => {
    const report = tracedRun('def main():\n    for i in range(200):\n        pass\n');
    expect(report.trace.length).toBeGreaterThan(3 * 64);
    expect(report.trace.map((record) => record.seq)).toEqual(
      report.trace.map((_, index) => index + 1)
    );
  });
});

describe('the text of a result', () => {
  it('prints scalars and small collections as Python would', () => {
    expect(resultText(intValue(7))).toBe('7');
    expect(resultText(floatValue(1.5))).toBe('1.5');
    expect(resultText(strValue('sol'))).toBe("'sol'");
    expect(resultText(NONE)).toBe('None');
    expect(resultText(listValue([intValue(1), intValue(2)]))).toBe('[1, 2]');
    expect(resultText(tupleValue([intValue(1)]))).toBe('(1,)');
  });

  it('names the type of a value with no printed form', () => {
    const builtin = tracedRun('def main():\n    x = len\n    return None\n').trace;
    expect(builtin.at(-3)?.result).toBe('<builtin_function_or_method>');
  });

  it('shows a big collection by its size instead of walking it', () => {
    const items = Array.from({ length: 40 }, (_, index) => intValue(index));
    expect(resultText(listValue(items))).toBe('<list of 40>');
  });

  it('cuts a long text to MAX_RESULT_CHARS and ends it with ...', () => {
    const text = resultText(strValue('x'.repeat(500)));
    expect(text).toHaveLength(MAX_RESULT_CHARS + 3);
    expect(text.endsWith('...')).toBe(true);
  });
});

describe('finishing and formatting a trace', () => {
  it('has no records for a run that was not traced or has charged nothing', () => {
    expect(finishTrace(undefined)).toEqual([]);
    expect(finishTrace(EMPTY_TRACE)).toEqual([]);
  });

  it('formats a record as fixed columns, with the result after an arrow', () => {
    const [, , , binOp, , , , last] = tracedRun(SMALL).trace;
    expect(formatInstruction(binOp)).toBe('#00004 L2:9      +1  =4     BinOp                 -> 3');
    expect(formatInstruction(last)).toBe(
      '#00008 L3:12     +1  =8     Constant              -> None'
    );
  });

  it('formats a record with no result without trailing space', () => {
    const [first] = tracedRun(SMALL).trace;
    expect(formatInstruction(first)).toBe('#00001 L1:1      +1  =1     FunctionDef');
  });

  it('puts one record on each line', () => {
    const report = tracedRun(SMALL);
    expect(formatTrace(report.trace).split('\n')).toHaveLength(report.trace.length);
    expect(formatTrace([])).toBe('');
  });
});
