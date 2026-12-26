/**
 * The plan of a `debug` command. The shell decides what a line does when the chat runs it, so the
 * plan holds no actions: it only keeps the line from being refused while a proposal is built. Pure.
 */
import { readOnlyPlan } from './copilotPlanSupport';
import type { CopilotCommand, CopilotPlan } from './copilotTypes';
import type { DebugCommand } from './copilotDebugTypes';

export function isDebugCommand(command: CopilotCommand): command is DebugCommand {
  return command.kind === 'debug';
}

export function planDebugCommand(command: DebugCommand): CopilotPlan {
  return readOnlyPlan(`Debug: ${command.line.replace(/^\s*(debug|dbg)\s*/i, '') || 'help'}`, {
    text: '',
  });
}
