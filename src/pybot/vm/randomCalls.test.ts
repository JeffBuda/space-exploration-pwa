import { describe, expect, it } from 'vitest';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { raisedBy, runAccepted } from '../../../tests/pybot/support/runAssert';
import { DEFAULT_VM_LIMITS } from '../limits';
import { DEFAULT_DEBUG_CONFIG } from './debugTypes';
import { emptyMemory } from './memory';
import { drawFloat, randomStateFromJson, seededRandom, type RandomState } from './random/mersenne';
import { runRandomFunction } from './random/randomTable';
import { callRandom } from './randomCalls';
import { runWithConsole, type RunReport } from './run';
import { done, type VmState } from './state';
import { floatValue, intValue, listValue, NONE, rangeValue, type Value } from './values';

/**
 * Charter S2-5, the random module inside the VM (L1, L5, L8; PB-049, SPEC.md section 7, LANGUAGE.md section 8).
 * Behaviours: `import random` and `from random import` run; a random call returns CPython's value for the run's state;
 * shuffle changes the list it is given through the name, as Python does, for both call forms; every draw costs five
 * instructions; a run that returns keeps the generator advanced, and a run that faults leaves it where it was; a state
 * saved after one run continues the sequence in the next run, as a save and reload does.
 * Hostile: a shuffle long enough to exceed the instruction budget, a shuffle of a tuple, a fault after draws.
 * Oracle: values printed by CPython 3.12.10 (random.seed(0), then the same calls), and the budget in PYBOT_LIMITS.
 * L8 here is the real path: source is parsed, checked and run by the VM, and the state goes through JSON as a save does.
 */

const TWO_DRAWS = 'import random\n\ndef main():\n    return [random.random(), random.random()]\n';
const FOUR_DRAWS =
  'import random\n\ndef main():\n    return [random.random(), random.random(), random.random(), random.random()]\n';

function runOf(source: string, random?: RandomState): RunReport {
  const program = assertAccepted(source);
  return random === undefined ? runWithConsole(program) : runWithConsole(program, random);
}

/** The value a run returned; the test fails when the run raised. */
function returnedValue(report: RunReport): Value {
  if (report.outcome.status !== 'returned') {
    const detail = report.outcome.status === 'raised' ? report.outcome.error.kind : 'paused';
    throw new Error(`expected a returned run, got ${detail}`);
  }
  return report.outcome.value;
}

describe('import random binds the module, and random.random() runs', () => {
  it('returns CPython random.random() for seed 0, the default state of a run', () => {
    const report = runOf('import random\n\ndef main():\n    return random.random()\n');
    expect(report.outcome).toEqual({ status: 'returned', value: floatValue(0.8444218515250481) });
  });
});

describe('from random import binds each named member', () => {
  it('lets choice(list) run with no module name in between', () => {
    const report = runOf(
      'from random import choice\n\ndef main():\n    return choice([5, 6, 7, 8, 9])\n'
    );
    expect(report.outcome).toEqual({ status: 'returned', value: intValue(8) });
  });
});

describe('shuffle changes its list through the name, as Python does', () => {
  const shuffledOneToTen = listValue([8, 9, 2, 6, 4, 5, 3, 1, 10, 7].map(intValue));

  it('shuffles a local list that the call names, with random.shuffle', () => {
    const report = runOf(
      'import random\n\ndef main():\n    xs = list(range(1, 11))\n    random.shuffle(xs)\n    return xs\n'
    );
    expect(report.outcome).toEqual({ status: 'returned', value: shuffledOneToTen });
  });

  it('shuffles the same list through the from-import form', () => {
    const report = runOf(
      'from random import shuffle\n\ndef main():\n    xs = list(range(1, 11))\n    shuffle(xs)\n    return xs\n'
    );
    expect(report.outcome).toEqual({ status: 'returned', value: shuffledOneToTen });
  });

  it('refuses to shuffle a tuple of two or more items with TypeError on the call line', () => {
    const outcome = raisedBy(
      'import random\n\ndef main():\n    random.shuffle((1, 2, 3))\n    return None\n'
    );
    expect({ kind: outcome.kind, line: outcome.line }).toEqual({ kind: 'TypeError', line: 4 });
  });
});

describe('the generator is saved with the run and restored on a fault', () => {
  it('keeps the generator advanced by the draws of a run that returns', () => {
    const start = seededRandom(0);
    const report = runOf(TWO_DRAWS, start);
    expect(report.random).toEqual(drawFloat(drawFloat(start).state).state);
  });

  it('restores the generator when a run faults after drawing', () => {
    const start = seededRandom(0);
    const report = runOf(
      'import random\n\ndef main():\n    random.random()\n    return 1 / 0\n',
      start
    );
    expect(report.outcome.status).toBe('raised');
    expect(report.random).toEqual(start);
  });

  it('continues the sequence in the next run from a JSON copy of the saved state', () => {
    const first = runOf(TWO_DRAWS);
    const restored = randomStateFromJson(JSON.parse(JSON.stringify(first.random)));
    expect(restored).toBeDefined();
    const second = runOf(TWO_DRAWS, restored);
    const whole = returnedValue(runOf(FOUR_DRAWS));
    const tail = whole.type === 'list' ? whole.items.slice(2) : [];
    expect(returnedValue(second)).toEqual(listValue(tail));
  });
});

