/**
 * The plan of a `debug` command. The shell decides what a line does when the chat runs it, so the
 * plan holds no actions: it only keeps the line from being refused while a proposal is built. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { actionPlan, blockedPlan, readOnlyPlan } from './copilotPlanSupport';
import type { CopilotCommand, CopilotPlan } from './copilotTypes';
import type { DebugCommand } from './copilotDebugTypes';
import { readDebugHost } from './debugHostSlot';
import { pluggedDebugShell } from './debugShellSlot';

export function isDebugCommand(command: CopilotCommand): command is DebugCommand {
  return command.kind === 'debug';
}

/** A line the player agreed to runs again here, so a proposal that went stale is refused, not forced. */
export function planDebugCommand(
  command: DebugCommand,
  state: GameState,
  nowMs: number | undefined
): CopilotPlan {
  const summary = `Debug: ${command.line.replace(/^\s*(debug|dbg)\s*/i, '') || 'help'}`;
  if (command.confirmed !== true) return readOnlyPlan(summary, { text: '' });
  const shell = pluggedDebugShell();
  if (shell === null) return blockedPlan(summary, 'The debug tools are not loaded.');
  const outcome = shell.run(command.line, {
    state,
    view: null,
    nowMs: nowMs ?? 0,
    confirmed: true,
    host: readDebugHost(),
  });
  if (outcome.blocked !== null) return blockedPlan(summary, outcome.blocked);
  if (outcome.effect !== null) {
    return {
      summary,
      blocked: null,
      actions: [],
      effect: null,
      hostEffect: outcome.effect,
      reply: { text: outcome.text },
    };
  }
  return actionPlan(state, summary, outcome.actions, () => ({ text: outcome.text }));
}
