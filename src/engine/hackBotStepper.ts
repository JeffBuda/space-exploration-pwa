/**
 * The only code that moves freighters. It is event-driven: each freighter has one thing it waits for
 * (an arrival, or its next script run), and the stepper handles those events in time order, then in
 * the canonical turn order of the `npcEngine` envelope. Live `TICK`, `TIME_SKIP_CLICK` and offline
 * catch-up all call `advanceHackBots`, so chunking the same span any way gives the same state.
 *
 * The script itself is run by an injected `HackBotTurnEvaluator`: the engine never learns the language.
 * Zero React, DOM, `Date`, `Math.random` or `src/pybot/` imports; the input state is never mutated.
 */
import { evaluateFinancialAlerts } from './financials';
import type { GameState } from './gameStateMachine.types';
import type { HackBotFaultDump, HackBotRecord } from './hackBot.types';
import {
  HACK_BOT_CATCH_UP_CAP_SECONDS,
  HACK_BOT_DWELL_SECONDS,
  HACK_BOT_MAX_EVENTS_PER_ADVANCE,
  HACK_BOT_MAX_RUNS_PER_SESSION,
} from './hackBotConstants';
import { buildTurnInput } from './hackBotContext';
import { applyHackBotFault } from './hackBotExecutor';
import { hackBotsOf } from './hackBotFleet';
import { applyBuy, applyDepart, applySell, type TradeOutcome } from './hackBotTrade';
import type { HackBotCommand, HackBotTurnEvaluator, HackBotTurnResult } from './hackBotTurn.types';
import { foldTurnQueue, type TurnQueueEntity } from './npcEngine';
import type { PyBotFaultSlice } from './pybot.types';

const TIME_EPSILON = 1e-9;
/** Events handled per recursion before the round folds, so no span can overflow the call stack. */
const ROUND_EVENTS = 256;
const MAX_ROUNDS = Math.ceil(HACK_BOT_MAX_EVENTS_PER_ADVANCE / ROUND_EVENTS);

function replaceBot(state: GameState, bot: HackBotRecord): GameState {
  return {
    ...state,
    hackBots: hackBotsOf(state).map((other) => (other.id === bot.id ? bot : other)),
  };
}

function botOf(state: GameState, botId: string): HackBotRecord | undefined {
  return hackBotsOf(state).find((bot) => bot.id === botId);
}

/** When a freighter next has something to do, or `null` for a faulted bot and a paused bot that is docked. */
function eventTimeOf(bot: HackBotRecord): number | null {
  if (bot.status === 'FAULT') return null;
  if (bot.leg !== null) return bot.leg.arriveAtSeconds;
  return bot.status === 'ACTIVE' ? bot.nextTurnAtSeconds : null;
}

function nextEventTime(bots: readonly HackBotRecord[]): number | null {
  return bots.reduce<number | null>((earliest, bot) => {
    const at = eventTimeOf(bot);
    return at !== null && (earliest === null || at < earliest) ? at : earliest;
  }, null);
}

function faultDumpOf(
  bot: HackBotRecord,
  fault: PyBotFaultSlice,
  atSeconds: number
): HackBotFaultDump {
  const frames = fault.stack.map((frame) => `  at ${frame.name} (line ${frame.line})`);
  return {
    line: fault.line,
    trace: [`${fault.kind}: ${fault.message}`, ...frames].join('\n'),
    memorySnapshot: bot.memory,
    capturedAtMs: Math.round(atSeconds * 1000),
  };
}

function faultBot(
  state: GameState,
  bot: HackBotRecord,
  fault: PyBotFaultSlice,
  atSeconds: number
): GameState {
  return replaceBot(state, applyHackBotFault(bot, faultDumpOf(bot, fault, atSeconds)));
}

/** A fault the engine found itself: the command was valid Python but not valid for this port or hold. */
function refusalFault(message: string): PyBotFaultSlice {
  return { kind: 'CommandRejected', message, line: 0, col: 0, stack: [], memoryKeys: [] };
}

function evaluateSafely(
  evaluate: HackBotTurnEvaluator,
  state: GameState,
  bot: HackBotRecord
): HackBotTurnResult {
  try {
    return evaluate(buildTurnInput(state, bot));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The script runner failed.';
    return {
      command: null,
      memory: bot.memory,
      fault: { ...refusalFault(message), kind: 'RunnerError' },
    };
  }
}

function applyCommand(
  state: GameState,
  bot: HackBotRecord,
  command: HackBotCommand,
  atSeconds: number
): TradeOutcome {
  if (command.kind === 'buy') return applyBuy(state, bot, command, atSeconds);
  return command.kind === 'sell'
    ? applySell(state, bot, command, atSeconds)
    : applyDepart(state, bot, command, atSeconds);
}

/** One session of script runs at `atSeconds`: trades run the script again at once, up to the run cap. */
function runSession(
  state: GameState,
  botId: string,
  evaluate: HackBotTurnEvaluator,
  atSeconds: number,
  runsLeft: number
): GameState {
  const bot = botOf(state, botId);
  if (bot === undefined) return state;
  if (runsLeft === 0)
    return replaceBot(state, { ...bot, nextTurnAtSeconds: atSeconds + HACK_BOT_DWELL_SECONDS });
  const result = evaluateSafely(evaluate, state, bot);
  const ran: HackBotRecord = { ...bot, turnsRun: bot.turnsRun + 1 };
  if (result.fault !== null) return faultBot(state, ran, result.fault, atSeconds);
  const next: HackBotRecord = { ...ran, memory: result.memory };
  if (result.command === null) {
    return replaceBot(state, { ...next, nextTurnAtSeconds: atSeconds + HACK_BOT_DWELL_SECONDS });
  }
  const outcome = applyCommand(state, next, result.command, atSeconds);
  if (!outcome.ok) return faultBot(state, ran, refusalFault(outcome.message), atSeconds);
  const applied = replaceBot(outcome.state, outcome.bot);
  return result.command.kind === 'depart'
    ? applied
    : runSession(applied, botId, evaluate, atSeconds, runsLeft - 1);
}

