import type { GameState } from '@/engine/gameStateMachine.types';
import { extractCopilotEntities, type EntityType } from '@/lib/copilotEntityExtractor';
import { classifyCopilotIntent } from '@/lib/copilotIntentClassifier';
import { mutatingIntents, type SemanticIntentId } from '@/lib/copilotIntentCatalog';
import { normalizeCopilotInput, type SpeechAct } from '@/lib/copilotNormalization';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotStep } from '@/lib/copilotSession';
import type { CopilotCommand, CopilotSession } from '@/lib/copilotTypes';
import { parseCopilotCommand } from '@/lib/shipCopilotParser';

/** What the session did with the line: run it, propose it, drop a proposal, or nothing. */
export type NluOutcome = 'executed' | 'proposed' | 'dropped' | 'none';

export interface NluEntity {
  readonly type: EntityType;
  readonly value: string | number;
}

/** Everything the benchmark can read from one utterance. Computed by the real pipeline. */
export interface NluObservation {
  readonly speechAct: SpeechAct;
  readonly intentId: SemanticIntentId | null;
  readonly commandKind: CopilotCommand['kind'] | null;
  readonly entities: readonly NluEntity[];
  readonly needsClarification: boolean;
  readonly outcome: NluOutcome;
  /** True when the line would change the game: a mutating proposal or an executed action. */
  readonly mutationProposed: boolean;
  /** The Co-Pilot's reply to this line only, joined by new lines. */
  readonly replyText: string;
}

export type NluObserver = (input: string, state: GameState, after?: string) => NluObservation;

const MUTATING_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set(
  mutatingIntents().map((intent) => intent.commandKind)
);

const FIXED_DRAW = (): number => 0.5;

/** A proposal left over from an earlier line is not a new one, so identity decides it. */
function outcomeOf(before: CopilotSession, step: CopilotStep): NluOutcome {
  if (step.actions.length > 0) return 'executed';
  const pending = step.session.pending;
  if (pending !== null && pending !== before.pending) return 'proposed';
  if (before.pending !== null && pending === null) return 'dropped';
  return 'none';
}

function proposesMutation(step: CopilotStep): boolean {
  if (step.actions.length > 0) return true;
  const pending = step.session.pending;
  // A plan is never parsed from a line: only the advice answer offers one, and it waits for a yes.
  return (
    pending !== null &&
    pending.command.kind !== 'plan_run' &&
    MUTATING_KINDS.has(pending.command.kind)
  );
}

/**
 * Run one line through the Co-Pilot, optionally after an earlier line in the same session.
 * Stage results (speech act, entities, intent) read the line on its own.
 */
export const observeUtterance: NluObserver = (input, state, after) => {
  const normalized = normalizeCopilotInput(input);
  const extracted = extractCopilotEntities(normalized.normalized, state);
  const classification = classifyCopilotIntent(normalized, extracted, state);
  const parsed = parseCopilotCommand(normalized.normalized, state);
  const before =
    after === undefined
      ? EMPTY_COPILOT_SESSION
      : submitCopilotInput(EMPTY_COPILOT_SESSION, after, state, 0, FIXED_DRAW).session;
  const step = submitCopilotInput(before, input, state, 1, FIXED_DRAW);
  const replies = step.session.messages
    .slice(before.messages.length)
    .filter((message) => message.role === 'copilot')
    .map((message) => message.text);
  return {
    speechAct: normalized.speechAct,
    intentId: classification.selected?.intentId ?? null,
    commandKind: parsed?.command?.kind ?? null,
    entities: extracted.entities.map((entity) => ({ type: entity.type, value: entity.value })),
    needsClarification: classification.needsClarification,
    outcome: outcomeOf(before, step),
    mutationProposed: proposesMutation(step),
    replyText: replies.join('\n'),
  };
};
