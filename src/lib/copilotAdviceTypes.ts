/**
 * Types of the advice answer: how the player asked, and the plan it can propose. They stand apart
 * from `copilotTypes` so that file, which every Co-Pilot module imports, stays small.
 */

/**
 * How a player asked for advice. `hint` ("I'm stuck", "give me a hint") starts gentle and
 * grows more specific when asked again; `next` ("what should I do next?") asks for the move.
 */
export type AdviceAsk = 'hint' | 'next';

/**
 * A short run of the player's own commands, approved once. A line never parses to it: only the
 * advice answer proposes one. Each step is a phrase read exactly like a typed line, so every
 * planner refusal still applies when the plan runs.
 */
export interface PlanRunCommand {
  readonly kind: 'plan_run';
  readonly steps: readonly string[];
}
