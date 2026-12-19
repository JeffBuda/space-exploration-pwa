import type { Span } from '../ast/nodes';
import { iterate } from './iteration';
import { errorAt } from './errors';
import { fail, ok, type Outcome } from './outcome';
import { PY_SPACE_CLASS, textChars } from './text';
import { listValue, strValue, typeName, type Value } from './values';

const spaceRun = (): string => `[${PY_SPACE_CLASS}]+`;

const leadingSpaces = (): string => `^[${PY_SPACE_CLASS}]+`;
const nextWord = (): string => `^[${PY_SPACE_CLASS}]*[^${PY_SPACE_CLASS}]+`;

/** Splitting on whitespace: runs count as one gap, ends are ignored, and the part after `maxsplit` keeps its tail. */
function splitSpaces(text: string, maxsplit: number): readonly string[] {
  const words = text.split(new RegExp(spaceRun())).filter((word) => word !== '');
  if (maxsplit < 0 || words.length <= maxsplit) {
    return words;
  }
  const tail = Array.from({ length: maxsplit }).reduce<string>(
    (rest) => rest.replace(new RegExp(nextWord()), ''),
    text
  );
  return [...words.slice(0, maxsplit), tail.replace(new RegExp(leadingSpaces()), '')];
}

function splitOn(text: string, separator: string, maxsplit: number): readonly string[] {
  const parts = text.split(separator);
  if (maxsplit < 0 || parts.length <= maxsplit + 1) {
    return parts;
  }
  return [...parts.slice(0, maxsplit), parts.slice(maxsplit).join(separator)];
}

/** `str.split(sep=None, maxsplit=-1)`, positional only. */
export function splitText(
  text: string,
  separator: Value,
  maxsplit: number,
  span: Span
): Outcome<Value> {
  if (separator.type === 'None') {
    return ok(listValue(splitSpaces(text, maxsplit).map(strValue)));
  }
  if (separator.type !== 'str') {
    const message = `split() argument 1 must be str or None, not ${typeName(separator)}`;
    return fail(errorAt('TypeError', message, span));
  }
  return separator.value === ''
    ? fail(errorAt('ValueError', 'empty separator', span))
    : ok(listValue(splitOn(text, separator.value, maxsplit).map(strValue)));
}

/** `separator.join(items)`: every item must be a str. */
export function joinText(separator: string, iterable: Value, span: Span): Outcome<Value> {
  const items = iterate(iterable, span);
  if (!items.ok) {
    return items;
  }
  const wrong = items.value.findIndex((item) => item.type !== 'str');
  if (wrong !== -1) {
    const message = `sequence item ${wrong}: expected str instance, ${typeName(items.value[wrong])} found`;
    return fail(errorAt('TypeError', message, span));
  }
  return ok(
    strValue(items.value.map((item) => (item.type === 'str' ? item.value : '')).join(separator))
  );
}

/** Replaces the first `count` matches (all when `count` is negative); an empty `old` matches between every character. */
export function replaceText(text: string, old: string, replacement: string, count: number): string {
  if (old === '') {
    const chars = textChars(text);
    const slots = Math.min(count < 0 ? chars.length + 1 : count, chars.length + 1);
    return Array.from(
      { length: chars.length + 1 },
      (_, at) => (at < slots ? replacement : '') + (chars[at] ?? '')
    ).join('');
  }
  const parts = text.split(old);
  if (count < 0 || count >= parts.length - 1) {
    return parts.join(replacement);
  }
  return `${parts.slice(0, count + 1).join(replacement)}${old}${parts.slice(count + 1).join(old)}`;
}

/** Whitespace characters as Python counts them. */
export const isSpaceChar = (char: string): boolean => new RegExp(spaceRun()).test(char);
