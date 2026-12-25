/** What the host and the games say to each other. A game supplies a view; the host runs it. */
import type { ComponentType } from 'react';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import type { MinigameSim, SimState } from '@/engine/minigames/minigame.sim.types';
import type {
  Course,
  MinigameLog,
  MinigameResult,
  Params,
  PendingMinigameResult,
  RunSetup,
} from '@/engine/minigames/minigame.types';
import type { FrameSource } from '@/lib/frameSource';

/** One finished attempt, as the log sink sees it. */
export interface MinigameAttempt {
  /** The game's kind, so a sink can file the attempt under its game. */
  readonly kind: string;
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

/**
 * Where a run is: 'ready' is the legacy in-view briefing held state, 'playing' runs the sim, and
 * 'done' is the instant after the finish, when the log has been submitted and the result is held
 * by the engine. The three-stage shell (Instructions → Playing → Results) owns the player-facing
 * stages; a game's view only ever plays.
 */
export type MinigameStage = 'ready' | 'playing' | 'done';

/** The Instructions screen's copy for one game, rendered by the shared host component. */
export interface MinigameInstructionsDescriptor {
  readonly title: string;
  /** The Instructions dock's primary-button label: the game's own verb for starting (absent: `Play`). */
  readonly startLabel?: string;
  /** What losing costs, worded up front; shown emphasized when present. */
  readonly stakes?: string;
  /** Short paragraphs: the goal and how the run ends. */
  readonly body: readonly string[];
  /** One line naming the controls (keyboard and touch). */
  readonly controls?: string;
}

/** The run facts an instruction descriptor may be resolved from. */
export interface MinigameInstructionsContext {
  readonly bodyName: string;
  readonly safety: 'Safe' | 'Unsafe';
  /** What losing costs in the current situation (shell-computed); empty when the game has no stakes line. */
  readonly stakes: string;
  /** The freighter the run breaches, when it is a breach run; a game worded for one reads it. */
  readonly freighter?: string;
}

/** The run breaches a docked freighter: the screens name it, and a win can open its code. */
export interface FreighterBreachFraming {
  readonly botName: string;
  /** Settles the won run and shows the bot's source in the Hacked Bots editor. */
  readonly onOpenCode: () => void;
}

/** What resolving a game's instructions needs of the run. */
export interface MinigameInstructionsInput extends MinigameInstructionsContext {
  readonly runKey: string;
  readonly setup?: RunSetup;
}

/** What a game's pure view is given on every render. */
export interface MinigameViewProps<C, S extends SimState, K> {
  readonly config: C;
  readonly stage: MinigameStage;
  /** Leaves the briefing and starts the clock; only a briefed game is ever 'ready'. */
  readonly onStart: () => void;
  readonly bodyName: string;
  readonly safety: 'Safe' | 'Unsafe';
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
  /**
   * The Instructions-screen copy, static or resolved from the seeded config and the run facts.
   * Required: every run opens on Instructions.
   */
  readonly instructions:
    | MinigameInstructionsDescriptor
    | ((config: C, ctx: MinigameInstructionsContext) => MinigameInstructionsDescriptor);
  /**
   * Up to three plain summary lines for the Results screen, from the held result and the played
   * run's final state (present on a win; a loss carries none), plus the shell-computed stakes
   * line for the current situation (empty when the game has none). Pure readings only. Required:
   * the registry contract checks a won and a lost held result for every game.
   */
  readonly summarizeResult: (
    result: MinigameResult,
    finalState: unknown,
    config: C,
    stakes: string
  ) => readonly string[];
  /** The seeded config of an attempt, under the run's params and course. */
  readonly configFor: (key: string, params: Params, course: Course | undefined) => C;
  /** Turns the player's gestures into logged input; `input` logs a short list of integers, and `playing` is false while the clock is held or the run is over. */
  readonly useControls: (input: (raw: readonly number[]) => void, playing: boolean) => K;
  readonly View: ComponentType<MinigameViewProps<C, S, K>>;
}

/** What the shell gives a game's screen. */
export interface MinigameContainerProps {
  /** The game being played, so a sink can file its attempts. */
  readonly kind: string;
  /** Seeds the run; a new key (a new attempt) remounts it. */
  readonly runKey: string;
  readonly dispatch: GameDispatch;
  /** The run's fixed parameters and course; absent means the defaults. */
  readonly setup?: RunSetup;
  /** Frame clock for the run; tests and stories pass their own. */
  readonly frames?: FrameSource;
  readonly sink?: MinigameLogSink;
  /** What losing costs, worded up front; a game with no stakes line ignores it. */
  readonly stakes?: string;
  /** The body the ship is at; a game with no use for it ignores it. */
  readonly bodyName: string;
  readonly safety: 'Safe' | 'Unsafe';
}

/**
 * The text of a game's action dock: the d100 alternative, and an abort when the game can be called off.
 * `roll` takes the run's Flip-a-Quark threshold (absent: the game's default), so the label never
 * promises a different target than the engine rolls against.
 */
export interface MinigameDockText {
  readonly roll: (threshold?: number) => string;
  readonly abort?: string;
}

export interface MinigameDockProps {
  readonly onAcceptD100Roll: () => void;
  readonly onAbort: () => void;
  /** The run's tuned Flip-a-Quark threshold, for the roll label; absent means the game's default. */
  readonly assistThreshold?: number;
}

/** What the shell needs to show a game on the shared MINIGAME screen. */
export interface MinigameUi {
  readonly Container: ComponentType<MinigameContainerProps>;
  /** The sandbox's assist dock; the live shell's CTA stacks are the stage shell's, not this dock's. */
  readonly Dock: ComponentType<MinigameDockProps>;
  /** Warms the game's chunk so the first open is prompt; absent on test doubles. */
  readonly preload?: () => Promise<void>;
  /** The Flip-a-Quark label at a threshold (absent: the game's default), for the Instructions CTA stack. */
  readonly rollText: (threshold?: number) => string;
  /**
   * Resolves the game's instruction descriptor for a run. A hook on lazy Uis: suspends until
   * the game's chunk loads.
   */
  readonly useInstructionsFor: (input: MinigameInstructionsInput) => MinigameInstructionsDescriptor;
  /** The Results lines for a held result and the current stakes line; empty until the game's chunk has loaded. */
  readonly summarizeHeld: (held: PendingMinigameResult, stakes?: string) => readonly string[];
}
