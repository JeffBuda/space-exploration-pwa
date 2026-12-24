/**
 * What a freighter's commands do. A buy fills the hold at the port's ask, a sell empties it at the
 * port's bid, a depart starts a flight. Each is checked against the freighter's own port and hold, and
 * settled by the bot's `settlement` setting:
 *
 * - `dummy`: the bot trades inside its own unlimited account; the player's credits never move.
 * - `skim`: the dummy account pays every purchase; the player receives the profit of each sale.
 * - `player`: the player pays every purchase and receives the whole proceeds.
 *
 * Every function is pure and returns the new state, or the reason the engine refused the command.
 */
import { lookup } from '@/lib/records';
import { applyCreditDelta } from './financials';
import type { GameState } from './gameStateMachine.types';
import type { HackBotCargo, HackBotRecord, HackBotSettlement } from './hackBot.types';
import { HACK_BOT_CAPACITY } from './hackBotConstants';
import { lanesFrom, quoteAt } from './hackBotContext';
import type { HackBotCommand } from './hackBotTurn.types';

export type TradeOutcome =
  | { readonly ok: true; readonly state: GameState; readonly bot: HackBotRecord }
  | { readonly ok: false; readonly message: string };

function refused(message: string): TradeOutcome {
  return { ok: false, message };
}

/** An unhacked bot always trades into its own account, whatever its saved setting says. */
export function settlementOf(bot: HackBotRecord): HackBotSettlement {
  return bot.hijacked ? bot.settlement : 'dummy';
}

function portName(state: GameState, bot: HackBotRecord): string {
  return lookup(state.universeNodes, bot.nodeId)?.name ?? bot.nodeId;
}

function heldOf(bot: HackBotRecord, symbol: string): number {
  return bot.cargo?.symbol === symbol ? bot.cargo.qty : 0;
}

/** Why a buy cannot happen, or `null` when it can. */
function buyRefusal(
  state: GameState,
  bot: HackBotRecord,
  symbol: string,
  qty: number,
  cost: number
): string | null {
  if (quoteAt(state, bot.nodeId, symbol) === undefined) {
    return `${portName(state, bot)} does not trade ${symbol}.`;
  }
  if (bot.cargo !== null && bot.cargo.symbol !== symbol) {
    return `The hold already carries ${bot.cargo.symbol}; it holds one commodity at a time.`;
  }
  const free = HACK_BOT_CAPACITY - (bot.cargo?.qty ?? 0);
  if (qty > free) return `The hold has room for ${free}, so it cannot buy ${qty}.`;
  if (settlementOf(bot) === 'player' && state.credits < cost) {
    return `Insufficient credits: the buy costs ${cost} CR and the player has ${state.credits} CR.`;
  }
  return null;
}

function withPurchase(
  bot: HackBotRecord,
  symbol: string,
  qty: number,
  cost: number
): HackBotRecord {
  const cargo: HackBotCargo = {
    symbol,
    qty: (bot.cargo?.qty ?? 0) + qty,
    costCredits: (bot.cargo?.costCredits ?? 0) + cost,
  };
  const earned =
    settlementOf(bot) === 'player' ? (bot.earnedCredits ?? 0) - cost : bot.earnedCredits;
  return { ...bot, cargo, earnedCredits: earned };
}

export function applyBuy(
  state: GameState,
  bot: HackBotRecord,
  command: Extract<HackBotCommand, { kind: 'buy' }>,
  atSeconds: number
): TradeOutcome {
  const unitPrice = quoteAt(state, bot.nodeId, command.symbol)?.ask ?? 0;
  const cost = Math.round(command.qty * unitPrice);
  const reason = buyRefusal(state, bot, command.symbol, command.qty, cost);
  if (reason !== null) return refused(reason);
  const paid =
    settlementOf(bot) === 'player'
      ? applyCreditDelta(state, {
          kind: 'HACK_BOT_PURCHASE',
          deltaCredits: -cost,
          timestampElapsedSeconds: atSeconds,
          systemId: bot.nodeId,
          description: `${bot.name} bought ${command.qty} ${command.symbol} at ${portName(state, bot)} (-${cost} CR)`,
        })
      : state;
  return { ok: true, state: paid, bot: withPurchase(bot, command.symbol, command.qty, cost) };
}

/** The credits of a sale that reach the player under the bot's settlement. */
function payoutOf(bot: HackBotRecord, proceeds: number, costOut: number): number {
  const settlement = settlementOf(bot);
  if (settlement === 'player') return proceeds;
  return settlement === 'skim' ? Math.max(0, proceeds - costOut) : 0;
}

function sellRefusal(
  state: GameState,
  bot: HackBotRecord,
  symbol: string,
  qty: number
): string | null {
  const held = heldOf(bot, symbol);
  if (qty > held) return `The hold has ${held} ${symbol}, so it cannot sell ${qty}.`;
  if (quoteAt(state, bot.nodeId, symbol) === undefined) {
    return `${portName(state, bot)} does not trade ${symbol}.`;
  }
  return null;
}

/** The cargo left after selling `qty`, and the cost of the units that left. */
function afterSale(cargo: HackBotCargo, qty: number): [HackBotCargo | null, number] {
  if (qty >= cargo.qty) return [null, cargo.costCredits];
  const costOut = Math.round((cargo.costCredits * qty) / cargo.qty);
  return [{ ...cargo, qty: cargo.qty - qty, costCredits: cargo.costCredits - costOut }, costOut];
}

export function applySell(
  state: GameState,
  bot: HackBotRecord,
  command: Extract<HackBotCommand, { kind: 'sell' }>,
  atSeconds: number
): TradeOutcome {
  const reason = sellRefusal(state, bot, command.symbol, command.qty);
  if (reason !== null || bot.cargo === null) return refused(reason ?? 'The hold is empty.');
  const proceeds = Math.round(command.qty * (quoteAt(state, bot.nodeId, command.symbol)?.bid ?? 0));
  const [cargo, costOut] = afterSale(bot.cargo, command.qty);
  const payout = payoutOf(bot, proceeds, costOut);
  const paid = applyCreditDelta(state, {
    kind: 'HACK_BOT_PAYOUT',
    deltaCredits: payout,
    timestampElapsedSeconds: atSeconds,
    systemId: bot.nodeId,
    description: `${bot.name} sold ${command.qty} ${command.symbol} at ${portName(state, bot)} (+${payout} CR)`,
  });
  const earned = payout === 0 ? bot.earnedCredits : (bot.earnedCredits ?? 0) + payout;
  return { ok: true, state: paid, bot: { ...bot, cargo, earnedCredits: earned } };
}

export function applyDepart(
  state: GameState,
  bot: HackBotRecord,
  command: Extract<HackBotCommand, { kind: 'depart' }>,
  atSeconds: number
): TradeOutcome {
  const lane = lanesFrom(state, bot.nodeId).find(
    (candidate) => candidate.toNodeId === command.toNodeId
  );
  if (lane === undefined) {
    return refused(`There is no lane from ${portName(state, bot)} to ${command.toNodeId}.`);
  }
  const leg = { toNodeId: lane.toNodeId, arriveAtSeconds: atSeconds + lane.travelSeconds };
  return { ok: true, state, bot: { ...bot, leg } };
}
