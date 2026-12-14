/**
 * Body-in-system inspection questions: "tell me about Luna in Sol",
 * "inspect Hawking c-1 in Hawking". The locator names a body and the system that
 * scopes it, so the clause is read here — before the classifier, which would tie
 * the body-inspection and system-inspection intents — and resolved through the
 * shared body resolver, which matches only inside a revealed system. Only a
 * subject carrying an "in"/"at" locator is claimed; every other question keeps
 * its existing path. A negation, suggestion or condition is not claimed. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { resolveNamedBody } from './copilotBodyResolution';
import { normalizeCopilotInput } from './copilotNormalization';
import { questionText } from './copilotQuestionText';
import type { Failure } from './copilotTargetReply';
import type { CopilotCommand } from './copilotTypes';

export interface LocatorResolution {
  readonly command: CopilotCommand;
  readonly note: string | null;
}

export type LocatorFailure = Failure;

const UNSAFE_SPEECH_ACTS: ReadonlySet<string> = new Set([
  'NEGATED_COMMAND',
  'SUGGESTION',
  'CONDITIONAL',
]);

const INFO_PATTERN =
  /^(?:tell me about|inspect|info on|info|what do we know about|show me information about) (.+)$/;

/** A "<body> in|at <system>" locator subject: a preposition between two named parts. */
const LOCATOR_SUBJECT = /^(.+?)\s+(?:in|at)\s+(.+)$/;

function subjectOf(clause: string): string | null {
  const match = INFO_PATTERN.exec(questionText(clause));
  return match?.[1] ?? null;
}

/**
 * Resolve an inspection question whose subject is a body-in-system locator, or
 * return null when the clause is not one. An unrevealed system or a body that is
 * not in the named system is a refusal from the shared resolver: it names only
 * bodies the player may know.
 */
export function resolveLocatorQuestion(
  clause: string,
  state: GameState
): LocatorResolution | LocatorFailure | null {
  if (UNSAFE_SPEECH_ACTS.has(normalizeCopilotInput(clause).speechAct)) return null;
  const subject = subjectOf(clause);
  const locator = subject === null ? null : LOCATOR_SUBJECT.exec(subject);
  if (locator === null) return null;
  // The resolver reads "body system" (its splits are on word boundaries); the
  // preposition itself only marks the split.
  const named = resolveNamedBody(`${locator[1]} ${locator[2]}`, state);
  if (named.status === 'match') {
    return {
      command: { kind: 'body_info', bodyId: named.bodyId },
      note: named.note,
    };
  }
  if (named.status === 'ambiguous') {
    return { error: named.error, ambiguity: { query: named.query, choices: named.choices } };
  }
  return { error: named.missing };
}
