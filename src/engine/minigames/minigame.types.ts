/** Leaf types shared by every arcade minigame (no imports, so every layer may use them). */

/** Append-only: a saved run stores the value, so renaming or removing one needs a save migration. */
// BEGIN GENERATED: MINIGAME_KINDS
export type MinigameKind =
  | 'CAPITAL_ENCOUNTER'
  | 'CARGO_SNAG'
  | 'CORE_IGNITION'
  | 'MINING_PROBE_LANDER'
  | 'ORBITAL_PLANET_SCANR'
  | 'PASSWORD_HAXR'
  | 'SIGNAL_JAMMER'
  | 'SOLDIERING_CIRCUIT';
// END GENERATED: MINIGAME_KINDS

/**
 * The situations the turn-based game interrupts itself for. The engine names a trigger, never a game:
 * the registry says which game answers it. A new trigger is an engine change with a design review.
 */
export type MinigameTrigger =
  'LANE_AMBUSH' | 'BODY_LANDING' | 'BODY_SCAN' | 'SPACEPORT_UNDOCK' | 'FREIGHTER_BREACH';

/** The games the Co-Pilot's d100 assist names: the body landing run and the lane ambush run. */
export const LANDING_MINIGAME: MinigameKind = 'MINING_PROBE_LANDER';
export const AMBUSH_MINIGAME: MinigameKind = 'SIGNAL_JAMMER';
export const SCAN_MINIGAME: MinigameKind = 'ORBITAL_PLANET_SCANR';

/** How a game joins the turn-based game; it decides the entry, the abort and the failure cost. */
export type MinigameArchetype = 'INTERRUPT' | 'GATE' | 'ACTIVITY' | 'MODIFIER';

/** The per-phase facts the rest of the game reads; for a minigame screen the game's def supplies them. */
export interface PhaseTraits {
  /** How often the clock ticks: IDLE while nothing is timed, TIMED while a timer runs. */
  readonly cadence: 'IDLE' | 'TIMED';
  /** The ship is at a body (orbiting, flying a landing, mining). */
  readonly onBody: boolean;
  /** The route cannot be edited: the ship is committed to something else. */
  readonly routeLocked: boolean;
  /** A lane trip is under way or just ended in a loss: leaving it into a system is an arrival. */
  readonly inTransitFamily: boolean;
}

/** One input the UI logged: `input` is a short list of integers, applied before `step` runs. */
export interface MinigameInputEvent {
  readonly step: number;
  readonly input: readonly number[];
}

/** What the UI submits: how many fixed steps it ran, and the inputs it logged (run-length encoded). */
export interface MinigameLog {
  readonly steps: number;
  readonly events: readonly MinigameInputEvent[];
}

/** A mode change seen while replaying: `[step, from, to]`. */
export type MinigameTraceEntry = readonly [step: number, from: string, to: string];

/** The reducer's judgement of a submitted log. */
export interface MinigameVerdict {
  readonly won: boolean;
  readonly steps: number;
  readonly finalMode: string;
  readonly trace: readonly MinigameTraceEntry[];
}

/** One edge of a minigame's state machine, for the generated transition diagram. */
export interface MinigameTransition {
  readonly from: string;
  readonly to: string;
  readonly on: string;
}

/** Parameter values by `ParamSpec.id`. */
export type Params = Readonly<Record<string, number>>;

/**
 * The reserved parameter id of the Flip-a-Quark d100 threshold. The engine owns it: `bindMinigame`
 * appends its spec to every game's params (defaulting to the game's `assistThreshold`), so games
 * must not declare it themselves. A run's resolved params carry the tuned value; old saves without
 * it resolve to the default, like every other parameter.
 */
export const ASSIST_THRESHOLD_PARAM_ID = 'assistThresholdPercent';

/** Tester overrides by game, each a partial set of parameter values (validated against the game's specs). */
export type MinigameTuning = Readonly<Partial<Record<MinigameKind, Params>>>;

