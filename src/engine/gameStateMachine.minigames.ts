/**
 * Reducer side of the arcade minigames. Entering burns an attempt and fixes the seeded key;
 * the UI plays the sim locally and submits its input log; the reducer replays it and is the
 * only judge. A d100 assist is the always-available alternative to playing.
 */
import type { GameAction, GameState } from './gameStateMachine.types';
import type { EngineEnv } from './engineEnv';
import type { MinigameBinding, MinigameOutcomeInfo } from './minigames/bind';
import type {
  ActiveMinigame,
  MinigameKind,
  MinigameResult,
  MinigamesState,
  MinigameTrigger,
  PendingMinigameResult,
} from './minigames/minigame.types';
import { resolveParams } from './minigames/params';
import { createScopedRng, randomIntInclusive } from './codexNaming';
import { MINIGAME, UNDOCK_GATE_TRIGGER_PERCENT } from './constants';
import { settleFreighterBreach } from './gameStateMachine.hackBots';
import { roomPhaseOfId, traitsOf } from './phaseTraits';
import { lookup, omitKey } from '@/lib/records';

export const INITIAL_MINIGAMES: MinigamesState = { attempts: {}, active: null, lastAssist: null };

/**
 * `attempts` with `counter` set to `attempt` and moved to the newest position. Only the
 * `MAX_ATTEMPT_COUNTERS` most recently played counters are kept, so a long save cannot grow
 * without bound; a context dropped this way starts again at attempt 1.
 */
export function recordAttempt(
  attempts: Readonly<Record<string, number>>,
  counter: string,
  attempt: number
): Record<string, number> {
  const next = Object.entries({ ...omitKey(attempts, counter), [counter]: attempt });
  return Object.fromEntries(next.slice(-MINIGAME.MAX_ATTEMPT_COUNTERS));
}

function laneOf(state: GameState): string {
  const hop = state.activeHop;
  return hop ? `${hop.fromNodeId}>${hop.toNodeId}` : state.currentLocationId;
}

/**
 * Enters `kind`: counts the attempt (burned on entry) and fixes the seeded key of this run. A practice
 * run burns nothing, so it gets the key the next live run on the same context will get.
 * `context` says what the attempt is for (a lane by default); each context counts on its own.
 */
export function beginMinigame(
  env: EngineEnv,
  state: GameState,
  kind: MinigameKind,
  context?: string,
  practice = false
): GameState {
  const binding = env.minigames.get(kind);
  if (!binding) return state;
  const entry = entryOf(binding, state);
  const where = context ?? entry?.context ?? laneOf(state);
  const counter = `${kind}::${where}`;
  const attempt = (lookup(state.minigames.attempts, counter) ?? 0) + 1;
  return {
    ...state,
    gamePhase: binding.phase,
    minigames: {
      attempts: practice
        ? state.minigames.attempts
        : recordAttempt(state.minigames.attempts, counter, attempt),
      active: {
        kind,
        key: `${state.originalSeed}::${counter}::${attempt}`,
        attempt,
        context: where,
        subject: entry?.subject ?? where,
        params: resolveParams(binding.params, lookup(state.debug.minigameTuning, kind)),
        course: entry?.course,
        traits: binding.traits,
        ...(practice ? { practice: { origin: state.gamePhase } } : {}),
      },
      lastAssist: null,
      lastResult: null,
      pendingResult: null,
    },
  };
}

/** A game's own code runs inside the reducer, so a throw there must not stop it; the run starts without the entry facts. */
function entryOf(binding: MinigameBinding, state: GameState) {
  try {
    return binding.entry?.(state);
  } catch {
    return undefined;
  }
}

/** What a trigger's pick depends on: the same seed and place always pick the same game. */
function triggerKey(state: GameState, trigger: MinigameTrigger): string {
  const place = state.activeHop ? laneOf(state) : (state.selectedBodyId ?? state.currentLocationId);
  return `${state.originalSeed}::${trigger}::${place}`;
}

/**
 * The turn-based game reached a situation: the registry names the game that answers it, which starts.
 * A registry with no game for the trigger leaves the state as it is, so the engine plays on without one.
 */
export function beginForTrigger(env: EngineEnv, state: GameState, trigger: MinigameTrigger) {
  const binding = env.minigames.forTrigger(trigger, triggerKey(state, trigger));
  return binding ? beginMinigame(env, state, binding.kind) : state;
}

/** Landing on the selected body starts its landing run straight away: there is no descent timer to wait out. */
export function handleApproachLanding(env: EngineEnv, state: GameState): GameState {
  if (
    state.gamePhase !== 'ORBITING_BODY' ||
    !state.selectedBodyId ||
    !state.scannedBodyIds.includes(state.selectedBodyId)
  )
    return state;
  return beginForTrigger(env, state, 'BODY_LANDING');
}

