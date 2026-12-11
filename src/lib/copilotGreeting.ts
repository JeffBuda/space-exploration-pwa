/**
 * Chat-only greetings and the "what can you do" introduction. A line counts only when it is
 * nothing but the greeting: "Hi, what's my cargo?" carries on to the normal pipeline. These
 * replies are not ledger intents, so they never produce an engine action.
 *
 * The time-of-day phrase is used once — for the initial greeting of a new chat and for the
 * first bare greeting typed in a session — so later messages never repeat it.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { CONFIRMATION_POLICY_TEXT } from './copilotConfirmationText';
import { say } from './copilotChatMessages';
import { EMPTY_CONVERSATION_CONTEXT } from './copilotConversation';
import type { CopilotMessage, CopilotSession } from './copilotTypes';
import { timeAwareGreeting, type LocalTimeContext } from './localTime';

export type GreetingKind = 'greeting' | 'introduction';

const GREETING =
  /^(?:hi|hiya|hello|hey|yo|greetings|good (?:morning|afternoon|evening|night))(?: there)?(?: starbot)?$/;
const INTRODUCTION = /^(?:what can you do|what do you do|what can you help with)$/;

const TIME_GREETING = /^Good (?:morning|afternoon|evening|night)\./;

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

/** True once StarBot has already opened with a time-of-day phrase in this session. */
export function sessionHasTimeGreeting(messages: readonly CopilotMessage[]): boolean {
  return messages.some((m) => m.role === 'copilot' && TIME_GREETING.test(m.text));
}

/**
 * The reply for a matched greeting kind. A first bare greeting with a clock context gets
 * the time-of-day phrase; everything else (later greetings, introductions, no clock)
 * gets the plain reply.
 */
export function greetingReplyFor(
  kind: GreetingKind,
  context: LocalTimeContext | null,
  alreadyGreetedWithTime: boolean
): string {
  if (kind === 'introduction' || context === null || alreadyGreetedWithTime) {
    return greetingReply(kind);
  }
  return `${timeAwareGreeting(context)}${GREETING_TEXT.slice('Hello.'.length)}`;
}

const INTRO =
  'StarBot online. Type a command, or tap “help” to see what I understand. I always ask before acting.';

/** The first message of a new chat, with the time-aware greeting when the clock is known. */
export function initialGreetingText(context: LocalTimeContext | null): string {
  return context === null ? INTRO : `${timeAwareGreeting(context)} ${INTRO}`;
}

/** A new chat's first session: StarBot's opening greeting, posted once, time-aware when supplied. */
export function createInitialCopilotSession(
  state: GameState,
  nowMs: number,
  context: LocalTimeContext | null
): CopilotSession {
  const empty: CopilotSession = {
    messages: [],
    pending: null,
    context: EMPTY_CONVERSATION_CONTEXT,
    confirmations: true,
  };
  return say(empty, initialGreetingText(context), state, nowMs);
}
