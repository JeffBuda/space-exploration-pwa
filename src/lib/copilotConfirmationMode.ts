/**
 * "Disable confirmation" and "enable confirmation": the player's switch for the "Proceed?"
 * prompt. A line counts only when it is nothing but the request, so an order such as "scan"
 * never flips it. The switch lives on the session; the host saves it between visits. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { append, idle, reminder, say, type CopilotStep } from './copilotChatMessages';
import type { CopilotSession } from './copilotTypes';

export type ConfirmationRequest = 'off' | 'on' | 'ask';

const LEAD = '(?:(?:please|hey|hi|starbot|can you|could you|would you|go ahead and|lets) )*';
const TRAIL = '(?: (?:please|now|for me|from now on|again|thanks|thank you))*';
const THE = '(?:(?:the|all|any|my|these|those) )*';
const NOUN =
  '(?:confirmations?|confirmation prompts?|confirm prompts?|proceed prompts?|proceed questions?|proceed|are you sure prompts?)';
const BACK = '(?:back )?';

function phrase(body: string): RegExp {
  return new RegExp(`^${LEAD}${body}${TRAIL}$`);
}

const OFF: readonly RegExp[] = [
  phrase(`(?:disable|turn off|switch off|deactivate|skip|silence|remove|get rid of) ${THE}${NOUN}`),
  phrase(`turn ${THE}${NOUN} off`),
  phrase(`${NOUN} off`),
  phrase(`(?:no more|no) ${NOUN}`),
  phrase('auto ?confirm(?: everything| orders)?'),
  phrase('(?:stop|quit) asking(?: me)?(?: to confirm| for confirmation| proceed)?'),
  phrase('(?:dont|do not|never) (?:ask|need)(?: me)?(?: to confirm| for confirmation| proceed)'),
];

const ON: readonly RegExp[] = [
  phrase(`(?:enable|turn on|switch on|activate|restore|re ?enable|bring back) ${THE}${NOUN}`),
  phrase(`turn ${THE}${NOUN} ${BACK}on`),
  phrase(`${NOUN} on`),
  phrase('(?:require|always use|use) confirmations?'),
  phrase('always confirm'),
  phrase('(?:ask|confirm)(?: with)? me (?:before|first)(?: acting| you act| doing anything)?'),
  phrase('ask(?: me)?(?: to confirm| for confirmation| proceed)(?: again)?'),
  phrase('(?:start|resume) asking(?: me)?(?: to confirm| for confirmation| proceed)?(?: again)?'),
];

const ASK: readonly RegExp[] = [
  phrase(`(?:are|is) ${THE}${NOUN} (?:on|off|enabled|disabled|active)`),
  phrase(`${NOUN} status`),
  phrase('do you (?:still )?ask(?: me)?(?: to confirm| for confirmation| proceed)'),
];

function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** The confirmation switch the line asks for, or null when it is anything else. */
export function matchConfirmationRequest(input: string): ConfirmationRequest | null {
  const text = normalize(input);
  if (ASK.some((pattern) => pattern.test(text))) return 'ask';
  if (OFF.some((pattern) => pattern.test(text))) return 'off';
  if (ON.some((pattern) => pattern.test(text))) return 'on';
  return null;
}

const TURN_OFF_HINT = 'Say "disable confirmation" to turn the prompt off.';
const TURN_ON_HINT = 'Say "enable confirmation" to have me ask "Proceed?" again.';

function replyFor(request: ConfirmationRequest, current: boolean): string {
  if (request === 'ask') {
    return current
      ? `Confirmations are on: I ask "Proceed?" before warping, landing, trading and other bigger orders. ${TURN_OFF_HINT}`
      : `Confirmations are off: I run every order as soon as I understand it. ${TURN_ON_HINT}`;
  }
  if (request === 'off') {
    return current
      ? `Okay, confirmations are off. I will run your orders as soon as I understand them. ${TURN_ON_HINT}`
      : `Confirmations are already off. ${TURN_ON_HINT}`;
  }
  return current
    ? `Confirmations are already on. ${TURN_OFF_HINT}`
    : `Okay, confirmations are on. I will ask "Proceed?" before warping, landing, trading and other bigger orders. ${TURN_OFF_HINT}`;
}

/** Apply the request to the session and say what it now does. */
export function confirmationModeStep(
  session: CopilotSession,
  input: string,
  request: ConfirmationRequest,
  state: GameState,
  nowMs: number
): CopilotStep {
  const asked = append(session, { role: 'user', text: input }, state, nowMs);
  const confirmations = request === 'ask' ? session.confirmations : request === 'on';
  const reply = replyFor(request, session.confirmations);
  const updated = { ...asked, confirmations };
  return idle(say(updated, reply + reminder(updated), state, nowMs));
}
