import type { Span } from '../ast/nodes';
import { errorAt } from './errors';
import {
  arityError,
  clampIndex,
  intArgument,
  optionalInt,
  plain,
  type Method,
  type MethodResult,
} from './methodTypes';
import { all3, fail, ok, type Outcome } from './outcome';
import { isSpaceChar, joinText, replaceText, splitText } from './stringSplit';
import { textChars, textLength } from './text';
import { boolValue, NONE, strValue, typeName, type Value } from './values';

type StrValue = Extract<Value, { readonly type: 'str' }>;
type StrMethod = Method<StrValue>;

/** Checks the argument count first, then runs the method; one wrapper keeps every method's checks the same. */
function withArity(
  name: string,
  bounds: readonly [number, number],
  run: (text: string, args: readonly Value[], span: Span) => Outcome<MethodResult>
): StrMethod {
  return (receiver, args, span) => {
    const wrong = arityError(`str.${name}`, args.length, bounds, span);
    return wrong === undefined ? run(receiver.value, args, span) : fail(wrong);
  };
}

function textArgument(name: string, position: number, value: Value, span: Span): Outcome<string> {
  return value.type === 'str'
    ? ok(value.value)
    : fail(
        errorAt(
          'TypeError',
          `${name}() argument ${position} must be str, not ${typeName(value)}`,
          span
        )
      );
}

function stripText(text: string, strips: (char: string) => boolean): string {
  const chars = textChars(text);
  const first = chars.findIndex((char) => !strips(char));
  if (first === -1) {
    return '';
  }
  const last = chars.reduce((end, char, at) => (strips(char) ? end : at + 1), first);
  return chars.slice(first, last).join('');
}

function strip(text: string, args: readonly Value[], span: Span): Outcome<MethodResult> {
  const chars = args.length === 0 ? NONE : args[0];
  if (chars.type === 'None') {
    return plain(strValue(stripText(text, isSpaceChar)));
  }
  const set = textArgument('strip', 1, chars, span);
  return set.ok ? plain(strValue(stripText(text, (char) => set.value.includes(char)))) : set;
}

function prefixes(value: Value, name: string, span: Span): Outcome<readonly string[]> {
  const options = value.type === 'tuple' ? value.items : [value];
  const wrong = options.find((option) => option.type !== 'str');
  if (wrong !== undefined) {
    const message = `${name} first arg must be str or a tuple of str, not ${typeName(wrong)}`;
    return fail(errorAt('TypeError', message, span));
  }
  return ok(options.map((option) => (option.type === 'str' ? option.value : '')));
}

interface Window {
  readonly chars: readonly string[];
  readonly from: number;
  readonly to: number;
}

/** The part of the text that `start` and `end` select; Python never lets a `start` past the end match, even an empty text. */
function windowOf(text: string, start: number, end: number): Window {
  const chars = textChars(text);
  const from = start < 0 ? Math.max(start + chars.length, 0) : start;
  return { chars, from, to: clampIndex(end, chars.length) };
}

function matchesWindow(window: Window, option: string, atStart: boolean): boolean {
  const length = textLength(option);
  const offset = atStart ? window.from : window.to - length;
  const fits = window.to - length >= window.from && window.from <= window.chars.length;
  return fits && window.chars.slice(offset, offset + length).join('') === option;
}

/** `startswith` and `endswith`: a str or a tuple of str, over `text[start:end]`. */
function tailMatch(name: 'startswith' | 'endswith'): StrMethod {
  return withArity(name, [1, 3], (text, args, span) => {
    const found = all3(
      prefixes(args[0], name, span),
      optionalInt(args, 1, 0, span),
      optionalInt(args, 2, textLength(text), span)
    );
    if (!found.ok) {
      return found;
    }
    const [options, start, end] = found.value;
    const window = windowOf(text, start, end);
    return plain(
      boolValue(options.some((option) => matchesWindow(window, option, name === 'startswith')))
    );
  });
}

function replace(text: string, args: readonly Value[], span: Span): Outcome<MethodResult> {
  const found = all3(
    textArgument('replace', 1, args[0], span),
    textArgument('replace', 2, args[1], span),
    args.length > 2 ? intArgument(args[2], span) : ok(-1)
  );
  if (!found.ok) {
    return found;
  }
  const [old, next, count] = found.value;
  return plain(strValue(replaceText(text, old, next, count)));
}

function split(text: string, args: readonly Value[], span: Span): Outcome<MethodResult> {
  const separator = args.length === 0 ? NONE : args[0];
  const maxsplit = args.length > 1 ? intArgument(args[1], span) : ok(-1);
  if (!maxsplit.ok) {
    return maxsplit;
  }
  const parts = splitText(text, separator, maxsplit.value, span);
  return parts.ok ? ok({ value: parts.value, allocates: true }) : parts;
}

function join(text: string, args: readonly Value[], span: Span): Outcome<MethodResult> {
  const joined = joinText(text, args[0], span);
  return joined.ok ? plain(joined.value) : joined;
}

const changeCase = (name: string, change: (text: string) => string): StrMethod =>
  withArity(name, [0, 0], (text) => plain(strValue(change(text))));

/** The str methods PyBot runs (PB-050), by Python name. Every one takes positional arguments only. */
export const STR_METHODS: Readonly<Record<string, StrMethod>> = Object.freeze({
  join: withArity('join', [1, 1], join),
  split: withArity('split', [0, 2], split),
  upper: changeCase('upper', (text) => text.toUpperCase()),
  lower: changeCase('lower', (text) => text.toLowerCase()),
  strip: withArity('strip', [0, 1], strip),
  startswith: tailMatch('startswith'),
  endswith: tailMatch('endswith'),
  replace: withArity('replace', [2, 3], replace),
});