/**
 * Accepting the scan of a body starts its scan run: the player orbits the body and the
 * registry's scan game begins. An already-scanned body just stays in orbit. A body is scanned
 * from orbit around it, so one outside the system the ship is in is refused. This is a different
 * scan from the system scan (`SCAN_CURRENT_SYSTEM`), which charts lanes rather than bodies.
 */
export function handleStartOrAdvanceScan(
  env: EngineEnv,
  state: GameState,
  action: GameAction
): GameState {
  const { bodyId } = (action as Extract<GameAction, { type: 'START_OR_ADVANCE_SCAN' }>).payload;
  if (state.gamePhase !== 'STAR_SYSTEM_HUB' && state.gamePhase !== 'ORBITING_BODY') return state;
  const bodiesHere = lookup(state.universeBodies, state.currentLocationId) ?? [];
  if (!bodiesHere.some((body) => body.id === bodyId)) return state;
  const orbiting: GameState = { ...state, selectedBodyId: bodyId, gamePhase: 'ORBITING_BODY' };
  if (state.scannedBodyIds.includes(bodyId)) return orbiting;
  return beginForTrigger(env, orbiting, 'BODY_SCAN');
}

const UNDOCK_GATE_SALT = 1777;

const PORT_PHASES: ReadonlySet<GameState['gamePhase']> = new Set([
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'SPACEPORT_JOB_BOARD',
  'SPACEPORT_BANK',
]);

/**
 * Whether undock attempt `nextAttempt` at the current port is gated by the undock run.
 * Seeded by run seed, port and the attempt the gate itself will burn, so a failed
 * retry re-rolls while the same save always replays the same sequence.
 */
export function isUndockGateTriggered(state: GameState, nextAttempt: number): boolean {
  const roll = randomIntInclusive(
    createScopedRng(
      `${state.originalSeed}::SPACEPORT_UNDOCK::${state.currentLocationId}::${String(nextAttempt)}`,
      UNDOCK_GATE_SALT
    ),
    1,
    100
  );
  return roll <= UNDOCK_GATE_TRIGGER_PERCENT;
}

/**
 * Leaving a spaceport for system orbit. About `UNDOCK_GATE_TRIGGER_PERCENT` of attempts
 * (seeded, per attempt) first start the game answering `SPACEPORT_UNDOCK`: its win
 * settles in the hub, its loss back in the port, so the transition only completes on a
 * win (or the d100 assist it offers). A registry with no such game undocks straight away.
 */
export function handleUndockToOrbit(env: EngineEnv, state: GameState): GameState {
  if (!PORT_PHASES.has(state.gamePhase)) return state;
  const hub: GameState = { ...state, gamePhase: 'STAR_SYSTEM_HUB' };
  if (state.gamePhase !== 'SPACEPORT_WELCOME') return hub;
  const binding = env.minigames.forTrigger(
    'SPACEPORT_UNDOCK',
    `${state.originalSeed}::SPACEPORT_UNDOCK::${state.currentLocationId}`
  );
  if (!binding) return hub;
  const counter = `${binding.kind}::${state.currentLocationId}`;
  const nextAttempt = (lookup(state.minigames.attempts, counter) ?? 0) + 1;
  if (!isUndockGateTriggered(state, nextAttempt)) return hub;
  return beginMinigame(env, state, binding.kind, state.currentLocationId);
}

/** Calling off a landing only means something while the lander is flying: the probe is lost. */
export function handleAbortLanding(env: EngineEnv, state: GameState): GameState {
  if (state.gamePhase === 'MINIGAME' && traitsOf(state).onBody)
    return failActiveMinigame(env, state);
  return state;
}

/** A live run of `kind` starts only where its game says it may, and burns its attempt on entry. */
export function beginLiveMinigame(env: EngineEnv, state: GameState, kind: MinigameKind): GameState {
  if (state.minigames.active || state.gamePhase === 'MINIGAME') return state;
  const binding = env.minigames.get(kind);
  return binding?.startable?.(state) ? beginMinigame(env, state, kind) : state;
}

/** Starts a live run from the hub UI; the debug practice path stays in `gameStateMachine.minigameDebug`. */
export function handleStartMinigame(
  env: EngineEnv,
  state: GameState,
  action: GameAction
): GameState {
  if (action.type !== 'START_MINIGAME') return state;
  return beginLiveMinigame(env, state, action.payload.kind);
}

/**
 * Holds a finished run for acknowledgement: the phase and the active run stay exactly as
 * they are, so the screen keeps its traits and identity, and nothing is applied yet — no
 * `onWin`/`onLose`, no phase move, no `lastResult`. Design note: `active` is retained while
 * held (rather than cleared) so `traitsOf` still describes the screen; the held value
 * snapshots everything the finishing applied, and further finishing actions are inert
 * while a result is held, so the outcome still applies exactly once.
 */
