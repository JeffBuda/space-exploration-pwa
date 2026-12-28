/**
 * Walks a plan on a copy of the game: each step is a phrase read by the normal parser and planner,
 * then folded through the real reducer, so what the walk shows is what the engine will do. The
 * same walk runs twice. Proposing a plan, the advisor picks each phrase from the state the last
 * step left. Running one, the stored phrases are replayed on the live state, and a step the
 * planner now refuses stops the run instead of being forced.
 */
import { traitsOf } from '@/engine/phaseTraits';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { resolveRunnable } from './copilotRunnable';
import { applyActions } from './copilotPlanSupport';
import { milestoneOf, type Milestone } from './copilotPlanMilestones';
import type { CopilotCommand } from './copilotTypes';

/** Orders a plan may hold. Spending, loans, contracts and docking stay with the player. */
const PLAN_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'scan',
  'scan_frontier',
  'orbit',
  'land',
  'takeoff',
  'back',
  'undock',
  'warp',
  'select',
  'mine',
  'wait',
  'roll',
  'acknowledge_result',
]);

/** Phrases tried in one walk. A beat is a handful; this only stops a loop that never gains. */
export const MAX_WALK_STEPS = 30;

export const PIRATES_STOP = 'Pirates are on you. Say "roll" to try to evade them.';

export interface WalkStep {
  readonly utterance: string;
  readonly summary: string;
  readonly after: GameState;
  readonly actions: readonly GameAction[];
  readonly seconds: number;
  readonly milestone: Milestone | null;
}

export interface Walk {
  readonly steps: readonly WalkStep[];
  readonly final: GameState;
  /** Why the walk ended on a refusal, or null when it simply ran out or finished. */
  readonly stopped: string | null;
}

/** The phrase for step `index` on `state`, or null when there is nothing more to say. */
export type Chooser = (state: GameState, index: number) => string | null;

function shipSeconds(actions: readonly GameAction[]): number {
  return actions.reduce(
    (total, action) => (action.type === 'TICK' ? total + action.payload.deltaSeconds : total),
    0
  );
}

function underAmbush(state: GameState): boolean {
  return state.gamePhase === 'MINIGAME' && traitsOf(state).inTransitFamily;
}

type Attempt =
  | { readonly kind: 'step'; readonly step: WalkStep }
  | { readonly kind: 'stop'; readonly reason: string };

function attempt(utterance: string, state: GameState, nowMs: number): Attempt {
  if (underAmbush(state)) return { kind: 'stop', reason: PIRATES_STOP };
  const runnable = resolveRunnable(utterance, state, nowMs);
  if (!runnable.ok) return { kind: 'stop', reason: runnable.reason };
  const { command, plan } = runnable;
  if (!PLAN_KINDS.has(command.kind)) {
    return { kind: 'stop', reason: `“${utterance}” is not something a plan runs for you.` };
  }
  const after = applyActions(state, plan.actions);
  if (after === state) return { kind: 'stop', reason: `“${utterance}” changed nothing.` };
  const step: WalkStep = {
    utterance,
    summary: plan.summary,
    after,
    actions: plan.actions,
    seconds: shipSeconds(plan.actions),
    milestone: milestoneOf(state, after),
  };
  return { kind: 'step', step };
}

/**
 * Walk from `start` until the chooser has no more phrases, `finished` says the plan is long enough,
 * the ship reaches the end of the game, or a step cannot run.
 */
export function walkSteps(
  start: GameState,
  nowMs: number,
  choose: Chooser,
  finished: (steps: readonly WalkStep[]) => boolean
): Walk {
  const steps: WalkStep[] = [];
  let current = start;
  while (steps.length < MAX_WALK_STEPS && current.gamePhase !== 'END_GAME' && !finished(steps)) {
    const utterance = choose(current, steps.length);
    if (utterance === null) break;
    const tried = attempt(utterance, current, nowMs);
    if (tried.kind === 'stop') return { steps, final: current, stopped: tried.reason };
    steps.push(tried.step);
    current = tried.step.after;
  }
  return { steps, final: current, stopped: null };
}

/** The steps up to and including one that gained something. */
export interface Beat {
  readonly steps: readonly WalkStep[];
  readonly milestone: Milestone | null;
}

/** Group steps into beats. Only the last beat can lack a milestone: steps that never gained. */
export function groupBeats(steps: readonly WalkStep[]): Beat[] {
  const beats: Beat[] = [];
  let run: WalkStep[] = [];
  for (const step of steps) {
    run = [...run, step];
    if (step.milestone !== null) {
      beats.push({ steps: run, milestone: step.milestone });
      run = [];
    }
  }
  return run.length === 0 ? beats : [...beats, { steps: run, milestone: null }];
}
