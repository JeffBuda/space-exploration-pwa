import { checkSource, type CheckedProgram } from '../../../src/pybot/check/check';
import type { Diagnostic } from '../../../src/pybot/check/diagnostic';
import { printedText } from '../../../src/pybot/vm/console';
import { formatFloat } from '../../../src/pybot/vm/floatFormat';
import { seededRandom } from '../../../src/pybot/vm/random/mersenne';
import { runWithConsole } from '../../../src/pybot/vm/run';
import { keyValue, type Value } from '../../../src/pybot/vm/values';
import { programBeyondAliasing } from './beyondAliasing';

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

export type RanOutcome =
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
    };

export type PyBotOutcome =
  | RanOutcome
  | {
      /** Check refuses the script only for the aliasing rule (S2-8); `ran` is what the VM answers when it runs anyway. */
      readonly status: 'aliasing';
      readonly value: null;
      readonly printed: '';
      readonly error: null;
      readonly code: string;
      readonly message: string;
      readonly line: number;
      readonly ran: RanOutcome;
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
    case 'lambda':
    case 'builtin':
    case 'range':
    case 'iterator':
    case 'module':
    case 'record':
    case 'command':
      return { type: value.type };
  }
}

function runChecked(program: CheckedProgram): RanOutcome {
  const report = runWithConsole(program, seededRandom(GOLDEN_RANDOM_SEED));
  const printed = printedText(report.console);
  const { outcome } = report;
  if (outcome.status === 'returned') {
    return { status: 'returned', value: encodeValue(outcome.value), printed, error: null };
  }
  const error =
    outcome.status === 'raised'
      ? { type: outcome.error.kind, line: outcome.error.span.line }
      : { type: 'Paused', line: outcome.pause.line };
  return { status: 'raised', value: null, printed, error };
}

function refusalOf(source: string, diagnostics: readonly Diagnostic[]): PyBotOutcome {
  const first = diagnostics[0];
  const message = first?.message ?? 'refused';
  const line = first?.span.line ?? 0;
  const program = diagnostics.every((item) => item.code.startsWith('alias.'))
    ? programBeyondAliasing(source)
    : undefined;
  return program === undefined || first === undefined
    ? { status: 'refused', value: null, printed: '', error: null, message, line }
    : {
        status: 'aliasing',
        value: null,
        printed: '',
        error: null,
        code: first.code,
        message,
        line,
        ran: runChecked(program),
      };
}

export function runPyBot(source: string): PyBotOutcome {
  const checked = checkSource(source);
  return checked.ok ? runChecked(checked.program) : refusalOf(source, checked.diagnostics);
}