/** Facts that shape one attempt's course (the kind of body a landing is on). Strings only, so saves stay plain JSON. */
export type Course = Readonly<Record<string, string>>;

/** What a replay needs besides the attempt key: absent fields mean the defaults. */
export interface RunSetup {
  /** The parameter values fixed when the run started; replay uses these, never live settings. */
  readonly params?: Params;
  /** The course facts fixed when the run started. */
  readonly course?: Course;
}

/** A debug run played for practice: it spends nothing, and the ship goes back to the phase it started from. */
export interface PracticeRun {
  /** The game phase the run started from (a `GamePhase` id; the type lives outside this leaf module). */
  readonly origin: string;
}

/** A run that breaches a docked freighter: the engine, not the game's own ending, settles it. */
export interface BreachRun {
  readonly botId: string;
  /** The game phase the breach started from (a `GamePhase` id); the ship returns here when it ends. */
  readonly origin: string;
}

/** The minigame the player is in right now. `key` seeds its config; `attempt` salts it. */
export interface ActiveMinigame extends RunSetup {
  readonly kind: MinigameKind;
  readonly key: string;
  readonly attempt: number;
  /** What the attempt is for (a lane, a body); counts attempts apart. Absent in older saves. */
  readonly context?: string;
  /** What the attempt is about (a body id, a lane): lets the UI tie a result to a place. */
  readonly subject?: string;
  /** The phase traits of the game's screen, fixed when the run started. Absent in older saves. */
  readonly traits?: PhaseTraits;
  /** Present on a practice run: no attempt was burned and no outcome is applied when it ends. */
  readonly practice?: PracticeRun;
  /** Present on a freighter breach: acknowledging the result hacks (or not) that bot instead of running the game's ending. */
  readonly breach?: BreachRun;
}

/** A deterministic d100 assist roll (1..100). */
export interface AssistRoll {
  readonly roll: number;
  readonly threshold: number;
  readonly succeeded: boolean;
}

/** How the latest minigame ended: `finalMode` is the sim's last mode, ASSIST for a d100 roll the player took, or FAULT when the game's code threw and the d100 roll decided. */
export interface MinigameResult {
  readonly kind: MinigameKind;
  readonly context: string;
  /** The `subject` of the run that ended. Absent in older saves. */
  readonly subject?: string;
  readonly won: boolean;
  readonly finalMode: string;
  /** The run was a practice run, so nothing was applied. */
  readonly practice?: true;
}

/**
 * A finished run held for the player's acknowledgement. Carries the verdict and everything
 * the binding's ending needs to apply later, exactly once. Plain JSON only, so a held result
 * survives a save: `outcome.finalState` is the played sim's final state, checked by the binding.
 */
export interface PendingMinigameResult {
  readonly result: MinigameResult;
  readonly outcome: {
    readonly key?: string;
    readonly setup?: RunSetup;
    readonly finalState?: unknown;
    readonly assisted?: boolean;
    /** The sim's last mode (ASSIST or FAULT when the d100 settled it); older held results lack it. */
    readonly finalMode?: string;
  };
  /** Present on a practice run: acknowledging returns to this origin and applies nothing. */
  readonly practice?: PracticeRun;
}

/** Everything the engine keeps about minigames; the sims themselves live only in the UI and replay. */
export interface MinigamesState {
  /** Attempts per `kind::lane`; bounded by the number of lanes. */
  readonly attempts: Readonly<Record<string, number>>;
  readonly active: ActiveMinigame | null;
  /** The roll of the latest accepted assist; cleared when the next minigame starts. */
  readonly lastAssist: AssistRoll | null;
  /** How the latest minigame ended; cleared when the next one starts. Absent in older saves. */
  readonly lastResult?: MinigameResult | null;
  /**
   * The finished run waiting for acknowledgement; no outcome has been applied yet. The active
   * run is retained while held, so the phase traits and screen identity stay. Absent in older
   * saves (= null): a save from before this field existed holds no result.
   */
  readonly pendingResult?: PendingMinigameResult | null;
}
