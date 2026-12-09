/**
 * The contract every minigame sim fulfils. A sim is an extended state machine: an enumerated
 * `mode` plus numeric context, advanced by one fixed step at a time with an optional input.
 * It must be pure and integer-only (see the determinism lint block for `*.sim.ts`).
 */
import type { MinigameTransition } from './minigame.types';

export interface SimState {
  readonly mode: string;
  /** Fixed steps run so far. */
  readonly step: number;
}

/** The most input a log may carry: more events are cut off, never the whole log. */
export interface InputBudget {
  /** Events kept from a submitted log; the runner stops recording at this many. */
  readonly maxEvents: number;
  /** Integers in one event's input. */
  readonly arity: number;
}

export interface MinigameSim<C, S extends SimState, I> {
  readonly maxSteps: number;
  readonly inputBudget: InputBudget;
  /** Every mode change `step` can make; a test checks reachable behaviour against it. */
  readonly transitions: readonly MinigameTransition[];
  init: (config: C) => S;
  /** One fixed step; `input` was logged for the step being run. */
  step: (config: C, state: S, input: I | null) => S;
  isTerminal: (state: S) => boolean;
  isWin: (state: S) => boolean;
  decodeInput: (raw: readonly number[]) => I | null;
  encodeInput: (input: I) => readonly number[];
}
