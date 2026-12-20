import { checkSource } from '../../../src/pybot/check/check';
import { printedText } from '../../../src/pybot/vm/console';
import { formatFloat } from '../../../src/pybot/vm/floatFormat';
import { seededRandom } from '../../../src/pybot/vm/random/mersenne';
import { runWithConsole } from '../../../src/pybot/vm/run';
import { keyValue, type Value } from '../../../src/pybot/vm/values';

/**
 * The PyBot side of the differential fuzzer (S2-7). It runs one script through Check and the VM and encodes the result
 * in the shape of tests/pybot/golden/run.json, so a PyBot outcome and a CPython outcome compare field by field. Text is
 * compared, not numbers: a float is its CPython repr, so 2.0 and 2 differ.
 */

/** The host seed of every golden run (scripts/pybot/golden.py, GOLDEN_RANDOM_SEED). */
const GOLDEN_RANDOM_SEED = 1;

/** A value in the golden's tagged shape. A VM value with no golden form (a view, a function) keeps its type name only. */
export type Encoded =
  | { readonly type: 'None' }
  | { readonly type: 'bool'; readonly value: boolean }
  | { readonly type: 'int' | 'float' | 'str'; readonly value: string }
  | { readonly type: 'list' | 'tuple'; readonly items: readonly Encoded[] }
  | { readonly type: 'dict'; readonly items: readonly (readonly [Encoded, Encoded])[] }
  | { readonly type: string };

export type PyBotOutcome =
  | {
      readonly status: 'returned';
      readonly value: Encoded;
      readonly printed: string;
      readonly error: null;
    }
  | {
      readonly status: 'raised';
      readonly value: null;
      readonly printed: string;
      readonly error: { readonly type: string; readonly line: number };
    }
  | {
      readonly status: 'refused';
      readonly value: null;
      readonly printed: '';
      readonly error: null;
      readonly message: string;
      readonly line: number;
    };

export function encodeValue(value: Value): Encoded {
  switch (value.type) {
    case 'None':
      return { type: 'None' };
    case 'bool':
      return { type: 'bool', value: value.value };
    case 'int':
      return { type: 'int', value: String(value.value) };
    case 'float':
      return { type: 'float', value: formatFloat(value.value) };
    case 'str':
      return { type: 'str', value: value.value };
    case 'list':
    case 'tuple':
      return { type: value.type, items: value.items.map(encodeValue) };
    case 'dict':
      return {
        type: 'dict',
        items: [...value.entries].map(
          ([key, item]) => [encodeValue(keyValue(key)), encodeValue(item)] as const
        ),
      };
    case 'view':
    case 'function':
    case 'builtin':
    case 'range':
    case 'iterator':
    case 'module':
      return { type: value.type };
  }
}

export function runPyBot(source: string): PyBotOutcome {
  const checked = checkSource(source);
  if (!checked.ok) {
    const first = checked.diagnostics[0];
    return {
      status: 'refused',
      value: null,
      printed: '',
      error: null,
      message: first?.message ?? 'refused',
      line: first?.span.line ?? 0,
    };
  }
  const report = runWithConsole(checked.program, seededRandom(GOLDEN_RANDOM_SEED));
  const printed = printedText(report.console);
  const { outcome } = report;
  return outcome.status === 'returned'
    ? { status: 'returned', value: encodeValue(outcome.value), printed, error: null }
    : {
        status: 'raised',
        value: null,
        printed,
        error: { type: outcome.error.kind, line: outcome.error.span.line },
      };
}
