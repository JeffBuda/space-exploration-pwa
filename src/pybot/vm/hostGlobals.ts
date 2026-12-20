import type { Span } from '../ast/nodes';
import { allocateCount } from './meter';
import { done, type Step, type VmState } from './state';
import type { Value } from './values';

/**
 * A host global read for the first time in a run (S3-1, SPEC.md section 9). The host builds it lazily from the
 * observation, and its records and collections are charged to the allocation budget once, on that first read, so a
 * script that never reads `universe` never pays for it. Returns undefined when the host has no global of that name.
 */
export function lookupHosted(state: VmState, name: string, span: Span): Step<Value> | undefined {
  const hosted = state.hosted;
  const value = hosted?.scope(name);
  if (hosted === undefined || value === undefined) {
    return undefined;
  }
  if (hosted.built.has(name)) {
    return done(state, value);
  }
  const charged = allocateCount(state, countBuilt(value), span);
  if (!charged.ok) {
    return charged;
  }
  const built = { scope: hosted.scope, built: new Set([...hosted.built, name]) };
  return done({ ...charged.state, hosted: built }, value);
}

/** The records, lists, tuples and dicts a host value is made of: each one is an allocation when it is built. */
function countBuilt(value: Value): number {
  if (value.type === 'record') {
    return 1 + sumOf([...value.fields.values()]);
  }
  if (value.type === 'list' || value.type === 'tuple') {
    return 1 + sumOf(value.items);
  }
  if (value.type === 'dict') {
    return 1 + sumOf([...value.entries.values()]);
  }
  return 0;
}

function sumOf(values: readonly Value[]): number {
  return values.reduce((total, value) => total + countBuilt(value), 0);
}
