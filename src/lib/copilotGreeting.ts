/**
 * Chat-only greetings and the "what can you do" introduction. A line counts only when it is
 * nothing but the greeting: "Hi, what's my cargo?" carries on to the normal pipeline. These
 * replies are not ledger intents, so they never produce an engine action.
 */

import { CONFIRMATION_POLICY_TEXT } from './copilotConfirmationText';

export type GreetingKind = 'greeting' | 'introduction';

const GREETING =
  /^(?:hi|hiya|hello|hey|yo|greetings|good (?:morning|afternoon|evening|night))(?: there)?(?: starbot)?$/;
const INTRODUCTION = /^(?:what can you do|what do you do|what can you help with)$/;

const GREETING_TEXT =
  'Hello. I\'m StarBot, your ship\'s co-pilot. Try "status", "what\'s my cargo?" or "scan".';

const INTRODUCTION_TEXT =
  'I\'m StarBot, your ship\'s co-pilot. I answer questions about your ship and location, and carry out clear orders such as "scan", "warp" or "mine iron". ' +
  CONFIRMATION_POLICY_TEXT;

function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function matchGreeting(input: string): GreetingKind | null {
  const text = normalize(input);
  if (GREETING.test(text)) return 'greeting';
  if (INTRODUCTION.test(text)) return 'introduction';
  return null;
}

export function greetingReply(kind: GreetingKind): string {
  return kind === 'greeting' ? GREETING_TEXT : INTRODUCTION_TEXT;
}
