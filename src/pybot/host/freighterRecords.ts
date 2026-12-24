import type { FreighterHostApi, Host } from '../vm/state';
import { NONE, type Value } from '../vm/values';
import { count, listOf, optionalOf, real, recordOf, text } from './fields';

/** One commodity the freighter's current port quotes. Prices are per unit, in credits. */
export interface FreighterQuoteSnapshot {
  readonly symbol: string;
  readonly bid: number;
  readonly ask: number;
}

/** One hyperlane out of the freighter's current port to a port it may fly to. */
export interface FreighterLaneSnapshot {
  readonly toNodeId: string;
  readonly toName: string;
  readonly distanceLY: number;
  readonly travelSeconds: number;
}

/** Pure input snapshot for one freighter turn: only what the freighter sees at its own port, never the player's state. */
export interface FreighterHostContext {
  readonly botId: string;
  readonly nodeId: string;
  readonly nodeName: string;
  readonly cargoSymbol: string | null;
  readonly cargoQty: number;
  readonly capacity: number;
  readonly quotes: readonly FreighterQuoteSnapshot[];
  readonly lanes: readonly FreighterLaneSnapshot[];
}

function freeSpaceOf(context: FreighterHostContext): number {
  return Math.max(0, context.capacity - context.cargoQty);
}

function heldOf(context: FreighterHostContext, symbol: string): number {
  return context.cargoSymbol === symbol ? context.cargoQty : 0;
}

function projectCargo(context: FreighterHostContext): Value {
  return recordOf('freighter_cargo', {
    symbol: optionalOf(context.cargoSymbol, text),
    qty: count(context.cargoQty),
    capacity: count(context.capacity),
    free_space: count(freeSpaceOf(context)),
  });
}

function projectQuote(quote: FreighterQuoteSnapshot): Value {
  return recordOf('quote', {
    symbol: text(quote.symbol),
    bid: real(quote.bid),
    ask: real(quote.ask),
  });
}

function projectLane(lane: FreighterLaneSnapshot): Value {
  return recordOf('lane', {
    to: text(lane.toNodeId),
    name: text(lane.toName),
    distance: real(lane.distanceLY),
    seconds: real(lane.travelSeconds),
  });
}

function projectQuoteFor(context: FreighterHostContext, symbol: string): Value {
  return optionalOf(
    context.quotes.find((quote) => quote.symbol === symbol),
    projectQuote
  );
}

function projectSecondsTo(context: FreighterHostContext, nodeId: string): Value {
  return optionalOf(
    context.lanes.find((lane) => lane.toNodeId === nodeId),
    (lane) => real(lane.travelSeconds)
  );
}

/** Builds the `FreighterHostApi` behind `host.freighter`, bound to one freighter's own port and cargo. */
export function freighterApiOf(context: FreighterHostContext): FreighterHostApi {
  return {
    here: () => text(context.nodeId),
    cargo: () => projectCargo(context),
    lanes: () => listOf(context.lanes, projectLane),
    quote: (symbol) => projectQuoteFor(context, symbol),
    held: (symbol) => count(heldOf(context, symbol)),
    freeSpace: () => count(freeSpaceOf(context)),
    secondsTo: (nodeId) => projectSecondsTo(context, nodeId),
  };
}

/** Builds a pure VM `Host` for a freighter turn: no ship globals, no queries, and no player credits. */
export function freighterHostOf(context: FreighterHostContext): Host {
  return {
    global: () => undefined,
    query: () => NONE,
    freighter: freighterApiOf(context),
  };
}
