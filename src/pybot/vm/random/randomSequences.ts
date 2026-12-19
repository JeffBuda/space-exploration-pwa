import type { Span } from '../../ast/nodes';
import { errorAt } from '../errors';
import { getItem } from '../indexing';
import { collect, fail, ok } from '../outcome';
import { intValue, listValue, NONE, typeName, type Value } from '../values';
import type { RandomState } from './mersenne';
import { lengthOf, realArg } from './randomArgs';
import { randbelow, type Counted, type RandomCall } from './randomFunctions';

/** One state, the swaps made, and the draws they took: the fold that shuffle runs from the end of the list. */
interface Shuffling {
  readonly state: RandomState;
  readonly items: readonly Value[];
  readonly draws: number;
}

/** The items with positions i and j exchanged; every other item stays where it is. */
function swapAt(items: readonly Value[], i: number, j: number): readonly Value[] {
  const source = (position: number): number => {
    if (position === i) {
      return j;
    }
    return position === j ? i : position;
  };
  return items.map((_, position) => items[source(position)]);
}

/** CPython's shuffle: for i from the last index down to 1, swap x[i] with x[randbelow(i + 1)]. */
export function shuffleItems(state: RandomState, items: readonly Value[]): Shuffling {
  const positions = Array.from(
    { length: Math.max(0, items.length - 1) },
    (_, offset) => items.length - 1 - offset
  );
  return positions.reduce<Shuffling>(
    (acc, i): Shuffling => {
      const drawn = randbelow(acc.state, i + 1);
      return {
        state: drawn.state,
        items: swapAt(acc.items, i, drawn.value),
        draws: acc.draws + drawn.draws,
      };
    },
    { state, items, draws: 0 }
  );
}

/** `shuffle(x)`: a list is rebuilt and handed back as `updated`; a tuple, str or range can only be shuffled if it has no swap. */
export function shuffleCall(
  state: RandomState,
  [target]: readonly Value[],
  span: Span
): RandomCall {
  if (target.type === 'list') {
    const shuffled = shuffleItems(state, target.items);
    return ok({
      value: NONE,
      state: shuffled.state,
      draws: shuffled.draws,
      updated: listValue(shuffled.items),
    });
  }
  const length = lengthOf(target);
  if (length === undefined) {
    return fail(errorAt('TypeError', `object of type '${typeName(target)}' has no len()`, span));
  }
  return length < 2
    ? ok({ value: NONE, state, draws: 0 })
    : fail(
        errorAt('TypeError', `'${typeName(target)}' object does not support item assignment`, span)
      );
}

/** The strategy CPython picks from the population size and k (Lib/random.py, sample): a pool up to this size, a set above it. */
function poolLimit(k: number): number {
  return 21 + (k > 5 ? 4 ** Math.ceil(Math.log(k * 3) / Math.log(4)) : 0);
}

type Picks = Counted<readonly number[]>;

/** A pool fold: the picks so far, and the virtual list that the picks have rearranged. */
interface PoolFold extends Picks {
  readonly pool: ReadonlyMap<number, number>;
}

/** The pool strategy: picks from a virtual list, where a pick moves the last unpicked item into its slot. */
function poolPicks(state: RandomState, n: number, k: number): Picks {
  const start: PoolFold = { value: [], state, draws: 0, pool: new Map<number, number>() };
  const folded = Array.from({ length: k }).reduce<PoolFold>((acc, _, i): PoolFold => {
    const drawn = randbelow(acc.state, n - i);
    const picked = acc.pool.get(drawn.value) ?? drawn.value;
    const last = acc.pool.get(n - i - 1) ?? n - i - 1;
    return {
      value: [...acc.value, picked],
      state: drawn.state,
      draws: acc.draws + drawn.draws,
      pool: new Map<number, number>([...acc.pool, [drawn.value, last] as const]),
    };
  }, start);
  return { value: folded.value, state: folded.state, draws: folded.draws };
}

/** A pick that is not one already taken: CPython redraws until it is new. */
function freshPick(state: RandomState, n: number, taken: readonly number[]): Counted<number> {
  const drawn = randbelow(state, n);
  if (!taken.includes(drawn.value)) {
    return drawn;
  }
  const retried = freshPick(drawn.state, n, taken);
  return { ...retried, draws: retried.draws + drawn.draws };
}

/** The set strategy, for a population too large for the pool: k distinct indices, each a fresh draw. */
function setPicks(state: RandomState, n: number, k: number): Picks {
  return Array.from({ length: k }).reduce<Picks>(
    (acc): Picks => {
      const picked = freshPick(acc.state, n, acc.value);
      return {
        value: [...acc.value, picked.value],
        state: picked.state,
        draws: acc.draws + picked.draws,
      };
    },
    { value: [], state, draws: 0 }
  );
}

/** `sample(population, k)`: CPython's argument checks in CPython's order, then the pool or set strategy. */
export function sampleCall(
  state: RandomState,
  [population, count]: readonly Value[],
  span: Span
): RandomCall {
  const n = lengthOf(population);
  if (n === undefined) {
    return fail(
      errorAt('TypeError', 'Population must be a sequence. For dicts or sets, use sorted(d).', span)
    );
  }
  const k = realArg(count, span);
  if (!k.ok) {
    return k;
  }
  if (!(k.value >= 0 && k.value <= n)) {
    return fail(errorAt('ValueError', 'Sample larger than population or is negative', span));
  }
  if (count.type === 'float') {
    return fail(errorAt('TypeError', "can't multiply sequence by non-int of type 'float'", span));
  }
  const picks =
    n <= poolLimit(k.value) ? poolPicks(state, n, k.value) : setPicks(state, n, k.value);
  const chosen = collect(picks.value.map((index) => getItem(population, intValue(index), span)));
  return chosen.ok
    ? ok({ value: listValue(chosen.value), state: picks.state, draws: picks.draws })
    : fail(chosen.error);
}
