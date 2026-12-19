import { lookup } from '../../lib/records';
import { PYBOT_LIMITS } from '../limits';
import { formatFloat } from './floatFormat';
import { entryPairs, viewItems } from './dicts';
import { rangeText } from './rangeMath';
import { typeName, type DictEntries, type Value } from './values';
import { textChars } from './text';

const isNotPrintable = (char: string): boolean =>
  /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\p{Zs}]/u.test(char);
const NAMED_ESCAPES: Readonly<Record<string, string>> = Object.freeze({
  '\\': '\\\\',
  '\n': '\\n',
  '\r': '\\r',
  '\t': '\\t',
});

function hex(code: number, digits: number): string {
  return code.toString(16).padStart(digits, '0');
}

function escapedCode(code: number): string {
  if (code < 0x100) {
    return `\\x${hex(code, 2)}`;
  }
  return code < 0x10000 ? `\\u${hex(code, 4)}` : `\\U${hex(code, 8)}`;
}

function escapeChar(char: string, quote: string): string {
  if (char === quote) {
    return `\\${quote}`;
  }
  const named = lookup(NAMED_ESCAPES, char);
  if (named !== undefined) {
    return named;
  }
  return char !== ' ' && isNotPrintable(char) ? escapedCode(char.codePointAt(0) ?? 0) : char;
}

/** Python's `repr(str)`: single quotes unless the text holds a single quote and no double quote. */
export function reprText(text: string): string {
  const quote = text.includes("'") && !text.includes('"') ? '"' : "'";
  return `${quote}${textChars(text)
    .map((char) => escapeChar(char, quote))
    .join('')}${quote}`;
}

function reprAll(values: readonly Value[], depth: number): readonly string[] | undefined {
  const parts = values.map((value) => reprAt(value, depth + 1));
  return parts.every((part) => part !== undefined) ? parts : undefined;
}

function reprSequence(
  items: readonly Value[],
  brackets: readonly [string, string],
  depth: number
): string | undefined {
  const parts = reprAll(items, depth);
  return parts === undefined ? undefined : `${brackets[0]}${parts.join(', ')}${brackets[1]}`;
}

function reprTuple(items: readonly Value[], depth: number): string | undefined {
  const parts = reprAll(items, depth);
  if (parts === undefined) {
    return undefined;
  }
  return items.length === 1 ? `(${parts[0]},)` : `(${parts.join(', ')})`;
}

function reprDict(entries: DictEntries, depth: number): string | undefined {
  const pairs = entryPairs(entries).map(([key, value]) => {
    const parts = reprAll([key, value], depth);
    return parts === undefined ? undefined : `${parts[0]}: ${parts[1]}`;
  });
  return pairs.every((pair) => pair !== undefined) ? `{${pairs.join(', ')}}` : undefined;
}

function reprScalar(value: Value): string | undefined {
  if (value.type === 'None') {
    return 'None';
  }
  if (value.type === 'bool') {
    return value.value ? 'True' : 'False';
  }
  if (value.type === 'int') {
    return String(value.value);
  }
  if (value.type === 'float') {
    return formatFloat(value.value);
  }
  if (value.type === 'range') {
    return rangeText(value);
  }
  return value.type === 'str' ? reprText(value.value) : undefined;
}

function reprCollection(value: Value, depth: number): string | undefined {
  if (value.type === 'list') {
    return reprSequence(value.items, ['[', ']'], depth);
  }
  if (value.type === 'tuple') {
    return reprTuple(value.items, depth);
  }
  if (value.type === 'dict') {
    return reprDict(value.entries, depth);
  }
  return value.type === 'view'
    ? reprSequence(viewItems(value.kind, value.entries), [`${typeName(value)}([`, '])'], depth)
    : undefined;
}

function reprAt(value: Value, depth: number): string | undefined {
  if (depth > PYBOT_LIMITS.maxNesting) {
    return undefined;
  }
  return reprScalar(value) ?? reprCollection(value, depth);
}

/**
 * Python's `repr` of a value, or undefined for a function or builtin, whose text holds a memory address that no
 * two runs share, and for a nest deeper than the limit (PyBot refuses to print it rather than invent text).
 */
export function reprValue(value: Value): string | undefined {
  return reprAt(value, 0);
}
