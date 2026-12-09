/**
 * `bindMinigame` closes a typed sim (config, state and input types) behind a type-erased
 * binding, so the reducer, registry and bot can use every minigame without casts.
 */
import { createScopedRng, randomIntInclusive } from '../codexNaming';
import type { GamePhase, GameState } from '../gameStateMachine.types';
import type {
  AssistRoll,
  MinigameKind,
  MinigameLog,
  MinigameTransition,
  MinigameVerdict,
  Params,
} from './minigame.types';
import type { InputBudget, MinigameSim, SimState } from './minigame.sim.types';
import { resolveParams, type ParamSpec } from './params';
import { normalizeLog, replay, replayTo } from './replay';

const ASSIST_SALT = 907;

export interface PlannedInput<I> {
  readonly step: number;
  readonly input: I;
}

export interface MinigameDef<C, S extends SimState, I> {
  readonly kind: MinigameKind;
  readonly phase: GamePhase;
  /** An assist roll at or above this wins. */
  readonly assistThreshold: number;
  /** What an attempt is counted against when it starts (a body, say); absent means the current lane. */
  readonly entryContext?: (state: GameState) => string;
  readonly sim: MinigameSim<C, S, I>;
  /** The tunable parameters, with their defaults and ranges. */
  readonly params: readonly ParamSpec[];
  /** The seeded config of the attempt identified by `key`, under resolved `params`. */
  readonly configFor: (key: string, params: Params) => C;
  /** The oracle: inputs that win the attempt (used by the bot and the tests). */
  readonly solve: (config: C) => readonly PlannedInput<I>[];
  /** The phase change and rewards of winning (the reducer has already cleared the active run). */
  readonly onWin: (state: GameState) => GameState;
  /** The phase change and costs of losing (the reducer has already cleared the active run). */
  readonly onLose: (state: GameState) => GameState;
}

export interface MinigameBinding {
  readonly kind: MinigameKind;
  readonly phase: GamePhase;
  readonly assistThreshold: number;
  readonly entryContext?: (state: GameState) => string;
  readonly onWin: (state: GameState) => GameState;
  readonly onLose: (state: GameState) => GameState;
  readonly transitions: readonly MinigameTransition[];
  readonly maxSteps: number;
  readonly inputBudget: InputBudget;
  readonly params: readonly ParamSpec[];
  /** The default value of every parameter: what a run starts with. */
  readonly defaultParams: Params;
  /** Replays an untrusted log for the attempt `key` under `params` (absent means the defaults); junk is a loss. */
  readonly judge: (key: string, log: unknown, params?: Params) => MinigameVerdict;
  /** A winning log for the attempt `key` under `params`. */
  readonly solve: (key: string, params?: Params) => MinigameLog;
  /** The deterministic, attempt-salted d100 assist roll. */
  readonly assistRoll: (key: string) => AssistRoll;
}

export function bindMinigame<C, S extends SimState, I>(def: MinigameDef<C, S, I>): MinigameBinding {
  const { sim } = def;
  return {
    kind: def.kind,
    phase: def.phase,
    assistThreshold: def.assistThreshold,
    entryContext: def.entryContext,
    onWin: def.onWin,
    onLose: def.onLose,
    transitions: sim.transitions,
    maxSteps: sim.maxSteps,
    inputBudget: sim.inputBudget,
    params: def.params,
    defaultParams: resolveParams(def.params),
    judge: (key, log, params) =>
      replay(
        sim,
        def.configFor(key, resolveParams(def.params, params)),
        normalizeLog(log, sim.maxSteps, sim.inputBudget)
      ),
    solve: (key, params) => {
      const config = def.configFor(key, resolveParams(def.params, params));
      const events = def.solve(config).map(({ step, input }) => ({
        step,
        input: sim.encodeInput(input),
      }));
      const { steps } = replayTo(sim, config, { steps: sim.maxSteps, events }, sim.maxSteps);
      return { steps, events };
    },
    assistRoll: (key) => {
      const roll = randomIntInclusive(createScopedRng(`${key}::assist`, ASSIST_SALT), 1, 100);
      return { roll, threshold: def.assistThreshold, succeeded: roll >= def.assistThreshold };
    },
  };
}
