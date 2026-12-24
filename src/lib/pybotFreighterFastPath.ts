/**
 * Answers a freighter turn without the VM, for a freighter that runs the script the engine generated
 * for it (`defaultScriptOf`): it sells everything at its away port, buys its batch at its home port, and
 * otherwise flies to the next stop of its loop. A run of that script costs about 5 ms on the VM, which
 * makes a catch-up of a whole fleet slow, while the decision fits in a few lines.
 *
 * The VM stays the source of truth: any situation this file is not sure of returns `null` and runs on
 * the VM, and `pybotFreighterFastPath.test.ts` checks that both agree. Keep this in step with
 * `LOGIC_LINES` in `src/engine/hackBotTemplates.ts`.
 */
import type {
  HackBotCommand,
  HackBotLoop,
  HackBotTurnInput,
  HackBotTurnResult,
} from '@/engine/hackBotTurn.types';
import type { PyBotJsonObject } from '@/engine/pybot.types';

/** Longest loop answered here; the test pins that the VM still runs a loop this long, so a longer one is left to it. */
const FAST_PATH_MAX_STOPS = 256;

function answer(command: HackBotCommand, memory: PyBotJsonObject): HackBotTurnResult {
  return { command, memory, fault: null };
}

function isWholeCount(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

/** The loop position the script would use: the saved one if it names `here`, else the first stop that does. */
function stopIndexOf(
  memory: PyBotJsonObject,
  stops: readonly string[],
  here: string
): number | null {
  const saved = memory.stop ?? 0;
  if (typeof saved !== 'number' || !Number.isInteger(saved) || saved < 0) return null;
  if (saved < stops.length && stops[saved] === here) return saved;
  const found = stops.indexOf(here);
  return found < 0 ? null : found;
}

function flyOn(input: HackBotTurnInput, loop: HackBotLoop): HackBotTurnResult | null {
  const at = stopIndexOf(input.memory, loop.stops, input.nodeId);
  if (at === null) return null;
  const next = (at + 1) % loop.stops.length;
  return answer({ kind: 'depart', toNodeId: loop.stops[next] }, { ...input.memory, stop: next });
}

/**
 * What the generated script returns for this turn, or `null` when the VM must decide: a loop that is empty
 * or too long, a batch that is not a whole count, a hold that is not, or notes the script did not write.
 */
export function fastFreighterTurn(
  input: HackBotTurnInput,
  loop: HackBotLoop
): HackBotTurnResult | null {
  if (loop.stops.length === 0 || loop.stops.length > FAST_PATH_MAX_STOPS) return null;
  const held = input.cargoSymbol === loop.symbol ? input.cargoQty : 0;
  if (input.nodeId === loop.sellAt && held > 0) {
    return isWholeCount(held)
      ? answer({ kind: 'sell', symbol: loop.symbol, qty: held }, input.memory)
      : null;
  }
  if (input.nodeId === loop.buyAt && held === 0) {
    return isWholeCount(loop.batchQty)
      ? answer({ kind: 'buy', symbol: loop.symbol, qty: loop.batchQty }, input.memory)
      : null;
  }
  return flyOn(input, loop);
}
