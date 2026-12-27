/**
 * Builds the plan the advice answer proposes. The advisor is asked for the next move on the
 * state each simulated step leaves, so the plan follows the same policy a player who keeps asking
 * "what should I do next" would follow. It stops after a few gains, at an hour-scale time budget,
 * and at anything a plan does not run (see `copilotPlanWalk`). Pure: the live state is never touched.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { idle, propose, type CopilotStep, type Offer } from './copilotChatMessages';
import { rememberAdvice } from './copilotConversation';
import { plannedLabel } from './copilotPlanMilestones';
import { proposalPrompt, proposalSummary } from './copilotPlanText';
import { groupBeats, walkSteps, type Beat, type WalkStep } from './copilotPlanWalk';
import type { CopilotAdvisor, CopilotHint, CopilotSession } from './copilotTypes';

/** A plan stops after this many gains: enough to be worth one yes, few enough to stay in view. */
export const MAX_PLAN_BEATS = 3;

/** Ship time a plan may spend, past its first beat, in seconds. */
export const MAX_PLAN_SECONDS = 2 * 60 * 60;

const sumSeconds = (steps: readonly WalkStep[]): number =>
  steps.reduce((total, step) => total + step.seconds, 0);

function longEnough(steps: readonly WalkStep[]): boolean {
  const gains = steps.filter((step) => step.milestone !== null).length;
  return gains >= MAX_PLAN_BEATS || sumSeconds(steps) > MAX_PLAN_SECONDS;
}

/**
 * The beats worth proposing. Every beat but the first must reach a gain. The first may be only a
 * move toward one (a recharge, a minigame), because that is still the right next thing to say.
 */
function keptBeats(beats: readonly Beat[]): Beat[] {
  const gains = beats.filter((beat) => beat.milestone !== null);
  if (gains.length === 0) return beats.slice(0, 1);
  const kept: Beat[] = [];
  let spent = 0;
  for (const beat of gains.slice(0, MAX_PLAN_BEATS)) {
    const seconds = sumSeconds(beat.steps);
    if (kept.length > 0 && spent + seconds > MAX_PLAN_SECONDS) break;
    kept.push(beat);
    spent += seconds;
  }
  return kept;
}

const capitalized = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export interface BuiltPlan {
  readonly steps: readonly string[];
  readonly labels: readonly string[];
  readonly seconds: number;
  /** The advice for the first move, which "how" and "why" follow-ups explain. */
  readonly firstHint: CopilotHint;
}

/** The plan the advisor would walk from `state`, or null when it has no runnable first move. */
export function buildPlan(
  state: GameState,
  nowMs: number,
  advisor: CopilotAdvisor
): BuiltPlan | null {
  const seen: { first: CopilotHint | null } = { first: null };
  const walk = walkSteps(
    state,
    nowMs,
    (current, index) => {
      const hint = advisor.getNextHint(current, 'explicit');
      if (index === 0) seen.first = hint;
      return hint?.suggestedUtterance ?? null;
    },
    longEnough
  );
  const beats = keptBeats(groupBeats(walk.steps));
  const { first } = seen;
  if (beats.length === 0 || first === null) return null;
  const steps = beats.flatMap((beat) => beat.steps);
  return {
    steps: steps.map((step) => step.utterance),
    labels: beats.map((beat) =>
      beat.milestone === null
        ? capitalized(beat.steps[0].summary)
        : plannedLabel(beat.milestone, state)
    ),
    seconds: sumSeconds(steps),
    firstHint: first,
  };
}

/**
 * The advice answer as a proposal: the plan's beats and the question "Proceed?". It always waits
 * for the player, even with confirmations off. Null when the advisor has no plan to offer.
 */
export function planProposalStep(
  session: CopilotSession,
  text: string,
  state: GameState,
  nowMs: number,
  advisor: CopilotAdvisor
): CopilotStep | null {
  const built = buildPlan(state, nowMs, advisor);
  if (built === null) return null;
  const offer: Offer = {
    command: { kind: 'plan_run', steps: built.steps },
    summary: proposalSummary(built.labels),
    note: null,
    prompt: proposalPrompt(built.labels, built.seconds),
  };
  const proposed = propose(session, text, offer, state, nowMs);
  const advice = {
    topic: built.firstHint.topic,
    level: 'explicit' as const,
    text: built.firstHint.text,
    suggestedUtterance: built.steps[0],
  };
  return idle({ ...proposed, context: rememberAdvice(proposed.context, advice) });
}
