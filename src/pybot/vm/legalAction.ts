import type { Span } from '../ast/nodes';
import { IS_LEGAL_ACTION } from '../check/names';
import { errorAt } from './errors';
import { spend } from './meter';
import { done, failure, type Step, type VmState } from './state';
import { boolValue, typeName, type Value } from './values';
import { arityFault } from './verbs';

/** What one `is_legal_action` call charges: one planning pass, priced like a route query (LANGUAGE.md section 8). */
export const IS_LEGAL_ACTION_COST = 10;

/**
 * `is_legal_action(command)`: True when the host would plan the command the script built, so returning it now is not
 * refused. It reads the game and runs nothing, so a script can ask before it commits to a command.
 */
export function callIsLegalAction(state: VmState, args: readonly Value[], span: Span): Step<Value> {
  const arity = arityFault(IS_LEGAL_ACTION, 1, args.length, span);
  if (arity !== undefined) {
    return failure(state, arity);
  }
  const action = args[0];
  if (action.type !== 'command') {
    return failure(
      state,
      errorAt(
        'TypeError',
        `${IS_LEGAL_ACTION}() argument 'action' must be a command such as scan_system(), not ${typeName(action)}`,
        span
      )
    );
  }
  const accepts = state.hosted?.accepts;
  if (accepts === undefined) {
    return failure(
      state,
      errorAt('NotYetSupported', `${IS_LEGAL_ACTION}() needs the game host`, span)
    );
  }
  const charged = spend(state, span, IS_LEGAL_ACTION_COST, `query ${IS_LEGAL_ACTION}`);
  if (!charged.ok) {
    return charged;
  }
  return done(charged.state, boolValue(accepts(action.verb, action.args)));
}