function parkResult(
  env: EngineEnv,
  state: GameState,
  kind: MinigameKind,
  won: boolean,
  finalMode: string,
  played?: { readonly finalState?: unknown; readonly assisted?: boolean }
): GameState {
  if (state.minigames.pendingResult) return state;
  const binding = env.minigames.get(kind);
  if (!binding) return state;
  const result: MinigameResult = {
    kind,
    context: state.minigames.active?.context ?? '',
    subject: state.minigames.active?.subject,
    won,
    finalMode,
  };
  const outcome: MinigameOutcomeInfo = {
    key: state.minigames.active?.key,
    setup: state.minigames.active ?? undefined,
    finalState: played?.finalState,
    assisted: played?.assisted ?? false,
    finalMode,
  };
  const practice = state.minigames.active?.practice;
  const pending: PendingMinigameResult = {
    result,
    outcome,
    ...(practice ? { practice } : {}),
  };
  return { ...state, minigames: { ...state.minigames, pendingResult: pending } };
}

/**
 * Applies the held result exactly once: the binding's ending runs with the held outcome
 * info, the ship moves to the destination phase, and `lastResult` is written now (not at
 * submit). A practice run applies nothing and returns to its origin phase. Without a held
 * result — including a second acknowledgement — the state is returned unchanged.
 */
export function handleMinigameAcknowledgeResult(env: EngineEnv, state: GameState): GameState {
  const pending = state.minigames.pendingResult;
  if (!pending) return state;
  const { result, outcome, practice } = pending;
  const binding = env.minigames.get(result.kind);
  if (!binding && !practice) return state;
  const settled: GameState = {
    ...state,
    minigames: {
      ...state.minigames,
      active: null,
      pendingResult: null,
      lastResult: practice ? { ...result, practice: true } : result,
    },
  };
  if (practice) {
    return { ...settled, gamePhase: roomPhaseOfId(practice.origin) ?? 'STAR_SYSTEM_HUB' };
  }
  if (!binding) return state;
  const breach = state.minigames.active?.breach;
  if (breach) return settleFreighterBreach(settled, breach, result.won);
  return result.won ? binding.onWin(settled, outcome) : binding.onLose(settled, outcome);
}

/** The player gives up or the pirates win without a roll: the active minigame is lost (held, like every finish). */
export function failActiveMinigame(env: EngineEnv, state: GameState): GameState {
  if (state.minigames.pendingResult) return state;
  const kind = state.minigames.active?.kind;
  return kind === undefined ? state : parkResult(env, state, kind, false, 'ABANDONED');
}

/** Replays the submitted log; ignored unless a minigame of this phase is active. */
export function handleMinigameSubmit(
  env: EngineEnv,
  state: GameState,
  action: GameAction
): GameState {
  const { active } = state.minigames;
  if (action.type !== 'MINIGAME_SUBMIT' || !active || state.minigames.pendingResult) return state;
  const binding = env.minigames.get(active.kind);
  if (state.gamePhase !== binding?.phase) return state;
  const verdict = judgeOf(binding, active, action.payload.log);
  if (verdict === null) return parkByAssist(env, state, active, binding, 'FAULT');
  return parkResult(env, state, active.kind, verdict.won, verdict.finalMode, {
    finalState: verdict.won ? finalStateOf(binding, active, action.payload.log) : undefined,
  });
}

/** The game's verdict on a log, or null when the game's own code threw. */
function judgeOf(binding: MinigameBinding, active: ActiveMinigame, log: unknown) {
  try {
    return binding.judge(active.key, log, active);
  } catch {
    return null;
  }
}

/** How the played run ended, for a hand-written ending; undefined when the game's code threw. */
function finalStateOf(binding: MinigameBinding, active: ActiveMinigame, log: unknown) {
  try {
    return binding.finalStateFor(active.key, log, active);
  } catch {
    return undefined;
  }
}

/** Holds the run by its deterministic d100 roll: the player's alternative, and the fair way out when the game itself failed. */
function parkByAssist(
  env: EngineEnv,
  state: GameState,
  active: ActiveMinigame,
  binding: MinigameBinding,
  finalMode: 'ASSIST' | 'FAULT'
): GameState {
  const roll = binding.assistRoll(active.key, active);
  const rolled: GameState = { ...state, minigames: { ...state.minigames, lastAssist: roll } };
  return parkResult(env, rolled, active.kind, roll.succeeded, finalMode, { assisted: true });
}

/** Takes the deterministic d100 assist for the active minigame; the roll is kept for display while the result is held. */
export function handleMinigameAssist(env: EngineEnv, state: GameState): GameState {
  const { active } = state.minigames;
  if (!active || state.minigames.pendingResult) return state;
  const binding = env.minigames.get(active.kind);
  if (state.gamePhase !== binding?.phase) return state;
  return parkByAssist(env, state, active, binding, 'ASSIST');
}
