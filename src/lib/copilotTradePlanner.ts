/**
 * The market commands for the Ship Co-Pilot: trading at a port, buying probes,
 * and launching one. Split out of `copilotFlightPlanner` so each planner owns one
 * family; every guard is stated in plain words and whatever passes is realized
 * with the exact reducer action the on-screen button dispatches.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { formatCredits, getElementBySymbol } from '@/lib/game';
import { formatWholeNumber } from './formatNumber';
import { marketAt } from '@/engine/portMarkets';
import { resolveProbeBearing } from '@/engine/probeEngine';
import { probeNameFor } from '@/engine/probeNames';
import { lookup } from '@/lib/records';
import { PROBE_SPECS, getLaunchError, probeName } from '@/lib/probeView';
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
  const label = `${element?.name ?? symbol} (${symbol})`;
  const listing = lookup(marketAt(state.portMarkets, state.currentLocationId).prices, symbol);
  if (listing === undefined) {
    return blockedPlan(
      `${buying ? 'Buy' : 'Sell'} ${formatWholeNumber(quantity)} ${label}`,
      `This Spaceport does not trade ${label}. Carry it to a Spaceport that does.`
    );
  }
  const unit = buying ? listing.ask : listing.bid;
  const total = Math.floor(unit * quantity);
  const intent = `${buying ? 'Buy' : 'Sell'} ${formatWholeNumber(quantity)} ${label} @ ${formatCredits(unit)} CR = ${formatCredits(total)} CR`;
  if (state.gamePhase !== 'SPACEPORT_MARKET') {
    return blockedPlan(
      intent,
      wrongScreen(state, 'Trading needs the spaceport market — say "port", then "market".')
    );
  }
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
      atomicNumber: listing.atomicNumber,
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
  const resolution = resolveProbeBearing(
    state,
    { direction, visitedNodeIds: [state.currentLocationId] },
    state.currentLocationId
  );
  const fallbackNote =
    resolution?.fallbackTriggered === true
      ? ` (no lane ${resolution.requestedBearing} — closest fallback bearing: ${resolution.resolvedBearing})`
      : '';
  const launched = `${probeNameFor(state.nextNpcSeqId)} (${probeName(tierId)})`;
  const intent = `Launch ${launched} toward ${direction}${fallbackNote}`;
  const blocked = getLaunchError(state, tierId, direction);
  if (blocked) return blockedPlan(intent, blocked);
  return actionPlan(
    state,
    intent,
    [{ type: 'LAUNCH_PROBE', payload: { tierId, direction } }],
    () => ({
      text: `Launched ${launched} toward ${direction}${fallbackNote}. Watch the Nav map for its reports.`,
    })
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
