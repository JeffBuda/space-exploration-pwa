/**
 * Element-price questions for the Ship Co-Pilot: "what does iron cost?",
 * "price of iron", "how much is iron worth?", each optionally scoped with
 * "at <system>". The question is read through `questionText`, the element and
 * the system through the shared revealed scopes, so an unknown element or an
 * unrevealed system is a plain refusal that names nothing hidden. A negation,
 * suggestion or condition is not a price question. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { lastScopedSubject, normalizeCopilotInput } from './copilotNormalization';
import { questionText } from './copilotQuestionText';
import { elementCandidates, systemCandidates } from './copilotTargetScope';
import { ELEMENT_LABELS, resolveTarget, SYSTEM_LABELS, type Failure } from './copilotTargetReply';
import type { CopilotCommand } from './copilotTypes';

export interface PriceResolution {
  readonly command: CopilotCommand;
  readonly note: string | null;
}

export type PriceOutcome = PriceResolution | Failure;

const UNSAFE_SPEECH_ACTS: ReadonlySet<string> = new Set([
  'NEGATED_COMMAND',
  'SUGGESTION',
  'CONDITIONAL',
]);

/** The remainder that names the element (and maybe its system), or null for another question. */
const PRICE_PATTERNS: readonly RegExp[] = [
  /^what does (.+?) cost\b(.*)$/,
  /^how much (?:is|does) (.+?) worth\b(.*)$/,
  /^how much does (.+?) cost\b(.*)$/,
  /^(?:what is )?(?:the )?price of (.+)$/,
  /^what is (.+?) worth\b(.*)$/,
];

function remainderOf(clause: string): string | null {
  const text = questionText(clause);
  for (const pattern of PRICE_PATTERNS) {
    const match = pattern.exec(text);
    if (match) return `${match[1]}${match.at(2) ?? ''}`;
  }
  return null;
}

interface PriceSubject {
  readonly elementText: string;
  readonly systemText: string | null;
}

/** Split a trailing "at|in <system>" off the remainder, when one is present. */
function subjectOf(remainder: string): PriceSubject {
  const scoped = lastScopedSubject(remainder);
  if (scoped) return { elementText: scoped.head, systemText: scoped.tail };
  return { elementText: remainder, systemText: null };
}

/** The element and optional system a price question names, resolved read-only. */
export function resolvePriceQuestion(clause: string, state: GameState): PriceOutcome | null {
  if (UNSAFE_SPEECH_ACTS.has(normalizeCopilotInput(clause).speechAct)) return null;
  const remainder = remainderOf(clause);
  if (remainder === null) return null;
  const { elementText, systemText } = subjectOf(remainder);
  const element = resolveTarget(elementText, elementCandidates(), ELEMENT_LABELS);
  if ('error' in element) {
    // "price of iron at sol" read whole still names the element when the split
    // mistook part of a multi-word element name for a system.
    if (systemText === null) return element;
    const whole = resolveTarget(remainder, elementCandidates(), ELEMENT_LABELS);
    if ('error' in whole) return element;
    return {
      command: { kind: 'element_price', symbol: whole.value },
      note: whole.note,
    };
  }
  if (systemText === null) {
    return { command: { kind: 'element_price', symbol: element.value }, note: element.note };
  }
  const system = resolveTarget(systemText, systemCandidates(state), SYSTEM_LABELS);
  if ('error' in system) return system;
  return {
    command: { kind: 'element_price', symbol: element.value, systemId: system.value },
    note: element.note ?? system.note,
  };
}
