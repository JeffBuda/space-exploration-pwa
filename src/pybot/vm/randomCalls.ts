import type { CallNode, Span } from '../ast/nodes';
import { evalAll } from './evaluation';
import { copyElements, spend } from './meter';
import { errorAt } from './errors';
import {
  allocatesResult,
  minimumDraws,
  runRandomFunction,
  type RandomResult,
} from './random/randomTable';
import { commitPlace, evalPlace, readPlace, writePlace, type Place } from './places';
import { settle } from './natives';
import { done, failure, type Step, type VmState } from './state';
import { itemCount } from './sizes';
import { NONE, type Value } from './values';

/** One random draw costs five instructions (LANGUAGE.md section 8). */
const DRAW_COST = 5;

/** Calls a `random` function with evaluated arguments: the draws it made are charged, and the generator moves on. */
export function callRandom(
  state: VmState,
  name: string,
  args: readonly Value[],
  span: Span
): Step<Value> {
  const precheck = spend(state, span, DRAW_COST * minimumDraws(name, args));
  if (!precheck.ok) {
    return failure(state, precheck.error);
  }
  const outcome = runRandomFunction(name, state.random, args, span);
  if (!outcome.ok) {
    return failure(state, outcome.error);
  }
  if (outcome.value.updated !== undefined) {
    const message = `${name} changes its list in place, so call it with the list's name`;
    return failure(state, errorAt('NotYetSupported', message, span));
  }
  return settleDraws(state, name, outcome.value, span);
}

function settleDraws(state: VmState, name: string, result: RandomResult, span: Span): Step<Value> {
  const charged = spend(state, span, DRAW_COST * result.draws);
  if (!charged.ok) {
    return failure(state, charged.error);
  }
  const advanced: VmState = { ...charged.state, random: result.state };
  const settled = settle(advanced, [result.value], allocatesResult(name), span);
  return settled.ok ? done(settled.state, result.value) : settled;
}

/**
 * A call to a function that changes its list in place (shuffle), which names the list it changes. The list is read as a
 * place, shuffled, and written back along the place, as `xs.sort()` is (PB-125). Any other argument count is an ordinary call.
 */
export function callInPlace(state: VmState, name: string, node: CallNode): Step<Value> {
  if (node.args.length !== 1) {
    const args = evalAll(state, node.args);
    return args.ok ? callRandom(args.state, name, args.value, node.span) : args;
  }
  return shuffleNamedList(state, name, node.args[0], node.span);
}

/** Reads the list the call names as a place, runs the call on its items, and writes the rebuilt list back to the place. */
function shuffleNamedList(
  state: VmState,
  name: string,
  target: CallNode['args'][number],
  span: Span
): Step<Value> {
  const place = evalPlace(state, target);
  if (!place.ok) {
    return place;
  }
  const current = readPlace(place.value, span);
  if (!current.ok) {
    return failure(place.state, current.error);
  }
  const precheck = spend(place.state, span, DRAW_COST * minimumDraws(name, [current.value]));
  if (!precheck.ok) {
    return failure(place.state, precheck.error);
  }
  const outcome = runRandomFunction(name, place.state.random, [current.value], span);
  if (!outcome.ok) {
    return failure(place.state, outcome.error);
  }
  const charged = spend(place.state, span, DRAW_COST * outcome.value.draws);
  if (!charged.ok) {
    return failure(place.state, charged.error);
  }
  const advanced: VmState = { ...charged.state, random: outcome.value.state };
  const updated = outcome.value.updated;
  return updated === undefined
    ? done(advanced, NONE)
    : writeBack(advanced, place.value, updated, span);
}

/** Stores the rebuilt list along its place, charging the elements it copied (PB-127). */
function writeBack(state: VmState, place: Place, updated: Value, span: Span): Step<Value> {
  const written = writePlace(place, updated, span);
  if (!written.ok) {
    return failure(state, written.error);
  }
  const copied = copyElements(state, itemCount(updated), span);
  if (!copied.ok) {
    return copied;
  }
  const stored = commitPlace(copied.state, place, written.value, span);
  return stored.ok ? done(stored.state, NONE) : stored;
}
