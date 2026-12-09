/** What the host and the games say to each other. A game supplies a view; the host runs it. */
import type { ComponentType } from 'react';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import type { MinigameSim, SimState } from '@/engine/minigames/minigame.sim.types';
import type { Course, MinigameLog, Params, RunSetup } from '@/engine/minigames/minigame.types';
import type { FrameSource } from '@/lib/frameSource';

/** One finished attempt, as the log sink sees it. */
export interface MinigameAttempt {
  readonly key: string;
  readonly params: Params;
  readonly course: Course | undefined;
  readonly log: MinigameLog;
}

/** Where finished attempts go (the export of D5 plugs in here); the host never reads it back. */
export interface MinigameLogSink {
  readonly record: (attempt: MinigameAttempt) => void;
}

export const NO_SINK: MinigameLogSink = {
  record: () => undefined,
};

/** What a game's pure view is given on every render. */
export interface MinigameViewProps<C, S extends SimState, K> {
  readonly config: C;
  /** The sim state as of the last HUD update. */
  readonly state: S;
  /** What the game's controls say (a slider position, a thruster), made by `useControls`. */
  readonly controls: K;
  readonly stakes: string;
  /** Calls `listener(state)` after every sim step, for painters; returns the unsubscribe. */
  readonly onStep: (listener: (state: S) => void) => () => void;
}

/** A game's side of the host: the sim, how its config is seeded, its controls and its view. */
export interface MinigameView<C, S extends SimState, I, K> {
  readonly sim: MinigameSim<C, S, I>;
  /** The seeded config of an attempt, under the run's params and course. */
  readonly configFor: (key: string, params: Params, course: Course | undefined) => C;
  /** Turns the player's gestures into logged input; `input` logs a short list of integers. */
  readonly useControls: (input: (raw: readonly number[]) => void) => K;
  readonly View: ComponentType<MinigameViewProps<C, S, K>>;
}

/** What the shell gives a game's screen. */
export interface MinigameContainerProps {
  /** Seeds the run; a new key (a new attempt) remounts it. */
  readonly runKey: string;
  readonly dispatch: GameDispatch;
  /** The run's fixed parameters and course; absent means the defaults. */
  readonly setup?: RunSetup;
  /** Frame clock for the run; tests and stories pass their own. */
  readonly frames?: FrameSource;
  readonly sink?: MinigameLogSink;
  /** What losing costs, worded up front; a game with no stakes line ignores it. */
  readonly stakes: string;
  /** The body the ship is at; a game with no use for it ignores it. */
  readonly bodyName: string;
  readonly safety: 'Safe' | 'Unsafe';
}

/** The text of a game's action dock: the d100 alternative, and an abort when the game can be called off. */
export interface MinigameDockText {
  readonly roll: string;
  readonly abort?: string;
}

export interface MinigameDockProps {
  readonly onAcceptD100Roll: () => void;
  readonly onAbort: () => void;
}

/** What the shell needs to show a game on the shared MINIGAME screen. */
export interface MinigameUi {
  readonly Container: ComponentType<MinigameContainerProps>;
  readonly Dock: ComponentType<MinigameDockProps>;
}
