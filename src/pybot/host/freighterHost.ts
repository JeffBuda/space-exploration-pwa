import { FREIGHTER_VM_LIMITS } from '../limits';
import type { VmOptions } from '../vm/debugTypes';
import {
  runEntityScript,
  type CommandValue,
  type EntityRunResult,
  type EntityRunSpec,
  type EntityRunState,
} from './entityRun';
import { freighterHostOf, type FreighterHostContext } from './freighterRecords';

export type {
  FreighterHostContext,
  FreighterLaneSnapshot,
  FreighterQuoteSnapshot,
} from './freighterRecords';

/** Persistent per-freighter VM state passed into one turn evaluation. */
export type FreighterRunState = EntityRunState;

/** The command a freighter script's `main()` returns, or `null` when it chooses to wait. */
export type FreighterCommand =
  | { readonly kind: 'buy'; readonly symbol: string; readonly qty: number }
  | { readonly kind: 'sell'; readonly symbol: string; readonly qty: number }
  | { readonly kind: 'depart'; readonly toNodeId: string };

/** Pure result of executing one freighter script turn. */
export type FreighterScriptRunResult = EntityRunResult<FreighterCommand>;

function parseTrade(
  kind: 'buy' | 'sell',
  symbol: unknown,
  qty: unknown
): FreighterCommand | 'rejected' {
  return typeof symbol === 'string' && typeof qty === 'number' && Number.isInteger(qty) && qty > 0
    ? { kind, symbol, qty }
    : 'rejected';
}

function parseCommandValue(cmd: CommandValue): FreighterCommand | 'rejected' {
  if (cmd.verb === 'buy' || cmd.verb === 'sell') {
    return parseTrade(cmd.verb, cmd.args[0], cmd.args[1]);
  }
  const target = cmd.args[0];
  return cmd.verb === 'depart' && typeof target === 'string'
    ? { kind: 'depart', toNodeId: target }
    : 'rejected';
}

const FREIGHTER_SPEC: Omit<EntityRunSpec<FreighterCommand>, 'host'> = Object.freeze({
  target: 'freighter',
  label: 'Freighters',
  limits: FREIGHTER_VM_LIMITS,
  parseCommand: parseCommandValue,
});

/**
 * Pure entry point for one Freighter Bot script turn under `FREIGHTER_VM_LIMITS`. The script sees only its own port,
 * lanes and cargo (`pybot.v1.freighter`), so it cannot read or spend the player's credits.
 */
export function runFreighterScript(
  context: FreighterHostContext,
  source: string,
  state: FreighterRunState,
  options?: VmOptions
): FreighterScriptRunResult {
  return runEntityScript(
    { ...FREIGHTER_SPEC, host: freighterHostOf(context) },
    source,
    state,
    options
  );
}
