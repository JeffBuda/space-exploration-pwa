/**
 * `bindMinigame` closes a typed sim (config, state and input types) behind a type-erased
 * binding, so the reducer, registry and bot can use every minigame without casts.
 */
import { createScopedRng, randomIntInclusive } from '../codexNaming';
import type { GamePhase, GameState } from '../gameStateMachine.types';
import {
  ASSIST_THRESHOLD_PARAM_ID,
  type AssistRoll,
  type Course,
  type MinigameArchetype,
  type MinigameKind,
  type MinigameLog,
  type MinigameTransition,
  type MinigameTrigger,
  type MinigameVerdict,
  type Params,
  type PhaseTraits,
  type RunSetup,
} from './minigame.types';
import type { InputBudget, MinigameSim, SimState } from './minigame.sim.types';
import { applyOutcome } from './outcome';
import type { MinigameOutcomes, MinigamePresentation } from './outcome.types';
import { assistThresholdOf, assistThresholdSpec, resolveParams, type ParamSpec } from './params';
import { normalizeLog, replay, replayTo } from './replay';
import { checkSim, type CheckOptions, type Violation } from './simChecks';

const ASSIST_SALT = 907;

export interface PlannedInput<I> {
  readonly step: number;
  readonly input: I;
}

/** Where an attempt starts: what it counts against, what it is about, and its course. */
export interface MinigameEntry {
  /** Counts attempts apart (each context has its own counter). */
  readonly context: string;
  readonly subject: string;
  readonly course?: Course;
}

interface MinigameDefBase<C, S extends SimState, I> {
  readonly kind: MinigameKind;
  readonly phase: GamePhase;
  /** The default Flip-a-Quark threshold: a roll at or above it wins. Tunable per run as the reserved `assistThresholdPercent` param (see `assistThresholdSpec`). */
  readonly assistThreshold: number;
  readonly archetype: MinigameArchetype;
  /** Bump when a change can alter a verdict; an export carries it, so an old fixture is told from a broken one. */
  readonly simRevision: number;
  /** The situations this game answers; several games may share one, and the seed picks. */
  readonly triggers: readonly MinigameTrigger[];
  /** What the phase of this game's screen says about the world (the HUD, the route editor, the clock). */
  readonly traits: PhaseTraits;
  /** How an attempt starts (a body, say); absent means the current lane with no course. */
  readonly entry?: (state: GameState) => MinigameEntry;
  /** Whether the debug tools may start this game now; absent means they never can. */
  readonly startable?: (state: GameState) => boolean;
  readonly sim: MinigameSim<C, S, I>;
  /** The tunable parameters, with their defaults and ranges. */
  readonly params: readonly ParamSpec[];
  /** The seeded config of the attempt identified by `key`, under resolved `params` and the `course`. */
  readonly configFor: (key: string, params: Params, course: Course | undefined) => C;
  /** The oracle: inputs that win the attempt (used by the bot and the tests). */
  readonly solve: (config: C) => readonly PlannedInput<I>[];
  /** What the player reads about the game: the HUD title and the Log lines. */
  readonly presentation?: MinigamePresentation;
}

/**
 * What a hand-written ending may read about the run it settles. `finalState` is the game's own
 * final sim state (opaque to the engine) and is absent when the d100 assist settled the run;
 * `setup` is the run as it started, key included.
 */
export interface MinigameOutcomeInfo {
  readonly key?: string;
  readonly setup?: RunSetup;
  readonly finalState?: unknown;
  readonly assisted?: boolean;
  /** The sim's last mode, or ASSIST or FAULT when the d100 settled the run; unlike `finalState`, a loss carries it too. */
  readonly finalMode?: string;
}

/**
 * How a win and a loss end. Declare `outcomes` as data; a game whose ending depends on how the
 * run was played writes `onWin` and `onLose` by hand (the reducer has cleared the active run,
 * and passes what happened as `MinigameOutcomeInfo`).
 */
type OutcomeRules =
  | { readonly outcomes: MinigameOutcomes; readonly onWin?: undefined; readonly onLose?: undefined }
  | {
      readonly outcomes?: undefined;
      readonly onWin: (state: GameState, outcome: MinigameOutcomeInfo) => GameState;
      readonly onLose: (state: GameState, outcome: MinigameOutcomeInfo) => GameState;
    };

export type MinigameDef<C, S extends SimState, I> = MinigameDefBase<C, S, I> & OutcomeRules;

