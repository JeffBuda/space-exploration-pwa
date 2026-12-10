/**
 * A one-word reply to an open element question is the element it names: "Iron" or "Fe" after
 * "Which element would you like to mine?". The reply is re-run as a mining order, so the planner
 * still checks it against the live body. Null for any other line, including a command word such
 * as "scan", a reference such as "it", and a word that names no element.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { liveOptions, type ConversationContext } from './copilotConversation';
import { isReferencePhrase } from './copilotFallbacks';
import { matchTarget } from './copilotMatch';
import { parseCopilotCommand } from './shipCopilotParser';
import { elementCandidates } from './copilotTargetScope';
import { CANCEL_WORDS, CONFIRM_WORDS } from './copilotVocabulary';

const ONE_WORD = /^[a-z]+$/;

function singleWord(input: string): string | null {
  const word = input
    .toLowerCase()
    .replace(/\bplease\b|[.!?,]/g, ' ')
    .trim();
  return ONE_WORD.test(word) ? word : null;
}

function namesElement(word: string): boolean {
  return matchTarget(word, elementCandidates()).status !== 'none';
}

export function openElementAnswer(
  input: string,
  context: ConversationContext,
  state: GameState
): string | null {
  const options = liveOptions(context, state);
  if (options.length === 0 || options.some((option) => option.type !== 'element')) return null;
  const word = singleWord(input);
  if (word === null || CONFIRM_WORDS.has(word) || CANCEL_WORDS.has(word)) return null;
  if (isReferencePhrase(word) || parseCopilotCommand(word, state) !== null) return null;
  return namesElement(word) ? `mine ${word}` : null;
}
