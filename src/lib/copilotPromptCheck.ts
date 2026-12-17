/**
 * Quick-prompt buttons must be lines that work right now. A reply that only reads the game offers
 * its buttons through this check, which runs each one through the same parser and planner a typed
 * line would meet, so a button never leads to "your route is empty" or "already scanned". Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { planCopilotCommand } from './copilotPlanner';
import { parseCopilotCommand } from './shipCopilotParser';
import type { CopilotReply } from './copilotTypes';

/** True when saying `prompt` in `state` is understood and the planner accepts it. */
export function promptWorks(prompt: string, state: GameState): boolean {
  const proposal = parseCopilotCommand(prompt, state);
  if (proposal?.command == null || proposal.rejection !== null) return false;
  return planCopilotCommand(proposal.command, state).blocked === null;
}

/** `reply` with only the quick prompts that work in `state`; none left means no buttons at all. */
export function withWorkingPrompts(reply: CopilotReply, state: GameState): CopilotReply {
  const { quickPrompts, ...rest } = reply;
  const working = (quickPrompts ?? []).filter((prompt) => promptWorks(prompt, state));
  return working.length > 0 ? { ...rest, quickPrompts: working } : rest;
}
