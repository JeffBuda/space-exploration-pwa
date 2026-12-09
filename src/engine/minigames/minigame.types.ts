/** Leaf types shared by every arcade minigame (no imports, so every layer may use them). */

/** Append-only: a saved run stores the value, so renaming or removing one needs a save migration. */
export type MinigameKind = 'SIGNAL_JAMMER' | 'MINING_PROBE_LANDER';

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

/** The minigame the player is in right now. `key` seeds its config; `attempt` salts it. */
export interface ActiveMinigame {
  readonly kind: MinigameKind;
  readonly key: string;
  readonly attempt: number;
  /** What the attempt is for (a lane, a body); counts attempts apart. Absent in older saves. */
  readonly context?: string;
  /** The parameter values fixed when the run started; replay uses these, never live settings. Absent in older saves, which means the defaults. */
  readonly params?: Params;
}

/** A deterministic d100 assist roll (1..100). */
export interface AssistRoll {
  readonly roll: number;
  readonly threshold: number;
  readonly succeeded: boolean;
}

/** How the latest minigame ended: `finalMode` is the sim's last mode, or ASSIST for a d100 roll. */
export interface MinigameResult {
  readonly kind: MinigameKind;
  readonly context: string;
  readonly won: boolean;
  readonly finalMode: string;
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
}
