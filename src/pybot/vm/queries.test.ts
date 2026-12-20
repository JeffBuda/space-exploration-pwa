import { describe, expect, it } from 'vitest';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { emptyMemory } from './memory';
import { seededRandom } from './random/mersenne';
import { runProgram, type RunReport } from './run';
import type { Host } from './state';
import { intValue, NONE, tupleValue, floatValue, type Value } from './values';

/**
 * Charter S3-3, the VM side of native queries (LANGUAGE.md section 8, API.md section 3): a query call is checked like a
 * verb call, costs what the table says, is answered by the host and nothing else, and is imported only with
 * `from pybot import`. Oracle: the host's stub answers, and the table's costs read through usage.instructions.
 * Hostile: a wrong argument count or type, a call with no host, a tuple answer (one allocation), and a helper named in
 * the same import as a query (still refused until S3-4).
 */

interface Call {
  readonly name: string;
  readonly args: readonly string[];
}

function hostAnswering(answer: (name: string) => Value): {
  readonly host: Host;
  readonly calls: Call[];
} {
  const calls: Call[] = [];
  const host: Host = {
    global: () => undefined,
    query: (name, args) => {
      calls.push({ name, args });
      return answer(name);
    },
  };
  return { host, calls };
}

function runWith(source: string, host?: Host): RunReport {
  return runProgram(assertAccepted(source), seededRandom(0), emptyMemory(), host);
}

const imports = (name: string) => `from pybot import ${name}\n\ndef main():\n`;

/** A script that stores the query's answer in `memory`, the one channel a run returns through. */
const storing = (name: string, call: string) =>
  `${imports(name)}    memory["r"] = ${call}\n    return None\n`;

function stored(report: RunReport): Value | undefined {
  return report.memory.type === 'dict' ? report.memory.entries.get('r') : undefined;
}

describe('charter S3-3: a query is answered by the host', () => {
  it('returns the host answer and passes the name and the checked string arguments', () => {
    const { host, calls } = hostAnswering(() => intValue(7));
    const report = runWith(storing('route_seconds', 'route_seconds("C")'), host);
    expect(report.outcome).toMatchObject({ status: 'returned' });
    expect(stored(report)).toEqual(intValue(7));
    expect(calls).toEqual([{ name: 'route_seconds', args: ['C'] }]);
  });

  it('passes no arguments to a query that takes none', () => {
    const { host, calls } = hostAnswering(() => NONE);
    runWith(storing('cargo_value', 'cargo_value()'), host);
    expect(calls).toEqual([{ name: 'cargo_value', args: [] }]);
  });
});

describe('charter S3-3: a query call is checked like a verb call', () => {
  it('raises TypeError with CPython wording when the argument count is wrong', () => {
    const { host, calls } = hostAnswering(() => NONE);
    const report = runWith(`${imports('route_cost')}    return route_cost()\n`, host);
    expect(report.outcome).toMatchObject({
      status: 'raised',
      error: {
        kind: 'TypeError',
        message: 'route_cost() takes 1 positional argument but 0 were given',
      },
    });
    expect(calls).toEqual([]);
  });

  it('raises TypeError naming the parameter when an argument is not a str', () => {
    const { host, calls } = hostAnswering(() => NONE);
    const report = runWith(`${imports('energy_for')}    return energy_for(3)\n`, host);
    expect(report.outcome).toMatchObject({
      status: 'raised',
      error: {
        kind: 'TypeError',
        message: "energy_for() argument 'system_id' must be str, not int",
      },
    });
    expect(calls).toEqual([]);
  });
});

describe('charter S3-3: the budget a query spends', () => {
  it('charges the table cost: nearest_port (20) costs 15 more instructions than cargo_value (5)', () => {
    const { host } = hostAnswering(() => NONE);
    const far = runWith(storing('nearest_port', 'nearest_port()'), host);
    const near = runWith(storing('cargo_value', 'cargo_value()'), host);
    expect(far.usage.instructions - near.usage.instructions).toBe(15);
  });

  it('counts a tuple answer as one allocation, and a scalar answer as none', () => {
    const tuple = hostAnswering(() => tupleValue([floatValue(1), floatValue(2)]));
    const scalar = hostAnswering(() => floatValue(1));
    const source = `${imports('route_cost')}    route_cost("A")\n    return None\n`;
    expect(runWith(source, tuple.host).usage.allocations).toBe(
      runWith(source, scalar.host).usage.allocations + 1
    );
  });
});

describe('charter S3-3: a query with no game host', () => {
  it('raises NotYetSupported rather than answering from nothing', () => {
    const report = runWith(storing('reachable', 'reachable("A")'));
    expect(report.outcome).toMatchObject({
      status: 'raised',
      error: { kind: 'NotYetSupported', message: 'reachable() needs the game host' },
    });
  });
});

describe('charter S3-3: the pybot import still refuses the helper library', () => {
  it('refuses a helper named in the same import as a query, until S3-4', () => {
    const { host } = hostAnswering(() => NONE);
    const report = runWith(
      'from pybot import route_cost, trade_step\n\ndef main():\n    return None\n',
      host
    );
    expect(report.outcome).toMatchObject({
      status: 'raised',
      error: {
        kind: 'NotYetSupported',
        message: 'PyBot does not run the pybot helper library yet',
      },
    });
  });
});
