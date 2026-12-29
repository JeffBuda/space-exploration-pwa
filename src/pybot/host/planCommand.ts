import type { Observation } from '@/playkit/types';
import {
  findVerb,
  hereParamOf,
  type CommandArg,
  type VerbCandidate,
  type VerbSpec,
} from '../verbs/table';
import { intentFor } from './intents';
import type { PlannedAction } from './plannedAction';

/** Whether the command registry lets PyBot send an action (PB-100, default deny). The composition root injects it. */
export type Callable = (action: PlannedAction['type']) => boolean;

/**
 * Whether these actions, applied in order to the state the script saw, change the game (PB-032, AutoBot's rule). The
 * composition root builds it from the state and the reducer. The pure core holds neither, so it never imports the game.
 */
export type ChangesGame = (actions: readonly PlannedAction[]) => boolean;

/** What planning reads: the observation the script saw, and the two rules the composition root injects. */
export interface PlanContext {
  readonly observation: Observation;
  readonly changesGame: ChangesGame;
  readonly callable: Callable;
}

/** A verb call as the VM built it: its name and its checked arguments. */
export interface CommandCall {
  readonly verb: string;
  readonly args: readonly CommandArg[];
}

export type Plan =
  | { readonly ok: true; readonly actions: readonly PlannedAction[] }
  | { readonly ok: false; readonly message: string };

interface Planned {
  readonly kind: 'planned';
  readonly actions: readonly PlannedAction[];
}

interface Refused {
  readonly kind: 'illegal' | 'no-effect' | 'not-callable';
}

type Attempt = Planned | Refused;

const ILLEGAL: Refused = Object.freeze({ kind: 'illegal' });
const NO_EFFECT: Refused = Object.freeze({ kind: 'no-effect' });
const NOT_CALLABLE: Refused = Object.freeze({ kind: 'not-callable' });

const refuse = (message: string): Plan => ({ ok: false, message });
const isPlanned = (item: Attempt): item is Planned => item.kind === 'planned';

/**
 * Plans one verb call through the playkit ledger (SPEC.md section 5). The first candidate that is legal, plans engine
 * actions, is callable, and changes the game wins. Otherwise the call is refused with a message that names the verb and
 * never an id, so a hidden id and a nonexistent one get the same text (API.md, "No hidden information").
 */
export function planCommand(call: CommandCall, context: PlanContext): Plan {
  const spec = findVerb(call.verb);
  if (spec === undefined) {
    return refuse(`${call.verb}() is not a known command`);
  }
  if (isElsewhere(spec, call.args, context.observation)) {
    return refuse(`${spec.name}() can only scan the system the ship is in: fly there first`);
  }
  const attempts = spec.candidates.map((candidate) => attempt(spec, candidate, call.args, context));
  const planned = attempts.find(isPlanned);
  return planned === undefined
    ? refuse(refusalMessage(spec.name, attempts))
    : { ok: true, actions: planned.actions };
}

/** Whether the verb must name the ship's own system and the call names another, hidden or missing one alike. */
function isElsewhere(
  spec: VerbSpec,
  args: readonly CommandArg[],
  observation: Observation
): boolean {
  const hereParam = hereParamOf(spec);
  return (
    hereParam !== undefined && argNamed(spec, hereParam, args) !== observation.currentLocationId
  );
}

function attempt(
  spec: VerbSpec,
  candidate: VerbCandidate,
  args: readonly CommandArg[],
  context: PlanContext
): Attempt {
  const intent = intentFor(candidate.action);
  if (!intent?.legal(context.observation)) {
    return ILLEGAL;
  }
  const actions: readonly PlannedAction[] = intent.plan(
    context.observation,
    intentArgs(spec, candidate, args)
  );
  if (actions.length === 0) {
    return NO_EFFECT;
  }
  if (!actions.every((action) => context.callable(action.type))) {
    return NOT_CALLABLE;
  }
  return context.changesGame(actions) ? { kind: 'planned', actions } : NO_EFFECT;
}

/** The ledger's argument names, from the verb's arguments and the candidate's constants. */
function intentArgs(
  spec: VerbSpec,
  candidate: VerbCandidate,
  args: readonly CommandArg[]
): Readonly<Record<string, unknown>> {
  const fromArgs = Object.entries(candidate.fromParams).map(
    ([intentKey, paramName]: readonly [string, string]) =>
      [intentKey, argNamed(spec, paramName, args)] as const
  );
  return Object.fromEntries([...Object.entries(candidate.fixed), ...fromArgs]);
}

function argNamed(
  spec: VerbSpec,
  paramName: string,
  args: readonly CommandArg[]
): CommandArg | undefined {
  return args[spec.params.findIndex((param) => param.name === paramName)];
}

function refusalMessage(name: string, attempts: readonly Attempt[]): string {
  if (attempts.some((item) => item.kind === 'not-callable')) {
    return `${name}() is not available to PyBot`;
  }
  if (attempts.every((item) => item.kind === 'illegal')) {
    return `${name}() is not legal in this state`;
  }
  return `${name}() would change nothing in this state`;
}
