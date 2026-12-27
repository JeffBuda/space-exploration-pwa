/**
 * Runs an approved plan. The stored phrases are replayed one by one on the live state, each through
 * the normal parser and planner, so a step that went stale while the plan waited (Energy spent,
 * screen changed, pirates) is refused and ends the run, never forced. The ship time passes in one
 * go, like "wait": the actions are the same ones the chat would have sent one at a time.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { blockedPlan } from './copilotPlanSupport';
import { doneLabel } from './copilotPlanMilestones';
import { runReply } from './copilotPlanText';
import { groupBeats, walkSteps, type Beat } from './copilotPlanWalk';
import type { PlanRunCommand } from './copilotAdviceTypes';
import type { CopilotPlan } from './copilotTypes';

const capitalized = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function reportLine(beat: Beat, final: GameState): string {
  return beat.milestone === null
    ? capitalized(beat.steps[0].summary)
    : doneLabel(beat.milestone, final);
}

/** What the plan does right now: its actions, and the report of what they will have done. */
export function planPlanRun(command: PlanRunCommand, state: GameState, nowMs: number): CopilotPlan {
  const summary = `run a ${command.steps.length}-step plan`;
  const walk = walkSteps(
    state,
    nowMs,
    (_current, index) => command.steps[index] ?? null,
    () => false
  );
  if (walk.steps.length === 0) {
    return blockedPlan(summary, walk.stopped ?? 'That plan has nothing left to do.');
  }
  const text = runReply({
    lines: groupBeats(walk.steps).map((beat) => reportLine(beat, walk.final)),
    seconds: walk.steps.reduce((total, step) => total + step.seconds, 0),
    stopped: walk.stopped,
    final: walk.final,
  });
  return {
    summary,
    blocked: null,
    actions: walk.steps.flatMap((step) => step.actions),
    effect: null,
    reply: { text },
  };
}
