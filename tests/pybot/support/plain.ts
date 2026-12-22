import { keyValue, type Value } from '../../../src/pybot/vm/values';
import { evaluates, runAccepted } from './runAssert';

/** A value as plain data a test can write down: an int is a number and a float is `{ float }`, so `1` and `1.0` differ. */
export type Plain =
  | null
  | boolean
  | number
  | string
  | { readonly float: number }
  | { readonly tuple: readonly Plain[] }
  | { readonly dict: readonly (readonly [Plain, Plain])[] }
  | { readonly view: string; readonly items: readonly Plain[] }
  | { readonly other: string }
  | readonly Plain[];

export function plain(value: Value): Plain {
  switch (value.type) {
    case 'None':
      return null;
    case 'bool':
    case 'int':
    case 'str':
      return value.value;
    case 'float':
      return { float: value.value };
    case 'list':
      return value.items.map(plain);
    case 'tuple':
      return { tuple: value.items.map(plain) };
    case 'dict':
      return { dict: [...value.entries].map(([key, item]) => [plain(keyValue(key)), plain(item)]) };
    case 'view':
      return {
        view: value.kind,
        items: [...value.entries].map(([key, item]) =>
          plain(value.kind === 'values' ? item : keyValue(key))
        ),
      };
    case 'function':
    case 'lambda':
      return { other: 'function' };
    case 'builtin':
    case 'range':
    case 'iterator':
    case 'module':
      return { other: value.type };
    case 'record':
      return { other: value.name };
    case 'command':
      return { other: value.verb };
  }
}

/** The plain value of one expression run as `return <expression>` inside main. */
export function evalPlain(expression: string): Plain {
  return plain(evaluates(expression));
}

/** The plain value main returns for a whole script, which must not raise. */
export function runPlain(source: string): Plain {
  const outcome = runAccepted(source);
  if (outcome.status !== 'returned') {
    const detail =
      outcome.status === 'raised'
        ? `${outcome.error.kind}: ${outcome.error.message}`
        : `paused at line ${outcome.pause.line}`;
    throw new Error(`the script raised ${detail}`);
  }
  return plain(outcome.value);
}
