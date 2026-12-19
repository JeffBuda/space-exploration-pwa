import type { Span } from '../ast/nodes';
import { dictKeyOf } from './dicts';
import { errorAt } from './errors';
import { iterate } from './iteration';
import { collect, fail, ok, type Outcome } from './outcome';
import type { DictEntries, DictKey, Value } from './values';

/** One (key, value) item of an iterable of pairs, as `dict(pairs)` and `d.update(pairs)` read it. */
function pairAt(item: Value, at: number, span: Span): Outcome<readonly [Value, Value]> {
  const parts = iterate(item, span);
  if (!parts.ok) {
    const message = `cannot convert dictionary update sequence element #${at} to a sequence`;
    return fail(errorAt('TypeError', message, span));
  }
  if (parts.value.length !== 2) {
    const message = `dictionary update sequence element #${at} has length ${parts.value.length}; 2 is required`;
    return fail(errorAt('ValueError', message, span));
  }
  return ok([parts.value[0], parts.value[1]] as const);
}

/** The entries of `base` with each pair of `source` set in order, where a key already there keeps its place. */
export function mergePairs(base: DictEntries, source: Value, span: Span): Outcome<DictEntries> {
  if (source.type === 'dict') {
    return ok(new Map([...base, ...source.entries]));
  }
  const items = iterate(source, span);
  if (!items.ok) {
    return items;
  }
  const pairs = collect(items.value.map((item, at) => pairAt(item, at, span)));
  if (!pairs.ok) {
    return pairs;
  }
  const keyed = collect(
    pairs.value.map(([key, value]) => {
      const name = dictKeyOf(key, span);
      return name.ok ? ok([name.value, value] as const) : name;
    })
  );
  return keyed.ok ? ok(new Map<DictKey, Value>([...base, ...keyed.value])) : keyed;
}