/** A state with nothing run in it yet, for calls that are measured on their own. */
const emptyState = (random: RandomState): VmState => ({
  instructions: 0,
  allocations: 0,
  copied: 0,
  peakStack: 0,
  limits: DEFAULT_VM_LIMITS,
  memory: emptyMemory(),
  importedState: new Map(),
  console: [],
  probeLogs: [],
  debugMode: 'noop',
  debugConfig: DEFAULT_DEBUG_CONFIG,
  debugEvents: [],
  stepsExecuted: 0,
  breakpointsHit: 0,
  frames: [],
  scope: { values: new Map(), locals: null },
  module: new Map(),
  random,
  runBlock: (state) => ({ tag: 'next', state }),
  evaluate: (state) => done(state, NONE),
});

const span = { line: 1, col: 1, endLine: 1, endCol: 2 };

describe('every draw costs five instructions, measured on the state', () => {
  it('charges exactly five instructions for one random(), which makes one draw', () => {
    const outcome = callRandom(emptyState(seededRandom(0)), 'random.random', [], span);
    expect(outcome.ok && outcome.state.instructions).toBe(5);
  });

  it('charges five instructions for every draw a sample makes, rejections included', () => {
    const start = seededRandom(3);
    const args = [rangeValue(0, 300, 1), intValue(5)];
    const expected = runRandomFunction('random.sample', start, args, span);
    const outcome = callRandom(emptyState(start), 'random.sample', args, span);
    expect(expected.ok && outcome.ok && outcome.state.instructions).toBe(
      expected.ok ? 5 * expected.value.draws : undefined
    );
  });
});

describe('every draw costs five instructions, so a long shuffle is cut off', () => {
  it('stops a shuffle of 2,000 items with BudgetExceeded before it runs', () => {
    const outcome = raisedBy(
      'import random\n\ndef main():\n    xs = list(range(2000))\n    random.shuffle(xs)\n    return xs\n'
    );
    expect(outcome.kind).toBe('BudgetExceeded');
  });

  it('lets a shuffle of 100 items run inside the budget', () => {
    const report = runOf(
      'import random\n\ndef main():\n    xs = list(range(100))\n    random.shuffle(xs)\n    return xs\n'
    );
    expect(report.outcome.status).toBe('returned');
  });
});

describe('calls and arguments the generator refuses fault with the kind CPython raises', () => {
  const REFUSED: readonly (readonly [string, string])[] = [
    ['random.random(1)', 'TypeError'],
    ['random.randrange()', 'TypeError'],
    ['random.randrange(0)', 'ValueError'],
    ['random.randrange(0, -5, 4)', 'ValueError'],
    ['random.randrange(5, 5, 2)', 'ValueError'],
    ['random.randrange(-9007199254740991, 9007199254740991)', 'OverflowError'],
    ['random.uniform(-9007199254740991, 9007199254740991)', 'OverflowError'],
    ['random.randint(-9007199254740991, 9007199254740991)', 'OverflowError'],
    ['random.uniform("x", 2)', 'TypeError'],
    ['random.uniform(1, "x")', 'TypeError'],
    ['random.randint(1, "x")', 'TypeError'],
    ['random.randrange("x")', 'TypeError'],
    ['random.randrange(1, "x")', 'TypeError'],
    ['random.randrange(1, 5, "x")', 'TypeError'],
    ['random.shuffle(5)', 'TypeError'],
    ['random.sample([1, 2], "x")', 'TypeError'],
    ['random.shuffle([1, 2], 2)', 'TypeError'],
  ];

  it.each(REFUSED)('%s faults with %s', (call, kind) => {
    expect(raisedBy(`import random\n\ndef main():\n    return ${call}\n`).kind).toBe(kind);
  });

  it('shuffles a one-item tuple to None, since there is nothing to swap', () => {
    const report = runOf(
      'import random\n\ndef main():\n    t = (5,)\n    return random.shuffle(t)\n'
    );
    expect(report.outcome).toEqual({ status: 'returned', value: NONE });
  });

  it('gives uniform a bool as its number, so uniform(True, True) is 1.0', () => {
    const report = runOf('import random\n\ndef main():\n    return random.uniform(True, True)\n');
    expect(report.outcome).toEqual({ status: 'returned', value: floatValue(1) });
  });

  it('refuses a dict item as a shuffle target when its key is missing', () => {
    const outcome = raisedBy(
      "import random\n\ndef main():\n    d = {'a': [1, 2]}\n    random.shuffle(d['b'])\n    return None\n"
    );
    expect(outcome.kind).toBe('KeyError');
  });

  it('runs import pybot.v1 as v1 from S3-4 on, so the module binds and its members can be read', () => {
    expect(runAccepted('import pybot.v1 as v1\n\ndef main():\n    return None\n').status).toBe(
      'returned'
    );
  });
});

describe('callRandom refuses what it cannot finish in one call', () => {
  it('refuses a shuffle that is not given its list by name, since there is nothing to write back to', () => {
    const outcome = callRandom(
      emptyState(seededRandom(0)),
      'random.shuffle',
      [listValue([intValue(1), intValue(2)])],
      span
    );
    expect(outcome.ok || !('error' in outcome) ? undefined : outcome.error.kind).toBe(
      'NotYetSupported'
    );
  });

  it('stops a sample whose minimum draws exceed the budget before it draws anything', () => {
    const start = seededRandom(0);
    const outcome = callRandom(
      emptyState(start),
      'random.sample',
      [rangeValue(0, 5000, 1), intValue(5000)],
      span
    );
    expect(outcome.ok || !('error' in outcome) ? undefined : outcome.error.kind).toBe(
      'BudgetExceeded'
    );
  });

  it('names the function when the name is not one of random', () => {
    const outcome = runRandomFunction('random.seed', seededRandom(0), [], span);
    expect(outcome.ok ? undefined : outcome.error.kind).toBe('NameError');
  });
});
