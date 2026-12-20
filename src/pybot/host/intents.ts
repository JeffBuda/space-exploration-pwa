import type { GameAction } from '@/engine/gameStateMachine.types';
import { INTENT_LEDGER } from '@/playkit/ledger';
import type { Intent, Observation } from '@/playkit/types';
import { VERB_SPECS } from '../verbs/table';

/** The playkit intent that plans an engine action, or undefined when the ledger keeps it internal. */
export function intentFor(action: GameAction['type']): Intent | undefined {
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
