import { lookup } from '../../../lib/records';
import type { Span } from '../../ast/nodes';
import { errorAt } from '../errors';
import { fail, type Outcome } from '../outcome';
import type { Value } from '../values';
import type { RandomState } from './mersenne';
import {
  choiceCall,
  randintCall,
  randomCall,
  randrangeCall,
  uniformCall,
  type RandomResult,
} from './randomFunctions';
import { sampleCall, shuffleCall } from './randomSequences';

/** One `random` function: how many arguments it takes, what it does, and what its call means for the VM. */
interface RandomEntry {
  readonly min: number;
  readonly max: number;
  readonly run: (state: RandomState, args: readonly Value[], span: Span) => Outcome<RandomResult>;
  /** shuffle changes its list in place, so the VM must write the list back to its name (PB-125). */
  readonly inPlace?: true;
  /** sample builds a new list, which counts as an allocation. */
  readonly builds?: true;
}

/** The functions of `random` (PB-049), by their dotted names: the names a function value carries. No `seed`. */
const RANDOM: Readonly<Record<string, RandomEntry>> = Object.freeze({
  'random.random': { min: 0, max: 0, run: (state) => randomCall(state) },
  'random.uniform': { min: 2, max: 2, run: uniformCall },
  'random.randint': { min: 2, max: 2, run: randintCall },
  'random.randrange': { min: 1, max: 3, run: randrangeCall },
  'random.choice': { min: 1, max: 1, run: choiceCall },
  'random.shuffle': { min: 1, max: 1, run: shuffleCall, inPlace: true },
  'random.sample': { min: 2, max: 2, run: sampleCall, builds: true },
});

export type { RandomResult } from './randomFunctions';

export function isRandomFunction(name: string): boolean {
  return lookup(RANDOM, name) !== undefined;
}

/** True for shuffle: its call must name the list, so the VM can change that list in place. */
export function isInPlaceFunction(name: string): boolean {
  return lookup(RANDOM, name)?.inPlace === true;
}

export function allocatesResult(name: string): boolean {
  return lookup(RANDOM, name)?.builds === true;
}

/** The dotted name of a `random` member, or undefined when `random` has no such member. */
export function randomMemberName(attr: string): string | undefined {
  const name = `random.${attr}`;
  return lookup(RANDOM, name) === undefined ? undefined : name;
}

function arityFault(name: string, entry: RandomEntry, given: number, span: Span): Outcome<never> {
  const expected = entry.min === entry.max ? `${entry.min}` : `${entry.min} to ${entry.max}`;
  return fail(errorAt('TypeError', `${name}() takes ${expected} arguments (${given} given)`, span));
}

/** Runs a `random` function on the generator's state. Arguments are checked for count first, as Python checks them. */
export function runRandomFunction(
  name: string,
  state: RandomState,
  args: readonly Value[],
  span: Span
): Outcome<RandomResult> {
  const entry = lookup(RANDOM, name);
  if (entry === undefined) {
    return fail(errorAt('NameError', `name '${name}' is not defined`, span));
  }
  if (args.length < entry.min || args.length > entry.max) {
    return arityFault(name, entry, args.length, span);
  }
  return entry.run(state, args, span);
}

/**
 * The fewest draws a call makes, which the VM charges before it runs anything (LANGUAGE.md section 8): a shuffle draws
 * once per swap, and a sample at least once per item it returns. Only these two can be large.
 */
export function minimumDraws(name: string, args: readonly Value[]): number {
  if (name === 'random.shuffle') {
    const list = argAt(args, 0);
    return list?.type === 'list' ? Math.max(0, list.items.length - 1) : 0;
  }
  const count = argAt(args, 1);
  return name === 'random.sample' && count?.type === 'int' ? Math.max(0, count.value) : 0;
}

function argAt(args: readonly Value[], index: number): Value | undefined {
  return index < args.length ? args[index] : undefined;
}
