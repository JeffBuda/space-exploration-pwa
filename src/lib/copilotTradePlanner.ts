/**
 * The market commands for the Ship Co-Pilot: trading at a port, buying probes,
 * and launching one. Split out of `copilotFlightPlanner` so each planner owns one
 * family; every guard is stated in plain words and whatever passes is realized
 * with the exact reducer action the on-screen button dispatches.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { formatCredits, getElementBySymbol } from '@/lib/game';
import { formatWholeNumber } from './formatNumber';
import { getPortMarket } from '@/lib/market';
import { lookup } from '@/lib/records';
import { PROBE_SPECS, formatProbeLaunch, getLaunchError } from '@/lib/probeView';
import { actionPlan, blockedPlan, wrongScreen } from './copilotPlanSupport';
import type { CopilotPlan, FlightCommand } from './copilotTypes';

type SingleKind<K extends FlightCommand['kind']> = Extract<FlightCommand, { kind: K }>;
type TradeKind = 'buy' | 'sell' | 'buy_probe' | 'probe';
type TradeCommand = Extract<FlightCommand, { kind: TradeKind }>;

const TRADE_KINDS: ReadonlySet<string> = new Set(['buy', 'sell', 'buy_probe', 'probe']);

/** Whether this is a market command (trade, buy or launch a probe). */
export function isTradeCommand(command: FlightCommand): command is TradeCommand {
  return TRADE_KINDS.has(command.kind);
}

function planTrade(state: GameState, command: SingleKind<'buy' | 'sell'>): CopilotPlan {
  const { symbol, quantity } = command;
  const buying = command.kind === 'buy';
  const element = getElementBySymbol(symbol);
  const price = lookup(getPortMarket(state, state.currentLocationId).prices, symbol);
  const label = `${element?.name ?? symbol} (${symbol})`;
  const verb = buying ? 'Buy' : 'Sell';
  if (state.gamePhase !== 'SPACEPORT_MARKET') {
    return blockedPlan(
      `${verb} ${formatWholeNumber(quantity)} ${label}`,
      wrongScreen(state, 'Trading needs the spaceport market — say "port", then "market".')
    );
  }
  if (price === undefined) {
    return blockedPlan(
      `${verb} ${formatWholeNumber(quantity)} ${label}`,
      `This port does not trade ${label}. Travel to another Spaceport that lists it.`
    );
  }
  const unit = buying ? price.ask : price.bid;
  const total = Math.floor(unit * quantity);
  const intent = `${verb} ${formatWholeNumber(quantity)} ${label} @ ${formatCredits(unit)} CR = ${formatCredits(total)} CR`;
  if (buying && state.credits < total) {
    return blockedPlan(
      intent,
      `That costs ${formatCredits(total)} CR but you have ${formatCredits(state.credits)} CR.`
    );
  }
  if (!buying && (state.cargo[symbol] ?? 0) < quantity) {
    return blockedPlan(
      intent,
      `You only hold ${formatWholeNumber(state.cargo[symbol] ?? 0)} ${label}.`
    );
  }
  const trade = {
    type: 'EXECUTE_TRADE',
    payload: {
      direction: buying ? 'BUY' : 'SELL',
      symbol,
      quantity,
      price: unit,
      atomicNumber: price.atomicNumber,
    },
  } as const;
  return actionPlan(state, intent, [trade], (next) => ({
    text: `${buying ? 'Bought' : 'Sold'} ${formatWholeNumber(quantity)} ${label} for ${formatCredits(total)} CR. Credits: ${formatCredits(next.credits)} CR.`,
  }));
}

function planBuyProbe(state: GameState, command: SingleKind<'buy_probe'>): CopilotPlan {
  const { tierId, quantity } = command;
  const { name, costCredits } = PROBE_SPECS[tierId];
  const total = costCredits * quantity;
  const intent = `Buy ${formatWholeNumber(quantity)} ${name}${quantity === 1 ? '' : 's'} @ ${formatWholeNumber(costCredits)} CR = ${formatWholeNumber(total)} CR`;
  if (state.gamePhase !== 'SPACEPORT_MARKET') {
    return blockedPlan(
      intent,
      wrongScreen(state, 'Probes are sold in the spaceport market — say "port", then "market".')
    );
  }
  if (state.credits < total) {
    return blockedPlan(
      intent,
      `That costs ${formatCredits(total)} CR but you have ${formatCredits(state.credits)} CR.`
    );
  }
  const buys = Array.from({ length: quantity }, () => ({
    type: 'BUY_PROBE' as const,
    payload: { tierId },
  }));
  return actionPlan(state, intent, buys, (next) => ({
    text: `Bought ${formatWholeNumber(quantity)} ${name}${quantity === 1 ? '' : 's'} for ${formatWholeNumber(total)} CR. You now hold ${formatWholeNumber(next.probes[tierId])}.`,
  }));
}

function planProbe(state: GameState, command: SingleKind<'probe'>): CopilotPlan {
  const { tierId, direction } = command;
  const intent = formatProbeLaunch(tierId, direction);
  const blocked = getLaunchError(state, tierId, direction);
  if (blocked) return blockedPlan(intent, blocked);
  return actionPlan(
    state,
    intent,
    [{ type: 'LAUNCH_PROBE', payload: { tierId, direction } }],
    () => ({ text: `${intent}. Watch the Nav map for its reports.`, viewOnMap: true })
  );
}

/** Resolve one market command against `state`. */
export function planTradeCommand(command: TradeCommand, state: GameState): CopilotPlan {
  switch (command.kind) {
    case 'buy':
    case 'sell':
      return planTrade(state, command);
    case 'buy_probe':
      return planBuyProbe(state, command);
    case 'probe':
      return planProbe(state, command);
  }
}
