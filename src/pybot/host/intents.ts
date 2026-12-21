import { COMMANDS } from '@/engine/commands';
import type { GameAction } from '@/engine/gameStateMachine.types';
import { INTENT_LEDGER } from '@/playkit/ledger';
import type { Observation } from '@/playkit/types';
import { VERB_SPECS } from '../verbs/table';
import type { PlannedAction } from './plannedAction';

export interface ActionRule {
  readonly legal: (observation: Observation) => boolean;
  readonly plan: (
    observation: Observation,
    args: Readonly<Record<string, unknown>>
  ) => readonly PlannedAction[];
}

const ACK_ACTIONS: readonly PlannedAction[] = Object.freeze([
  Object.freeze({ type: 'MINIGAME_ACKNOWLEDGE_RESULT' as const }),
]);
const EMPTY_ACTIONS: readonly PlannedAction[] = Object.freeze([]);

const ACKNOWLEDGE_RESULT_RULE: ActionRule = Object.freeze({
  legal: (observation: Observation): boolean => observation.minigameResultPending,
  plan: (observation: Observation): readonly PlannedAction[] =>
    observation.minigameResultPending ? ACK_ACTIONS : EMPTY_ACTIONS,
});

/** Registry-backed default-deny check for whether PyBot may invoke an engine action (PB-100). */
export function isRegistryCallable(action: GameAction['type']): boolean {
  return 'pybot' in COMMANDS[action];
}

/** The playkit intent (or PyBot's internal acknowledgement rule) that plans an engine action. */
export function intentFor(action: GameAction['type']): ActionRule | undefined {
  if (action === 'MINIGAME_ACKNOWLEDGE_RESULT') {
    return ACKNOWLEDGE_RESULT_RULE;
  }
  const entry = INTENT_LEDGER[action];
  return typeof entry === 'string' ? undefined : entry;
}

export function isActionLegal(action: GameAction['type'], observation: Observation): boolean {
  return intentFor(action)?.legal(observation) === true;
}

/** The verbs with at least one legal engine action in this observation, in verb-table order (API.md, `legal`). */
export function legalVerbNames(observation: Observation): readonly string[] {
  return VERB_SPECS.filter((spec) =>
    spec.candidates.some((candidate) => isActionLegal(candidate.action, observation))
  ).map((spec) => spec.name);
}
