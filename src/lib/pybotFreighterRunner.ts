/**
 * Glue bridging the pure freighter script VM (`src/pybot/host/freighterHost.ts`) to the
 * language-blind engine `HackBotTurnEvaluator` contract (`src/engine/hackBotTurn.types.ts`).
 * It mirrors `pybotProbeRunner`: probes and freighters share the entity run, the VM limits, the
 * per-entity random scope and the fog rule. The composition root injects this into the reducer and
 * the offline path, so `src/engine/` never imports `src/pybot/`.
 *
 * It runs inside the reducer, so it is pure: no clock, no storage and no VM log writes.
 */
import type {
  HackBotTurnEvaluator,
  HackBotTurnInput,
  HackBotTurnResult,
} from '@/engine/hackBotTurn.types';
import { fastFreighterTurn } from '@/lib/pybotFreighterFastPath';
import { seedPyBotRng } from '@/lib/pybotRng';
import { runFreighterScript, type FreighterHostContext } from '@/pybot/host/freighterHost';

/** The host context of one run: the freighter's own port, lanes and hold, and nothing else. */
export function buildFreighterHostContext(input: HackBotTurnInput): FreighterHostContext {
  return {
    botId: input.botId,
    nodeId: input.nodeId,
    nodeName: input.nodeName,
    cargoSymbol: input.cargoSymbol,
    cargoQty: input.cargoQty,
    capacity: input.capacity,
    quotes: input.quotes,
    lanes: input.lanes,
  };
}

/** Results kept per evaluator; a freighter on a loop revisits a handful of situations. */
const RESULT_CACHE_LIMIT = 2048;

/**
 * What the script can see, as one string, or `null` when the run must not be reused. A script that
 * mentions `random` reads the per-run stream, so each of its runs is its own.
 */
function situationKey(input: HackBotTurnInput): string | null {
  if (input.source.includes('random')) return null;
  const { rngScope: _rngScope, turnIndex: _turnIndex, loop: _loop, ...seen } = input;
  return JSON.stringify(seen);
}

function runOnVm(input: HackBotTurnInput): HackBotTurnResult {
  const result = runFreighterScript(buildFreighterHostContext(input), input.source, {
    memory: input.memory,
    rng: seedPyBotRng(input.rngScope),
  });
  if (!result.ok || result.fault !== null) {
    return { command: null, memory: input.memory, fault: result.fault };
  }
  return { command: result.command, memory: result.memory, fault: null };
}

/**
 * A turn evaluator that runs each freighter script on the real PyBot VM under the freighter limits,
 * except a freighter on its unedited generated script, whose decision `fastFreighterTurn` gives when
 * it is sure it matches the VM's. A run is a pure function of the script and what it can see, so a repeat of the same situation
 * (the same bot, port, hold, prices, lanes and notes) reuses the earlier answer. That keeps a
 * 24-hour catch-up to a few real runs per bot instead of one per turn.
 */
export function createPyBotFreighterTurnEvaluator(
  cacheLimit = RESULT_CACHE_LIMIT
): HackBotTurnEvaluator {
  const answers = new Map<string, HackBotTurnResult>();
  return (input) => {
    const fast = input.loop === undefined ? null : fastFreighterTurn(input, input.loop);
    if (fast !== null) return fast;
    const key = situationKey(input);
    const known = key === null ? undefined : answers.get(key);
    if (known !== undefined) return known;
    const result = runOnVm(input);
    if (key !== null) {
      if (answers.size >= cacheLimit) answers.delete(answers.keys().next().value ?? key);
      answers.set(key, result);
    }
    return result;
  };
}