function dock(bot: HackBotRecord, toNodeId: string, arrivedAtSeconds: number): HackBotRecord {
  return {
    ...bot,
    nodeId: toNodeId,
    leg: null,
    nextTurnAtSeconds: arrivedAtSeconds + HACK_BOT_DWELL_SECONDS,
  };
}

/** Handles whichever event of this bot is due at `atSeconds`: an arrival, else a script session. */
function stepBot(
  state: GameState,
  botId: string,
  evaluate: HackBotTurnEvaluator,
  atSeconds: number
): GameState {
  const bot = botOf(state, botId);
  if (bot === undefined) return state;
  if (bot.leg !== null) {
    return bot.leg.arriveAtSeconds <= atSeconds + TIME_EPSILON
      ? replaceBot(state, dock(bot, bot.leg.toNodeId, bot.leg.arriveAtSeconds))
      : state;
  }
  return runSession(state, botId, evaluate, atSeconds, HACK_BOT_MAX_RUNS_PER_SESSION);
}

/** Every bot with an event due by `atSeconds`, folded in canonical `seqId` order. */
function processDue(
  state: GameState,
  evaluate: HackBotTurnEvaluator,
  atSeconds: number
): GameState {
  const due = hackBotsOf(state).filter((bot) => {
    const at = eventTimeOf(bot);
    return at !== null && at <= atSeconds + TIME_EPSILON;
  });
  const queue = due.map((bot): TurnQueueEntity => ({
    id: bot.id,
    seqId: bot.seqId,
    status: bot.leg === null ? 'active' : 'traveling',
  }));
  return foldTurnQueue(queue, state, (acc, entity) => stepBot(acc, entity.id, evaluate, atSeconds));
}

interface Simulation {
  readonly state: GameState;
  /** The game time handled so far; a stale event runs at this time, never earlier. */
  readonly clock: number;
  readonly done: boolean;
}

function stepRound(
  sim: Simulation,
  evaluate: HackBotTurnEvaluator,
  endSeconds: number,
  eventsLeft: number
): Simulation {
  if (eventsLeft === 0) return sim;
  const next = nextEventTime(hackBotsOf(sim.state));
  if (next === null || next > endSeconds + TIME_EPSILON) return { ...sim, done: true };
  const at = Math.max(next, sim.clock);
  return stepRound(
    { state: processDue(sim.state, evaluate, at), clock: at, done: false },
    evaluate,
    endSeconds,
    eventsLeft - 1
  );
}

function runEvents(
  state: GameState,
  evaluate: HackBotTurnEvaluator,
  fromSeconds: number,
  endSeconds: number
): GameState {
  const start: Simulation = { state, clock: fromSeconds, done: false };
  return Array.from({ length: MAX_ROUNDS }).reduce<Simulation>(
    (sim) => (sim.done ? sim : stepRound(sim, evaluate, endSeconds, ROUND_EVENTS)),
    start
  ).state;
}

/** Skipped time: every freighter that is not faulted is back at its home port, still holding its cargo. */
export function reanchorHackBots(state: GameState, resumeAtSeconds: number): GameState {
  return {
    ...state,
    hackBots: hackBotsOf(state).map((bot) =>
      bot.status === 'FAULT'
        ? bot
        : { ...bot, nodeId: bot.homePortId, leg: null, nextTurnAtSeconds: resumeAtSeconds }
    ),
  };
}

/** Whether a fleet can move at all: a runner, at least one freighter and a run that has not ended. */
export function fleetCanRun(
  state: GameState,
  evaluate: HackBotTurnEvaluator | undefined
): evaluate is HackBotTurnEvaluator {
  return evaluate !== undefined && hackBotsOf(state).length > 0 && state.gamePhase !== 'END_GAME';
}

/**
 * Advances every freighter through one window of at most 24 game hours, starting at
 * `state.elapsedSeconds`. Events at the end of the window still happen in it.
 */
export function stepHackBotWindow(
  state: GameState,
  evaluate: HackBotTurnEvaluator,
  seconds: number
): GameState {
  const advanced = runEvents(state, evaluate, state.elapsedSeconds, state.elapsedSeconds + seconds);
  return advanced.credits === state.credits ? advanced : evaluateFinancialAlerts(advanced);
}

/**
 * Advances every freighter by `seconds` of game time. Spans beyond 24 game hours skip their start:
 * the fleet re-anchors at home and the last 24 hours are simulated. Without an evaluator no script
 * can run, so the fleet stands still.
 */
export function advanceHackBots(
  state: GameState,
  evaluate: HackBotTurnEvaluator | undefined,
  seconds: number
): GameState {
  if (!fleetCanRun(state, evaluate) || !Number.isFinite(seconds) || seconds <= 0) return state;
  const skipped = Math.max(0, seconds - HACK_BOT_CATCH_UP_CAP_SECONDS);
  const resumed =
    skipped > 0
      ? {
          ...reanchorHackBots(state, state.elapsedSeconds + skipped),
          elapsedSeconds: state.elapsedSeconds + skipped,
        }
      : state;
  const advanced = stepHackBotWindow(resumed, evaluate, seconds - skipped);
  return { ...advanced, elapsedSeconds: state.elapsedSeconds };
}
