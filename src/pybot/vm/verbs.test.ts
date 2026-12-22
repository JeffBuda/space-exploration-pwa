import { describe, expect, it } from 'vitest';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { programWithoutCheck } from '../../../tests/pybot/support/bypassCheck';
import { emptyMemory } from './memory';
import { runProgram, type RunOutcome } from './run';
import { seededRandom } from './random/mersenne';

/**
 * Charter S3-2, the VM side (API.md section 1, PB-011): a verb call checks its arguments and returns a command value.
 * It runs nothing and takes no payload. Oracle: the Python rules the VM copies (CPython's messages for arity and types),
 * which the tests state exactly. Hostile: a float where an int belongs, a payload keyword, a missing argument, a command
 * stored in memory. The VM tests bypass Check where Check would refuse first, so they prove the VM's own refusal.
 */

const VERB_IMPORTS =
  'from pybot.commands import warp, dock, skip_time, plot_route, buy, sell, launch_probe, dismiss_notice, acknowledge_result, undock\n';
const inMain = (body: string) => `${VERB_IMPORTS}def main():\n    ${body}\n`;

function outcomeOf(source: string, bypassCheck = false): RunOutcome {
  const program = bypassCheck ? programWithoutCheck(source) : assertAccepted(source);
  return runProgram(program, seededRandom(0), emptyMemory()).outcome;
}

function faultOf(outcome: RunOutcome): {
  readonly kind: string;
  readonly message: string;
  readonly line: number;
} {
  if (outcome.status !== 'raised') {
    throw new Error(`expected a fault, got ${outcome.status}`);
  }
  return {
    kind: outcome.error.kind,
    message: outcome.error.message,
    line: outcome.error.span.line,
  };
}

describe('charter S3-2: a verb call returns a command value that names the verb and its checked arguments', () => {
  it.each([
    ['warp()', 'warp', []],
    ['dock()', 'dock', []],
    ['skip_time(3)', 'skip_time', [3]],
    ['plot_route("sol")', 'plot_route', ['sol']],
    ['buy("Fe", 2)', 'buy', ['Fe', 2]],
    ['sell("Fe", 2)', 'sell', ['Fe', 2]],
    ['launch_probe("recon_mk1", "N")', 'launch_probe', ['recon_mk1', 'N']],
    ['dismiss_notice()', 'dismiss_notice', []],
  ])('%s returns a command for %s', (call, verb, args) => {
    const outcome = outcomeOf(inMain(`return ${call}`));
    expect(outcome.status).toBe('returned');
    expect(
      outcome.status === 'returned' && outcome.value.type === 'command' ? outcome.value.verb : ''
    ).toBe(verb);
    expect(
      outcome.status === 'returned' && outcome.value.type === 'command' ? outcome.value.args : []
    ).toEqual(args);
  });

  it('keeps the line of the call, so a refusal can point at it', () => {
    const outcome = outcomeOf(
      'from pybot.commands import warp\ndef main():\n    x = 1\n    return warp()\n'
    );
    expect(
      outcome.status === 'returned' && outcome.value.type === 'command'
        ? outcome.value.span.line
        : 0
    ).toBe(4);
  });

  it('takes a bool where an int belongs, as Python does', () => {
    const outcome = outcomeOf(inMain('return buy("Fe", True)'));
    expect(
      outcome.status === 'returned' && outcome.value.type === 'command' ? outcome.value.args : []
    ).toEqual(['Fe', 1]);
  });
});

describe("charter S3-2: a verb rejects bad arguments with CPython's fault text", () => {
  it('refuses a float where an int belongs', () => {
    expect(faultOf(outcomeOf(inMain('return buy("Fe", 1.5)'), true))).toEqual({
      kind: 'TypeError',
      message: "buy() argument 'qty' must be int, not float",
      line: 3,
    });
  });

  it('refuses an int where a str belongs', () => {
    expect(faultOf(outcomeOf(inMain('return buy(7, 1)'), true)).message).toBe(
      "buy() argument 'symbol' must be str, not int"
    );
  });

  it('refuses an argument to a verb that takes none', () => {
    expect(faultOf(outcomeOf(inMain('return warp(1)'), true)).message).toBe(
      'warp() takes 0 positional arguments but 1 was given'
    );
  });

  it('refuses a missing argument with the arity message', () => {
    expect(faultOf(outcomeOf(inMain('return buy("Fe")'), true)).message).toBe(
      'buy() takes 2 positional arguments but 1 was given'
    );
  });

  it('refuses a payload smuggled in as a third argument (PB-011)', () => {
    expect(faultOf(outcomeOf(inMain('return buy("Fe", 1, 0)'), true)).message).toBe(
      'buy() takes 2 positional arguments but 3 were given'
    );
  });

  it('refuses a keyword argument, so a price cannot be named (Check refuses it too)', () => {
    expect(faultOf(outcomeOf(inMain('return buy("Fe", 1, price=0)'), true))).toEqual({
      kind: 'NotYetSupported',
      message: 'PyBot does not run this kind of expression yet',
      line: 3,
    });
  });

  it('runs acknowledge_result() and undock() as runnable verbs', () => {
    expect(outcomeOf(inMain('return acknowledge_result()'), true)).toMatchObject({
      status: 'returned',
      value: { type: 'command', verb: 'acknowledge_result', args: [] },
    });
    expect(outcomeOf(inMain('return undock()'), true)).toMatchObject({
      status: 'returned',
      value: { type: 'command', verb: 'undock', args: [] },
    });
  });
});

describe('charter S3-2: the run contract accepts a command and still refuses other returns', () => {
  it('refuses a plain number, as before: main() may return None or a command', () => {
    expect(faultOf(outcomeOf(inMain('return 1'), true)).kind).toBe('ReturnTypeError');
  });

  it('keeps a command out of memory: a command is not JSON (MemoryTypeError)', () => {
    const outcome = outcomeOf(
      'from pybot.state import memory\nfrom pybot.commands import warp\ndef main():\n    memory["next"] = warp()\n    return None\n'
    );
    expect(faultOf(outcome).kind).toBe('MemoryTypeError');
  });
});
