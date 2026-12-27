/**
 * The chat step of a `debug` line. It is the one command that reads the session as well as the game:
 * the last result is kept on the session so `more`, `note`, `copy` and `move` continue it. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import {
  idle,
  mark,
  propose,
  replyWith,
  reminder,
  say,
  type CopilotStep,
} from './copilotChatMessages';
import type { DebugCommand } from './copilotDebugTypes';
import { isDebugCommand } from './copilotDebugPlanner';
import type { CopilotCommand, CopilotSession } from './copilotTypes';
import { isDebugLine, pagerLine } from './debugLine';
import { readDebugHost } from './debugHostSlot';
import { pluggedDebugShell } from './debugShellSlot';

export { isDebugLine };

const REPORT_CHAT_LINES = 12;
const NOT_LOADED = 'The debug tools are still loading. Send that line again in a moment.';

/** The line a debug turn runs: a bare "more" or "page 2" while a result is open, or a line that opens with debug. */
export function debugRouteOf(input: string, session: CopilotSession): string | null {
  return pagerLine(input, session.debugView) ?? (isDebugLine(input) ? input : null);
}

/** The step of a debug command, or null for any other kind of command. */
export function debugStepOf(
  asked: CopilotSession,
  text: string,
  command: CopilotCommand,
  state: GameState,
  nowMs: number
): CopilotStep | null {
  return isDebugCommand(command) ? debugShellStep(asked, text, command, state, nowMs) : null;
}

/** The last lines of the chat, oldest first, as the report shows them. */
function chatLines(session: CopilotSession): string[] {
  return session.messages
    .slice(-REPORT_CHAT_LINES)
    .map((message) => `${message.role === 'user' ? 'you' : 'starbot'}: ${message.text}`);
}

export function debugShellStep(
  asked: CopilotSession,
  text: string,
  command: DebugCommand,
  state: GameState,
  nowMs: number
): CopilotStep {
  const shell = pluggedDebugShell();
  if (shell === null) return idle(say(asked, NOT_LOADED + reminder(asked), state, nowMs));
  const outcome = shell.run(command.line, {
    state,
    view: asked.debugView ?? null,
    nowMs,
    host: readDebugHost(),
    chat: chatLines(asked),
  });
  if (outcome.blocked !== null) {
    return idle(say(asked, outcome.blocked + reminder(asked), state, nowMs));
  }
  if (outcome.confirm !== null) {
    const offer = {
      command: { kind: 'debug', line: outcome.confirm.line, confirmed: true } as const,
      summary: outcome.confirm.summary,
      note: null,
    };
    return idle({ ...propose(asked, text, offer, state, nowMs), debugView: outcome.view });
  }
  const { pending } = asked;
  const cleared =
    outcome.actions.length > 0 && pending !== null
      ? { ...mark(asked, pending.messageId, 'replaced'), pending: null }
      : asked;
  const replied = replyWith(cleared, { text: outcome.text }, command, text, state, nowMs);
  return {
    session: { ...replied, debugView: outcome.view },
    actions: outcome.actions,
    effect: null,
    ...(outcome.effect === null ? {} : { hostEffect: outcome.effect }),
    ...(outcome.copyText === null ? {} : { copyText: outcome.copyText }),
  };
}
