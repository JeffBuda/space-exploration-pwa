/**
 * The chat's answer to "what should I do next?" and "I'm stuck". The advisor is injected, so
 * this layer needs no knowledge of the solver. The step only reads: it posts one reply, and
 * any phrase it suggests was first run through the normal parser and planner, then left for
 * the player to type. Nothing here dispatches an engine action.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { replyWith, type CopilotStep } from './copilotChatMessages';
import { rememberAdvice } from './copilotConversation';
import { normalizeCopilotInput } from './copilotNormalization';
import { screenNextStepText } from './copilotOnboardingPlanner';
import { planCopilotCommand } from './copilotPlanner';
import { parseCopilotCommand } from './shipCopilotParser';
import type {
  CopilotAdvisor,
  CopilotHint,
  CopilotSession,
  HintLevel,
  LastAdvice,
  OnboardingCommand,
} from './copilotTypes';

export type AdviceCommand = Extract<OnboardingCommand, { readonly kind: 'advice' }>;

/** An advisor with nothing to say: the chat then falls back to the screen-by-screen next step. */
export const NO_ADVISOR: CopilotAdvisor = { getNextHint: () => null };

const LEVELS: readonly HintLevel[] = ['gentle', 'specific', 'explicit'];

function deeperThan(level: HintLevel): HintLevel {
  return LEVELS[Math.min(LEVELS.indexOf(level) + 1, LEVELS.length - 1)];
}

/** A hint request starts gentle and goes a level deeper each time it repeats on the same topic. */
function hintFor(
  command: AdviceCommand,
  last: LastAdvice | null,
  state: GameState,
  advisor: CopilotAdvisor
): CopilotHint | null {
  if (command.ask === 'next') return advisor.getNextHint(state, 'explicit');
  const first = advisor.getNextHint(state, 'gentle');
  if (first === null || last?.topic !== first.topic) return first;
  return advisor.getNextHint(state, deeperThan(last.level)) ?? first;
}

/** True when the phrase parses as one fully resolved command that the planner accepts now. */
function isRunnable(utterance: string, state: GameState): boolean {
  const normalized = normalizeCopilotInput(utterance);
  if (normalized.speechAct !== 'COMMAND') return false;
  const proposal = parseCopilotCommand(normalized.normalized, state);
  if (proposal?.command == null || proposal.rejection !== null || proposal.options.length > 0) {
    return false;
  }
  return planCopilotCommand(proposal.command, state).blocked === null;
}

/** The hint's suggested phrase, kept only when the parser and planner would run it now. */
function runnablePhrase(hint: CopilotHint, state: GameState): string | undefined {
  const { suggestedUtterance: phrase } = hint;
  return phrase !== undefined && isRunnable(phrase, state) ? phrase : undefined;
}

function adviceText(command: AdviceCommand, hint: CopilotHint, state: GameState): string {
  const phrase = runnablePhrase(hint, state);
  const lines = [hint.text];
  if (hint.rationale) lines.push(`Why: ${hint.rationale}`);
  if (phrase !== undefined) lines.push(`Try saying: "${phrase}"`);
  if (command.ask === 'hint' && hint.level !== 'explicit') {
    lines.push('Ask again for a more specific hint.');
  }
  return lines.join('\n');
}

// No quoted phrase after the screen text: a `Try saying: "…"` suggestion there must
// stay the last quoted phrase, or readers extracting it would run past its closing quote.
function noAdviceText(state: GameState): string {
  return `I can't see a clear next step from here. ${screenNextStepText(state)} You can also ask for your status, or say help.`;
}

/** Answer an advice request. The reply is posted at once, with no confirmation and no action. */
export function adviceStep(
  session: CopilotSession,
  text: string,
  command: AdviceCommand,
  state: GameState,
  nowMs: number,
  advisor: CopilotAdvisor
): CopilotStep {
  const hint = hintFor(command, session.context.lastAdvice, state, advisor);
  const reply = { text: hint ? adviceText(command, hint, state) : noAdviceText(state) };
  const posted = replyWith(session, reply, command, text, state, nowMs);
  const phrase = hint ? runnablePhrase(hint, state) : undefined;
  const context = hint
    ? rememberAdvice(posted.context, {
        topic: hint.topic,
        level: hint.level,
        text: hint.text,
        ...(phrase === undefined ? {} : { suggestedUtterance: phrase }),
      })
    : posted.context;
  return { session: { ...posted, context }, actions: [], effect: null };
}
