/** Splitting a debug line into words and into the stages of a pipeline. Pure. */
import { parseSpokenNumber } from '../copilotSpokenNumbers';
import { EXPORT_LEADS, STAGE_WORDS } from './vocabulary';
import { lookup } from '../records';

export interface Word {
  readonly raw: string;
  readonly low: string;
}

export type Segment = readonly Word[];

export function tokenize(text: string): readonly Word[] {
  return text
    .replace(/\|/g, ' | ')
    .replace(/[?!;,]+/g, ' ')
    .split(/\s/)
    .map((raw) => raw.replace(/\.+$/, ''))
    .filter((raw) => raw !== '')
    .map((raw) => ({ raw, low: raw.toLowerCase() }));
}

/** True for the "more" of "more than", which compares a value and does not page. */
export const isMoreThan = (words: readonly Word[], index: number): boolean =>
  words[index].low === 'more' && words.at(index + 1)?.low === 'than';

const isStageWord = (word: Word | undefined): boolean =>
  word !== undefined && (lookup(STAGE_WORDS, word.low) !== undefined || word.low === 'where');

function isSeparator(words: readonly Word[], index: number): boolean {
  const { low } = words[index];
  if (low === '|' || low === 'then') return true;
  if (low !== '>' || index === 0) return false;
  const next = words.at(index + 1);
  return (
    isStageWord(next) ||
    (next !== undefined && EXPORT_LEADS.has(next.low) && isStageWord(words.at(index + 2)))
  );
}

/** The stages of a line: `|`, `then`, and a spaced `>` before a stage word all separate them. */
export function splitSegments(words: readonly Word[]): readonly Segment[] {
  const segments: Word[][] = [[]];
  words.forEach((word, index) => {
    if (isSeparator(words, index)) segments.push([]);
    else segments[segments.length - 1].push(word);
  });
  return segments.filter((segment) => segment.length > 0);
}

/** A whole number at `index`, as digits ("5", "#5") or spoken ("five", "twenty five"), and how many words it took. */
export function numberAt(
  words: readonly Word[],
  index: number
): { readonly value: number; readonly length: number } | null {
  const word = words.at(index);
  if (word === undefined) return null;
  const digits = /^#?(\d+)$/.exec(word.low);
  if (digits !== null) return { value: Number(digits[1]), length: 1 };
  return (
    parseSpokenNumber(
      words.map((each) => each.low),
      index
    ) ?? null
  );
}

export const wordsText = (words: readonly Word[]): string =>
  words.map((word) => word.raw).join(' ');