export interface MinigameBinding {
  readonly kind: MinigameKind;
  readonly phase: GamePhase;
  /** The default Flip-a-Quark threshold; a run's tuned params may roll against a different one. */
  readonly assistThreshold: number;
  readonly archetype: MinigameArchetype;
  readonly simRevision: number;
  readonly triggers: readonly MinigameTrigger[];
  readonly traits: PhaseTraits;
  readonly entry?: (state: GameState) => MinigameEntry;
  readonly startable?: (state: GameState) => boolean;
  readonly presentation?: MinigamePresentation;
  readonly onWin: (state: GameState, outcome?: MinigameOutcomeInfo) => GameState;
  readonly onLose: (state: GameState, outcome?: MinigameOutcomeInfo) => GameState;
  readonly transitions: readonly MinigameTransition[];
  readonly maxSteps: number;
  readonly inputBudget: InputBudget;
  /** The game's parameters plus the reserved assist-threshold spec the binding appends. */
  readonly params: readonly ParamSpec[];
  /** The default value of every parameter: what a run starts with. */
  readonly defaultParams: Params;
  /** Replays an untrusted log for the attempt `key` under `setup` (absent fields mean the defaults); junk is a loss. */
  readonly judge: (key: string, log: unknown, setup?: RunSetup) => MinigameVerdict;
  /** The game's own final sim state for `log` under `setup`, opaque to the engine; a hand-written ending may read how the run was played. */
  readonly finalStateFor: (key: string, log: unknown, setup?: RunSetup) => unknown;
  /** The run of `log` played up to (not including) step `untilStep`: its mode then, and the verdict if it had ended. */
  readonly replayTo: (
    key: string,
    log: unknown,
    setup: RunSetup | undefined,
    untilStep: number
  ) => MinigameVerdict;
  /** A winning log for the attempt `key` under `setup`. */
  readonly solve: (key: string, setup?: RunSetup) => MinigameLog;
  /** The sim-contract violations of the attempt `key` under `setup` (none for a sound game); the oracle plays it. */
  readonly check: (key: string, setup?: RunSetup, options?: CheckOptions) => readonly Violation[];
  /** The deterministic, attempt-salted d100 assist roll, against the threshold in `setup`'s params (absent: the default). The roll itself depends only on `key`. */
  readonly assistRoll: (key: string, setup?: RunSetup) => AssistRoll;
}

export function bindMinigame<C, S extends SimState, I>(def: MinigameDef<C, S, I>): MinigameBinding {
  const { sim } = def;
  // The assist threshold is a reserved param every binding owns; a game declaring the id itself
  // has its spec replaced by the engine's, defaulting to the game's `assistThreshold`.
  const params = [
    ...def.params.filter((spec) => spec.id !== ASSIST_THRESHOLD_PARAM_ID),
    assistThresholdSpec(def.assistThreshold),
  ];
  return {
    kind: def.kind,
    phase: def.phase,
    assistThreshold: assistThresholdOf(params),
    archetype: def.archetype,
    simRevision: def.simRevision,
    triggers: def.triggers,
    traits: def.traits,
    entry: def.entry,
    startable: def.startable,
    presentation: def.presentation,
    onWin: def.outcomes
      ? (state) => applyOutcome(state, def.outcomes.win)
      : (state, outcome) => def.onWin(state, outcome ?? {}),
    onLose: def.outcomes
      ? (state) => applyOutcome(state, def.outcomes.lose)
      : (state, outcome) => def.onLose(state, outcome ?? {}),
    transitions: sim.transitions,
    maxSteps: sim.maxSteps,
    inputBudget: sim.inputBudget,
    params,
    defaultParams: resolveParams(params),
    judge: (key, log, setup) =>
      replay(
        sim,
        def.configFor(key, resolveParams(def.params, setup?.params), setup?.course),
        normalizeLog(log, sim.maxSteps, sim.inputBudget)
      ),
    finalStateFor: (key, log, setup) =>
      replayTo(
        sim,
        def.configFor(key, resolveParams(def.params, setup?.params), setup?.course),
        normalizeLog(log, sim.maxSteps, sim.inputBudget),
        sim.maxSteps
      ).state,
    replayTo: (key, log, setup, untilStep) => {
      const config = def.configFor(key, resolveParams(def.params, setup?.params), setup?.course);
      const { won, steps, finalMode, trace } = replayTo(
        sim,
        config,
        normalizeLog(log, sim.maxSteps, sim.inputBudget),
        untilStep
      );
      return { won, steps, finalMode, trace };
    },
    solve: (key, setup) => {
      const config = def.configFor(key, resolveParams(def.params, setup?.params), setup?.course);
      const events = def.solve(config).map(({ step, input }) => ({
        step,
        input: sim.encodeInput(input),
      }));
      const { steps } = replayTo(sim, config, { steps: sim.maxSteps, events }, sim.maxSteps);
      return { steps, events };
    },
    check: (key, setup, options?: CheckOptions) => {
      const config = def.configFor(key, resolveParams(def.params, setup?.params), setup?.course);
      return checkSim(sim, config, def.solve(config), options ?? { expectWin: true });
    },
    assistRoll: (key, setup) => {
      const roll = randomIntInclusive(createScopedRng(`${key}::assist`, ASSIST_SALT), 1, 100);
      const threshold = assistThresholdOf(params, setup?.params);
      return { roll, threshold, succeeded: roll >= threshold };
    },
  };
}
